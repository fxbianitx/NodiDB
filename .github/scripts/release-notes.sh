#!/usr/bin/env bash
# Novedades de una versión para el texto de la release. Uso: release-notes.sh vX.Y.Z
#
# De dónde salen, por orden:
#   1. CHANGELOG.md: la sección «## [X.Y.Z]» (o «## X.Y.Z», «## vX.Y.Z», con fecha detrás o sin ella).
#   2. El mensaje de la etiqueta anotada (git tag -a vX.Y.Z), sin la primera línea si es solo el título.
#   3. Si no hay ninguna: la lista de commits desde la etiqueta anterior.
# Nunca sale vacío ni con un texto de plantilla.
set -euo pipefail

tag="${1:?Uso: release-notes.sh vX.Y.Z}"
version="${tag#v}"
root="$(git rev-parse --show-toplevel)"

# 1. CHANGELOG.md
changelog="$root/CHANGELOG.md"
if [[ -f "$changelog" ]]; then
  section="$(awk -v v="$version" '
    function is_heading(line) { return line ~ /^## / }
    function matches(line,   h, c) {
      h = line
      sub(/^## +/, "", h); sub(/^\[/, "", h); sub(/^v/, "", h)
      c = substr(h, length(v) + 1, 1)
      return index(h, v) == 1 && (c == "" || c == "]" || c == " " || c == "\t" || c == "-")
    }
    is_heading($0) { if (inside) exit; if (matches($0)) { inside = 1; next } }
    inside { print }
  ' "$changelog" | sed -e '/./,$!d' | sed -e ':a' -e '/^\n*$/{$d;N;ba' -e '}')"
  if [[ -n "${section//[[:space:]]/}" ]]; then
    printf '%s\n' "$section"
    exit 0
  fi
fi

# 2. Mensaje de la etiqueta anotada (las ligeras no tienen mensaje propio: darían el del commit).
if [[ "$(git cat-file -t "$tag" 2>/dev/null)" == "tag" ]]; then
  message="$(git tag -l --format='%(contents)' "$tag" | sed '/-----BEGIN PGP SIGNATURE-----/,$d')"
  body="$(printf '%s\n' "$message" | sed '1d' | sed -e '/./,$!d')"
  if [[ -n "${body//[[:space:]]/}" ]]; then
    printf '%s\n' "$body"
    exit 0
  fi
fi

# 3. Commits desde la etiqueta anterior.
previous="$(git describe --tags --abbrev=0 "$tag^" 2>/dev/null || true)"
range="${previous:+$previous..}$tag"
echo "Cambios${previous:+ desde $previous}:"
echo
# La primera versión no tiene anterior: se cortan las más antiguas.
total="$(git rev-list --no-merges --count "$range")"
git log --no-merges --pretty='- %s' -n 40 "$range"
if (( total > 40 )); then echo "- … y $((total - 40)) cambios más"; fi
