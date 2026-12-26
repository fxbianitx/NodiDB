#!/bin/sh
# Compila NodiDB.app de desarrollo firmada siempre con el mismo certificado.
#
# Por qué: macOS solo deja leer una contraseña del llavero a la app que la guardó, y la reconoce por su
# firma. Sin certificado, cada compilación lleva una firma provisional distinta y el llavero vuelve a
# pedir la contraseña. Con un certificado estable basta «Permitir siempre» una vez.
#
# Certificado: NODIDB_SIGNING_IDENTITY si está definida; si no, el primer «Apple Development» del
# llavero (el gratuito de Xcode). Si no hay ninguno, compila sin firma estable y lo avisa.
set -e
cd "$(dirname "$0")/.."

identity="${NODIDB_SIGNING_IDENTITY:-}"
if [ -z "$identity" ] && [ "$(uname)" = "Darwin" ]; then
  # El hash (40 hex) identifica el certificado sin depender del nombre.
  identity=$(security find-identity -v -p codesigning 2>/dev/null | awk '/"Apple Development/ { print $2; exit }')
fi

if [ -n "$identity" ]; then
  echo "Firmando con el certificado $identity"
  export APPLE_SIGNING_IDENTITY="$identity"
else
  echo "Aviso: no hay certificado de firma; el llavero volverá a pedir la contraseña tras cada compilación."
  echo "       Crea uno en Xcode (Ajustes → Cuentas → Gestionar certificados) o define NODIDB_SIGNING_IDENTITY."
fi

exec pnpm --dir ../frontend tauri build --debug --bundles app "$@"
