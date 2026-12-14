#!/usr/bin/env bash
# Regenera cloudflare-trusted.caddy y cloudflare-remoto.caddy con los rangos oficiales de Cloudflare
# · AGR-004, SEC-009 R3.
# Uso (en el Droplet, dentro de /opt/yellowdata-agro):  ./actualizar-ips-cloudflare.sh
#
# Antes de reemplazar nada: descarga por HTTPS, valida cada rango (formato estricto, prefijos mínimos,
# cantidad mínima) y prueba la configuración nueva con `caddy validate` en un contenedor temporal.
# Si CUALQUIER paso falla, los archivos actuales no se tocan. Si hubo cambios, recarga Caddy.
# Pensado también para cron semanal (ver README).
#
# Las funciones de validación se prueban aisladas (deploy/agro/pruebas/): con
# ACTUALIZAR_SOLO_FUNCIONES=1 el script solo las define.
set -euo pipefail

OCTETO='(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])'
RE_IPV4="^${OCTETO}\.${OCTETO}\.${OCTETO}\.${OCTETO}\$"

es_ipv4() { [[ "$1" =~ $RE_IPV4 ]]; }

# Misma validación estricta que preparar-servidor.sh: «:::», «1:2», «:1::2» o grupos largos no pasan.
es_ipv6() {
  local d="$1" g n=0
  [[ "$d" =~ ^[0-9a-fA-F:]+$ ]] || return 1
  [[ "$d" == *:* ]] || return 1
  [[ "$d" != *:::* ]] || return 1
  local sin="${d/::/}"
  [[ "$sin" != *::* ]] || return 1
  if [[ "$d" == :* && "$d" != ::* ]]; then return 1; fi
  if [[ "$d" == *: && "$d" != *:: ]]; then return 1; fi
  local IFS=:
  # shellcheck disable=SC2086
  for g in $d; do
    [ -n "$g" ] || continue
    [[ "$g" =~ ^[0-9a-fA-F]{1,4}$ ]] || return 1
    n=$((n + 1))
  done
  if [[ "$d" == *::* ]]; then [ "$n" -le 7 ]; else [ "$n" -eq 8 ]; fi
}

# Rangos de Cloudflare: IPv4 con prefijo 12 a 32 (el más ancho que publican es /13) e IPv6 con 29 a 128
# (el más ancho es /29). Así «0.0.0.0/0», «::/0» o «10.0.0.0/8» no entran aunque vengan de la descarga.
valida_v4() {
  local c="$1" ip n
  [[ "$c" == */* ]] || return 1
  ip=${c%/*}; n=${c#*/}
  es_ipv4 "$ip" || return 1
  [[ "$n" =~ ^[0-9]{1,2}$ ]] || return 1
  [ "$n" -ge 12 ] && [ "$n" -le 32 ]
}
valida_v6() {
  local c="$1" ip n
  [[ "$c" == */* ]] || return 1
  ip=${c%/*}; n=${c#*/}
  es_ipv6 "$ip" || return 1
  [[ "$n" =~ ^[0-9]{1,3}$ ]] || return 1
  [ "$n" -ge 29 ] && [ "$n" -le 128 ]
}

if [ "${ACTUALIZAR_SOLO_FUNCIONES:-}" = 1 ]; then
  return 0 2>/dev/null || exit 0
fi

cd "$(dirname "$0")"
DESTINO_TRUSTED="${DESTINO_TRUSTED:-cloudflare-trusted.caddy}"
DESTINO_REMOTO="${DESTINO_REMOTO:-cloudflare-remoto.caddy}"
CA_ORIGEN="${CA_ORIGEN:-cloudflare-origin-pull-ca.pem}"  # CA de Authenticated Origin Pulls (README)
# Mismo digest que docker-compose.yml (ERR-011); al actualizar uno, actualiza el otro (una prueba los compara).
CADDY_IMAGEN="${CADDY_IMAGEN:-caddy:2.10-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d}"
URL_V4="${URL_V4:-https://www.cloudflare.com/ips-v4}"
URL_V6="${URL_V6:-https://www.cloudflare.com/ips-v6}"
MIN_V4=10  # hoy hay 15 y 7 de IPv6; si bajan de estos mínimos, la descarga está incompleta
MIN_V6=5

trabajo=$(mktemp -d)
trap 'rm -rf "$trabajo"' EXIT

bajar() {  # $1 = URL, $2 = archivo de salida
  curl --fail --silent --show-error --proto '=https' --tlsv1.2 --max-time 20 --retry 2 -o "$2" "$1"
}

bajar "$URL_V4" "$trabajo/v4.txt"
bajar "$URL_V6" "$trabajo/v6.txt"

v4=(); v6=()
while IFS= read -r linea || [ -n "$linea" ]; do
  linea=${linea//$'\r'/}
  [ -z "$linea" ] && continue
  valida_v4 "$linea" || { echo "Rango IPv4 inválido: '$linea'" >&2; exit 1; }
  v4+=("$linea")
done < "$trabajo/v4.txt"
while IFS= read -r linea || [ -n "$linea" ]; do
  linea=${linea//$'\r'/}
  [ -z "$linea" ] && continue
  valida_v6 "$linea" || { echo "Rango IPv6 inválido: '$linea'" >&2; exit 1; }
  v6+=("$linea")
done < "$trabajo/v6.txt"

[ "${#v4[@]}" -ge "$MIN_V4" ] || { echo "Solo ${#v4[@]} rangos IPv4 (mínimo $MIN_V4): descarga incompleta" >&2; exit 1; }
[ "${#v6[@]}" -ge "$MIN_V6" ] || { echo "Solo ${#v6[@]} rangos IPv6 (mínimo $MIN_V6): descarga incompleta" >&2; exit 1; }

rangos="${v4[*]} ${v6[*]}"
cabecera="# Generado por actualizar-ips-cloudflare.sh desde ips-v4 e ips-v6 de Cloudflare. No editar a mano."
printf '%s\ntrusted_proxies static %s\n' "$cabecera" "$rangos" > "$trabajo/trusted.nuevo"
printf '%s\n@fuera_de_cloudflare not remote_ip %s\n' "$cabecera" "$rangos" > "$trabajo/remoto.nuevo"

# Prueba la configuración completa con los archivos NUEVOS en un directorio aparte.
[ -f Caddyfile ] || { echo "Falta Caddyfile en $(pwd)" >&2; exit 1; }
[ -f "$CA_ORIGEN" ] || { echo "Falta $CA_ORIGEN (CA de Authenticated Origin Pulls, ver README)" >&2; exit 1; }
mkdir "$trabajo/conf"
cp Caddyfile "$trabajo/conf/Caddyfile"
cp "$CA_ORIGEN" "$trabajo/conf/$CA_ORIGEN"
cp "$trabajo/trusted.nuevo" "$trabajo/conf/cloudflare-trusted.caddy"
cp "$trabajo/remoto.nuevo" "$trabajo/conf/cloudflare-remoto.caddy"
if ! docker run --rm -e DOMINIO=validar.invalid -v "$trabajo/conf:/etc/caddy:ro" "$CADDY_IMAGEN" \
  caddy validate --config /etc/caddy/Caddyfile >"$trabajo/validar.log" 2>&1; then
  echo "caddy validate rechazó la configuración nueva; no se tocó ningún archivo:" >&2
  tail -5 "$trabajo/validar.log" >&2
  exit 1
fi

cambio=0
for par in "$trabajo/trusted.nuevo:$DESTINO_TRUSTED" "$trabajo/remoto.nuevo:$DESTINO_REMOTO"; do
  nuevo=${par%%:*}; destino=${par#*:}
  if [ -f "$destino" ] && cmp -s "$nuevo" "$destino"; then continue; fi
  # Se escribe en el mismo archivo (mismo inodo): Docker lo monta como archivo y un `mv` rompería el montaje.
  cat "$nuevo" > "$destino"
  cambio=1
done

if [ "$cambio" -eq 0 ]; then
  echo "Sin cambios (${#v4[@]} rangos IPv4, ${#v6[@]} IPv6)."
  exit 0
fi
echo "Actualizados $DESTINO_TRUSTED y $DESTINO_REMOTO (${#v4[@]} rangos IPv4, ${#v6[@]} IPv6)."

# Recarga Caddy si ya está corriendo (en la primera instalación todavía no existe).
if docker compose ps --status running --services 2>/dev/null | grep -qx caddy; then
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
  echo "Caddy recargado."
fi
