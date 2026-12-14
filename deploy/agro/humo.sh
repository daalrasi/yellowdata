#!/usr/bin/env bash
# Prueba de humo de la Plataforma Agro sobre una URL real · AGR-004: AC1, AC2 y AC3.
#   ./humo.sh https://agro.yellowdata.com.co
#
# Comprueba, solo con curl y sin credenciales:
#   AC1  la demo responde 200 con el banner «Demo con datos ficticios»; `/` redirige a la demo
#   AC2  http:// redirige a https:// y el certificado es válido (curl sin -k)
#   AC3  CSP (default-src 'self', frame-ancestors 'none', base-uri, form-action, object-src, nonce sin
#        unsafe-inline) y nosniff, Referrer-Policy, Permissions-Policy y HSTS
#   extra  /api/** da 404 y las rutas del sitio principal redirigen a yellowdata.com.co
#
# Solo lee: hace GET/HEAD. Para probar en local (sin TLS) acepta http://localhost:PUERTO o
# http://127.0.0.1:PUERTO y entonces omite AC2 y HSTS. Sale con código 1 si algo falla.
set -uo pipefail

URL="${1:-}"
SITIO_PRINCIPAL="https://yellowdata.com.co"
DEMO="/sectores/agro/plataforma"

if [[ ! "$URL" =~ ^https://[A-Za-z0-9.-]+$ && ! "$URL" =~ ^http://(localhost|127\.0\.0\.1):[0-9]{2,5}$ ]]; then
  echo "Uso: ./humo.sh https://dominio   (o http://localhost:PUERTO para pruebas locales)" >&2
  exit 2
fi
URL="${URL%/}"
LOCAL=0
[[ "$URL" == http://* ]] && LOCAL=1
HOST="${URL#*://}"

fallos=0
ok() { echo "  ok    $1"; }
mal() { echo "  FALLA $1"; fallos=$((fallos + 1)); }
verifica() {  # $1 = descripción, resto = condición como comando
  local d="$1"
  shift
  if "$@"; then ok "$d"; else mal "$d"; fi
}

CURL=(curl --silent --show-error --max-time 20 --proto '=http,https')
cabeceras() { "${CURL[@]}" -D - -o /dev/null "$@" | tr -d '\r'; }
cabecera() {  # $1 = nombre, entrada estándar = cabeceras; imprime el valor
  awk -v n="$(echo "$1" | tr 'A-Z' 'a-z')" 'BEGIN{FS=": "} tolower($1)==n {sub(/^[^:]*: /,""); print; exit}'
}
coincide() { [[ "$1" =~ $2 ]]; }
empieza_con() { [[ "$1" == "$2"* ]]; }
estado() { head -1 | awk '{print $2}'; }

echo "Humo sobre $URL"

echo "AC1 · la demo carga con su banner"
H=$(cabeceras "$URL$DEMO") || { mal "no se pudo conectar a $URL$DEMO"; exit 1; }
verifica "GET $DEMO responde 200" [ "$(echo "$H" | estado)" = 200 ]
CUERPO=$("${CURL[@]}" "$URL$DEMO") || CUERPO=""
verifica "el HTML trae el banner «Demo con datos ficticios»" grep -q "Demo con datos ficticios" <<<"$CUERPO"
RAIZ=$(cabeceras "$URL/")
verifica "GET / responde 308" [ "$(echo "$RAIZ" | estado)" = 308 ]
verifica "GET / apunta a $DEMO" [ "$(echo "$RAIZ" | cabecera location | sed 's#^https\?://[^/]*##')" = "$DEMO" ]

if [ "$LOCAL" -eq 0 ]; then
  echo "AC2 · HTTP→HTTPS y certificado válido"
  # --proto =http: no sigue nada; se mira la redirección tal cual.
  HH=$(cabeceras "http://$HOST/")
  codigo=$(echo "$HH" | estado)
  verifica "http://$HOST/ redirige ($codigo)" coincide "$codigo" '^(301|302|307|308)$'
  verifica "la redirección apunta a https://$HOST/" empieza_con "$(echo "$HH" | cabecera location)" "https://$HOST/"
  # curl sin -k falla si el certificado no es válido o no coincide con el nombre.
  verifica "el certificado TLS es válido (sin -k)" "${CURL[@]}" -o /dev/null "$URL/"
fi

echo "AC3 · cabeceras de seguridad"
CSP=$(echo "$H" | cabecera content-security-policy)
verifica "hay Content-Security-Policy" [ -n "$CSP" ]
for d in "default-src 'self'" "frame-ancestors 'none'" "base-uri 'self'" "form-action 'self'" "object-src 'none'"; do
  verifica "CSP contiene $d" grep -qF "$d" <<<"$CSP"
done
SCRIPT=$(tr ';' '\n' <<<"$CSP" | sed 's/^ *//' | grep '^script-src' || true)
verifica "script-src usa nonce" grep -qE "'nonce-[A-Za-z0-9+/=]+'" <<<"$SCRIPT"
verifica "script-src sin 'unsafe-inline' ni 'unsafe-eval'" bash -c '! grep -qE "unsafe-(inline|eval)" <<<"$1"' _ "$SCRIPT"
verifica "CSP sin orígenes externos" bash -c '! grep -qE "https?:|\*" <<<"$1"' _ "$CSP"
verifica "X-Content-Type-Options: nosniff" [ "$(echo "$H" | cabecera x-content-type-options)" = nosniff ]
verifica "Referrer-Policy: strict-origin-when-cross-origin" [ "$(echo "$H" | cabecera referrer-policy)" = strict-origin-when-cross-origin ]
verifica "hay Permissions-Policy" [ -n "$(echo "$H" | cabecera permissions-policy)" ]
if [ "$LOCAL" -eq 0 ]; then
  hsts=$(echo "$H" | cabecera strict-transport-security)
  verifica "HSTS con max-age de al menos un año" bash -c '[[ "$1" =~ max-age=([0-9]+) ]] && [ "${BASH_REMATCH[1]}" -ge 31536000 ]' _ "$hsts"
fi

echo "Rutas"
verifica "/api/chat da 404 (no redirige)" [ "$(cabeceras "$URL/api/chat" | estado)" = 404 ]
CASOS=$(cabeceras "$URL/casos/asistente-seguros")
verifica "/casos/... responde 308" [ "$(echo "$CASOS" | estado)" = 308 ]
verifica "/casos/... apunta a $SITIO_PRINCIPAL/casos/asistente-seguros" [ "$(echo "$CASOS" | cabecera location)" = "$SITIO_PRINCIPAL/casos/asistente-seguros" ]

echo
if [ "$fallos" -eq 0 ]; then
  echo "Humo OK"
else
  echo "Humo con $fallos fallo(s)"
  exit 1
fi
