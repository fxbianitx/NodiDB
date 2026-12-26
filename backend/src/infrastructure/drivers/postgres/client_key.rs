//! Clave del certificado de cliente en el formato que admite `native-tls`.

use base64::{engine::general_purpose::STANDARD, Engine};

const BEGIN: &str = "-----BEGIN RSA PRIVATE KEY-----";
const END: &str = "-----END RSA PRIVATE KEY-----";
/// Versión 0 y algoritmo rsaEncryption con parámetros NULL.
const RSA_HEADER: [u8; 18] = [2, 1, 0, 0x30, 0x0d, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0];

/// `cockroach cert create-client` escribe la clave en PKCS#1 («RSA PRIVATE KEY») y `native-tls` solo lee PKCS#8:
/// se envuelve. Cualquier otra clave (también una cifrada) se deja igual, y si no sirve lo dice `native-tls`.
pub fn to_pkcs8(pem: Vec<u8>) -> Vec<u8> {
    convert(&pem).unwrap_or(pem)
}

fn convert(pem: &[u8]) -> Option<Vec<u8>> {
    let text = std::str::from_utf8(pem).ok()?;
    let body = text.split_once(BEGIN)?.1.split_once(END)?.0;
    let key = STANDARD.decode(body.split_whitespace().collect::<String>()).ok()?;
    let mut inner = RSA_HEADER.to_vec();
    inner.extend(tlv(4, &key));
    let encoded = STANDARD.encode(tlv(0x30, &inner));
    let lines: Vec<&str> = encoded.as_bytes().chunks(64).filter_map(|c| std::str::from_utf8(c).ok()).collect();
    Some(format!("-----BEGIN PRIVATE KEY-----\n{}\n-----END PRIVATE KEY-----\n", lines.join("\n")).into_bytes())
}

/// Elemento DER: etiqueta, longitud y contenido.
fn tlv(tag: u8, content: &[u8]) -> Vec<u8> {
    let len = content.len();
    let mut out = vec![tag];
    if len < 128 {
        out.push(len as u8);
    } else {
        let bytes: Vec<u8> = len.to_be_bytes().into_iter().skip_while(|b| *b == 0).collect();
        out.push(0x80 | bytes.len() as u8);
        out.extend(bytes);
    }
    out.extend_from_slice(content);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn envuelve_solo_las_claves_rsa_sin_cifrar() {
        let der = vec![7u8; 300];
        let pem = format!("{BEGIN}\n{}\n{END}\n", STANDARD.encode(&der));
        let out = String::from_utf8(to_pkcs8(pem.into_bytes())).unwrap();
        let body: String = out.lines().filter(|l| !l.starts_with("-----")).collect();
        let bytes = STANDARD.decode(body).unwrap();
        // SEQUENCE de 322 bytes: cabecera (18) + OCTET STRING (4 + 300).
        assert_eq!(bytes[..4], [0x30, 0x82, 0x01, 0x42]);
        assert_eq!(bytes[4 + 18..4 + 18 + 4], [4, 0x82, 0x01, 0x2c]);
        assert!(bytes.ends_with(&der));

        for other in ["-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----\n", "no es una clave"] {
            assert_eq!(to_pkcs8(other.as_bytes().to_vec()), other.as_bytes());
        }
        let encrypted = format!("{BEGIN}\nProc-Type: 4,ENCRYPTED\n\nAAAA\n{END}\n");
        assert_eq!(to_pkcs8(encrypted.clone().into_bytes()), encrypted.as_bytes());
    }
}
