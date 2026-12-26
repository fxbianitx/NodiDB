#!/bin/sh
# PostgreSQL que solo deja entrar con certificado de cliente (puerto 5434), para probar ese método.
# CockroachDB usa el mismo driver y crea sus claves en el mismo formato («RSA PRIVATE KEY»).
# Uso: docker/certificado/start.sh && (cd backend && cargo test -- --ignored con_certificado)
# Para quitarlo: docker rm -f nodidb-certificado
set -e
cd "$(dirname "$0")"
rm -rf out && mkdir out
sign() { # nombre, CN, extensiones
  openssl req -newkey rsa:2048 -nodes -keyout "out/$1.pk8" -out "out/$1.csr" -subj "/CN=$2" 2>/dev/null
  printf '%s\n' "$3" > "out/$1.ext"
  openssl x509 -req -in "out/$1.csr" -CA out/ca.crt -CAkey out/ca.key -CAcreateserial -days 365 -out "out/$1.crt" -extfile "out/$1.ext" 2>/dev/null
}
openssl req -x509 -newkey rsa:2048 -nodes -keyout out/ca.key -out out/ca.crt -days 365 -subj "/CN=NodiDB pruebas" 2>/dev/null
sign server localhost "subjectAltName=DNS:localhost
extendedKeyUsage=serverAuth"
sign client dev "extendedKeyUsage=clientAuth"
# LibreSSL (macOS) escribe PKCS#1 sin más; OpenSSL 3 necesita -traditional.
openssl rsa -in out/client.pk8 -traditional -out out/client.key 2>/dev/null || openssl rsa -in out/client.pk8 -out out/client.key 2>/dev/null
printf 'local all all trust\nhostssl all all all cert\n' > out/pg_hba.conf
docker rm -f nodidb-certificado >/dev/null 2>&1 || true
docker run -d --name nodidb-certificado -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev123 -p 5434:5432 -v "$PWD/out:/certs:ro" postgres:16 \
  sh -c 'cp /certs/server.pk8 /certs/server.crt /certs/ca.crt /certs/pg_hba.conf /tmp/ && chown postgres /tmp/server.* /tmp/ca.crt /tmp/pg_hba.conf && chmod 600 /tmp/server.pk8 && exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.pk8 -c ssl_ca_file=/tmp/ca.crt -c hba_file=/tmp/pg_hba.conf'
