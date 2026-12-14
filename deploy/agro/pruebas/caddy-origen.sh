#!/usr/bin/env bash
# Prueba de que Caddy rechaza lo que no viene de Cloudflare · AGR-004, SEC-009 R3.
#   bash deploy/agro/pruebas/caddy-origen.sh        (necesita docker y openssl; baja la imagen de Caddy fijada por digest)
#
# Usa el Caddyfile real con CAs y rangos SINTÉTICOS (nada de Cloudflare ni de producción) y comprueba:
#   1. sin certificado de cliente (Authenticated Origin Pulls) no hay conexión TLS
#   2. con un certificado de cliente de OTRA CA tampoco
#   3. con un certificado válido pero desde una IP fuera de los rangos de Cloudflare: 403 «Acceso denegado»
#   4. con certificado válido y desde un rango permitido, la petición llega al proxy inverso (502: aquí
#      no hay app detrás; lo que importa es que ya no es 403)
set -u

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CADDYFILE="$AQUI/../Caddyfile"
PUERTO="${PUERTO_PRUEBA:-18443}"
NOMBRE="agro-caddy-origen-prueba-$$"
# Mismo digest que docker-compose.yml (ERR-011)
IMAGEN="${CADDY_IMAGEN:-caddy:2.10-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d}"

command -v docker >/dev/null && command -v openssl >/dev/null || { echo "Hace falta docker y openssl: prueba omitida." >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "El daemon de Docker no responde: prueba omitida." >&2; exit 2; }

T="$(mktemp -d)"
cleanup() { docker rm -f "$NOMBRE" >/dev/null 2>&1; rm -rf "$T"; }
trap cleanup EXIT

fallos=0
verifica() { if "${@:2}"; then echo "  ok    $1"; else echo "  FALLA $1"; fallos=$((fallos + 1)); fi; }

# --- CAs y certificados de cliente sintéticos ---
crear_ca() {  # $1 = prefijo
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$T/$1-ca.key" -out "$T/$1-ca.pem" -days 2 -subj "/CN=ca-de-prueba-$1" >/dev/null 2>&1
}
crear_cliente() {  # $1 = prefijo de la CA
  openssl req -newkey rsa:2048 -nodes -keyout "$T/$1-cli.key" -out "$T/$1-cli.csr" -subj "/CN=cliente-$1" >/dev/null 2>&1
  openssl x509 -req -in "$T/$1-cli.csr" -CA "$T/$1-ca.pem" -CAkey "$T/$1-ca.key" -CAcreateserial -out "$T/$1-cli.pem" -days 2 >/dev/null 2>&1
}
crear_ca buena; crear_cliente buena
crear_ca otra;  crear_cliente otra

mkdir "$T/conf"
cp "$CADDYFILE" "$T/conf/Caddyfile"
cp "$T/buena-ca.pem" "$T/conf/cloudflare-origin-pull-ca.pem"
printf 'trusted_proxies static 198.51.100.0/24\n' > "$T/conf/cloudflare-trusted.caddy"
printf '@fuera_de_cloudflare not remote_ip 198.51.100.0/24\n' > "$T/conf/cloudflare-remoto.caddy"
chmod -R a+rX "$T/conf"

docker run -d --name "$NOMBRE" -e DOMINIO=localhost -p "127.0.0.1:$PUERTO:443" -v "$T/conf:/etc/caddy:ro" "$IMAGEN" >/dev/null \
  || { echo "No se pudo arrancar Caddy" >&2; exit 1; }

URL="https://localhost:$PUERTO/"
con_cliente() { curl -sk --max-time 5 --cert "$T/buena-cli.pem" --key "$T/buena-cli.key" "$@"; }
for _ in $(seq 1 30); do
  con_cliente -o /dev/null "$URL" 2>/dev/null && break
  sleep 1
done

sin_cliente() { ! curl -sk --max-time 5 -o /dev/null "$URL"; }
cliente_otra_ca() { ! curl -sk --max-time 5 --cert "$T/otra-cli.pem" --key "$T/otra-cli.key" -o /dev/null "$URL"; }
codigo_403() { [ "$(con_cliente -o /dev/null -w '%{http_code}' "$URL")" = 403 ]; }
cuerpo_denegado() { con_cliente "$URL" | grep -q 'Acceso denegado'; }

verifica "sin certificado de cliente no hay conexión" sin_cliente
verifica "certificado de cliente de otra CA: sin conexión" cliente_otra_ca
verifica "certificado válido, IP fuera de Cloudflare: 403" codigo_403
verifica "el cuerpo del 403 es «Acceso denegado»" cuerpo_denegado

# Ahora el rango permitido incluye la IP desde la que se conecta el host (la del puente de Docker).
printf '@fuera_de_cloudflare not remote_ip 0.0.0.0/0 ::/0\n' > "$T/conf/cloudflare-remoto.caddy"
docker exec "$NOMBRE" caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1
sleep 2
llega_al_proxy() { local c; c=$(con_cliente -o /dev/null -w '%{http_code}' "$URL"); [ "$c" = 502 ] || [ "$c" = 200 ] || [ "$c" = 308 ]; }
verifica "certificado válido y rango permitido: llega al proxy inverso (ya no es 403)" llega_al_proxy

[ "$fallos" -eq 0 ] && echo "Caddy rechaza lo que no viene de Cloudflare: OK" || { echo "$fallos fallo(s)"; docker logs "$NOMBRE" 2>&1 | tail -15; exit 1; }
