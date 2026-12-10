#!/usr/bin/env bash
# Pruebas de las funciones de validación de los scripts de deploy/agro (AGR-004, T10).
# Corre sin red, sin Docker y sin root:  bash deploy/agro/pruebas/pruebas.sh
# Carga cada script con su variable *_SOLO_FUNCIONES=1 (solo define funciones) y las prueba aisladas.
# Es un runner simple de bash: funciona con el bash 3.2 de macOS y con el de Ubuntu.
set -u

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEPLOY="$(cd "$AQUI/.." && pwd)"
TRABAJO="$(mktemp -d)"
trap 'rm -rf "$TRABAJO"' EXIT

total=0
fallos=0
pasa()  { total=$((total + 1)); }
falla() { total=$((total + 1)); fallos=$((fallos + 1)); echo "  FALLA $1"; }

# debe_pasar "desc" cmd...    ·   debe_fallar "desc" cmd...
debe_pasar()  { local d="$1"; shift; if "$@" >/dev/null 2>&1; then pasa; else falla "$d (esperaba éxito)"; fi; }
debe_fallar() { local d="$1"; shift; if "$@" >/dev/null 2>&1; then falla "$d (esperaba fallo)"; else pasa; fi; }
igual() { if [ "$2" = "$3" ]; then pasa; else falla "$1: esperaba '$3', obtuve '$2'"; fi; }

echo "== preparar-servidor.sh: IP de administración"
(
  export PREPARAR_SOLO_FUNCIONES=1
  # shellcheck source=/dev/null
  . "$DEPLOY/preparar-servidor.sh"
  set +e
  for caso in "203.0.113.7|203.0.113.7/32" "203.0.113.7/32|203.0.113.7/32" "203.0.113.0/24|203.0.113.0/24" \
              "203.0.113.128/25|203.0.113.128/25" "2001:db8::1|2001:db8::1/128" "2001:db8:abcd:ef00::/56|2001:db8:abcd:ef00::/56" \
              "2001:db8:1:2:3:4:5:6|2001:db8:1:2:3:4:5:6/128"; do
    entrada="${caso%%|*}"; esperado="${caso##*|}"
    r=$(normalizar_ip_admin "$entrada") || r="(rechazada)"
    igual "normalizar $entrada" "$r" "$esperado"
  done
  for mala in "0.0.0.0/0" "::/0" "10.0.0.0/8" "203.0.113.0/23" "203.0.0.0/16" "256.1.1.1" "1.2.3" "01.2.3.4" "203.0.113.7/33" \
              "203.0.113.7/032" "203.0.113.7/" "2001:db8::/32" "2001:db8::/48" ":::1" "1:2" ":1::2" "2001:db8::1/129" \
              "gggg::1" "203.0.113.7; rm -rf /" "" "cualquiera" "203.0.113.7 203.0.113.8"; do
    debe_fallar "IP_ADMIN '$mala'" normalizar_ip_admin "$mala"
  done
  echo "total=$total fallos=$fallos" > "$TRABAJO/r1"
)
cat "$TRABAJO/r1" 2>/dev/null

echo "== preparar-servidor.sh: ufw, ssh, llaves, huella de Docker"
(
  export PREPARAR_SOLO_FUNCIONES=1
  # shellcheck source=/dev/null
  . "$DEPLOY/preparar-servidor.sh"
  set +e

  UFW_VARIAS='Status: active

     To                         Action      From
     --                         ------      ----
[ 1] 22/tcp                     ALLOW IN    203.0.113.7
[ 2] 80/tcp                     ALLOW IN    Anywhere
[ 3] 443/tcp                    ALLOW IN    Anywhere
[ 4] 22/tcp (v6)                ALLOW IN    Anywhere (v6)
[ 5] 220/tcp                    ALLOW IN    Anywhere
[ 6] 2222/tcp                   ALLOW IN    Anywhere
[ 7] 22                         ALLOW IN    198.51.100.9
[10] 22/tcp                     ALLOW IN    192.0.2.1'
  igual "reglas del 22 en orden descendente (con [ 1] y [10])" "$(printf '%s\n' "$UFW_VARIAS" | reglas_22_desc | tr '\n' ' ')" "10 7 4 1 "
  igual "ufw sin reglas del 22" "$(printf 'Status: inactive\n' | reglas_22_desc | tr '\n' ' ')" ""

  UFW_BIEN='Status: active
[ 1] 22/tcp                     ALLOW IN    203.0.113.7
[ 2] 80/tcp                     ALLOW IN    Anywhere
[ 3] 443/tcp                    ALLOW IN    Anywhere'
  debe_pasar "solo queda el 22 de la IP vigente (/32)" solo_regla_22_vigente "$UFW_BIEN" "203.0.113.7/32"
  debe_fallar "otra IP en el 22" solo_regla_22_vigente "$UFW_BIEN" "203.0.113.8/32"
  debe_fallar "dos reglas del 22" solo_regla_22_vigente "$UFW_VARIAS" "203.0.113.7/32"
  debe_fallar "ninguna regla del 22" solo_regla_22_vigente '[ 1] 80/tcp  ALLOW IN  Anywhere' "203.0.113.7/32"
  debe_fallar "22 abierto a todos" solo_regla_22_vigente '[ 1] 22/tcp  ALLOW IN  Anywhere' "203.0.113.7/32"
  debe_pasar "rango /24 vigente" solo_regla_22_vigente '[ 1] 22/tcp  ALLOW IN  203.0.113.0/24' "203.0.113.0/24"
  debe_pasar "IPv6 /128 vigente" solo_regla_22_vigente '[ 1] 22/tcp  ALLOW IN  2001:db8::1' "2001:db8::1/128"

  debe_pasar "sshd -T correcto" ssh_ok $'port 22\npasswordauthentication no\npermitrootlogin no\nx11forwarding no'
  debe_fallar "sshd -T con contraseñas" ssh_ok $'passwordauthentication yes\npermitrootlogin no'
  debe_fallar "sshd -T con root" ssh_ok $'passwordauthentication no\npermitrootlogin yes'
  debe_fallar "sshd -T con root sin contraseña (prohibit-password no es «no»)" ssh_ok $'passwordauthentication no\npermitrootlogin prohibit-password'

  ssh-keygen -q -t ed25519 -N '' -C prueba -f "$TRABAJO/k_ed" >/dev/null
  ssh-keygen -q -t rsa -b 2048 -N '' -C prueba -f "$TRABAJO/k_rsa" >/dev/null
  ED=$(cat "$TRABAJO/k_ed.pub"); RSA=$(cat "$TRABAJO/k_rsa.pub")
  debe_pasar "llave ed25519 real" validar_llave "$ED"
  debe_fallar "llave rsa" validar_llave "$RSA"
  debe_fallar "dos líneas" validar_llave "$ED"$'\n'"$ED"
  debe_fallar "línea con CR" validar_llave "$ED"$'\r'
  debe_fallar "ed25519 con basura" validar_llave "ssh-ed25519 AAAAnoesunallave"
  debe_fallar "vacía" validar_llave ""
  debe_pasar "forma sk-ssh-ed25519@" forma_llave "sk-ssh-ed25519@openssh.com AAAA comentario"
  debe_fallar "forma ecdsa" forma_llave "ecdsa-sha2-nistp256 AAAA"
  debe_fallar "opciones antepuestas" forma_llave 'command="x" ssh-ed25519 AAAA'

  linea=$(linea_authorized_keys_deploy "$ED" "203.0.113.7/32")
  igual "authorized_keys de deploy: prefijo" "${linea%% ssh-ed25519*}" 'from="203.0.113.7/32",no-agent-forwarding,no-port-forwarding,no-X11-forwarding'
  igual "authorized_keys de deploy: es una sola línea" "$(printf '%s\n' "$linea" | wc -l | tr -d ' ')" "1"

  COLONES_BIEN='pub:-:4096:1:8D81803C0EBFCD88:1487788586:::-:::scESC::::::23::0:
fpr:::::::::9DC858229FC7DD38854AE2D88D81803C0EBFCD88:
uid:-::::1487788586::X::Docker Release (CE deb) <docker@docker.com>::::::::::0:
sub:-:4096:1:7EA0A9C3F273FCD8:1487788586:::::s::::::23:
fpr:::::::::AAAAAAAAAAAAAAAAAAAAAAAA7EA0A9C3F273FCD8:'
  igual "huella de una sola llave pública" "$(printf '%s\n' "$COLONES_BIEN" | huella_unica)" "9DC858229FC7DD38854AE2D88D81803C0EBFCD88"
  debe_fallar "dos llaves públicas en el archivo" bash -c 'printf "%s\n%s\n" "$1" "$1" | awk -F: '"'"'$1=="pub"{p++} $1=="fpr" && f==""{f=$10} END{ if (p==1 && f!="") print f; else exit 1 }'"'"'' _ "$COLONES_BIEN"
  debe_fallar "ninguna llave pública" bash -c 'printf "uid:x\n" | awk -F: '"'"'$1=="pub"{p++} $1=="fpr" && f==""{f=$10} END{ if (p==1 && f!="") print f; else exit 1 }'"'"''
  echo "total=$total fallos=$fallos" > "$TRABAJO/r2"
)
cat "$TRABAJO/r2" 2>/dev/null

echo "== desplegar.sh: etiqueta y digest"
(
  export DESPLEGAR_SOLO_FUNCIONES=1
  # shellcheck source=/dev/null
  . "$DEPLOY/desplegar.sh"
  set +e
  D64=$(printf 'a%.0s' $(seq 1 64))
  for ok in "a1b2c3d" "v1.2.0" "a_b-c.d" "A" "sha256:$D64" "a1b2c3d@sha256:$D64" "v1.2.0@sha256:$D64"; do
    debe_pasar "referencia '$ok'" validar_referencia "$ok"
  done
  for mal in "" "-x" ".x" "../x" "v1;rm -rf /" 'v1$(id)' "v 1" "sha256:abc" "sha256:${D64}0" "sha256:$(printf 'A%.0s' $(seq 1 64))" \
             "SHA256:$D64" "a@sha256:zz" "a@b@sha256:$D64" "@sha256:$D64" "a@" "$(printf 'x%.0s' $(seq 1 129))" "a/b" "reg.io/x:v1"; do
    debe_fallar "referencia '$mal'" validar_referencia "$mal"
  done
  igual "sufijo de etiqueta" "$(sufijo_imagen v1)" ":v1"
  igual "sufijo de digest" "$(sufijo_imagen "sha256:$D64")" "@sha256:$D64"
  igual "sufijo de etiqueta con digest" "$(sufijo_imagen "v1@sha256:$D64")" ":v1@sha256:$D64"
  echo "total=$total fallos=$fallos" > "$TRABAJO/r3"
)
cat "$TRABAJO/r3" 2>/dev/null

echo "== actualizar-ips-cloudflare.sh: rangos"
(
  export ACTUALIZAR_SOLO_FUNCIONES=1
  # shellcheck source=/dev/null
  . "$DEPLOY/actualizar-ips-cloudflare.sh"
  set +e
  for ok in 173.245.48.0/20 103.21.244.0/22 104.16.0.0/13 162.158.0.0/15 131.0.72.0/22 198.41.128.0/17; do
    debe_pasar "IPv4 $ok" valida_v4 "$ok"
  done
  for mal in "0.0.0.0/0" "10.0.0.0/8" "1.2.3.0/11" "1.2.3.4" "256.0.0.0/16" "1.2.3.0/33" "1.2.3.0/ab" "1.2.3.0/16;ls" "1.2.3/16" "01.2.3.0/16" "" "::/0" "2400:cb00::/32"; do
    debe_fallar "IPv4 '$mal'" valida_v4 "$mal"
  done
  for ok in 2400:cb00::/32 2606:4700::/32 2803:f800::/32 2405:b500::/32 2405:8100::/32 2a06:98c0::/29 2c0f:f248::/32; do
    debe_pasar "IPv6 $ok" valida_v6 "$ok"
  done
  for mal in "::/0" ":::/1" "::/28" "2001:db8::/28" "2400:cb00::/130" "2400:cb00:::/32" "gggg::/32" "1:2:3/32" "2400:cb00::" \
             "2400:cb00:0:0:0:0:0:0:1/32" ":1::2/32" "12345::/32" "1.2.3.0/16" "" "2400:cb00::/32;ls"; do
    debe_fallar "IPv6 '$mal'" valida_v6 "$mal"
  done
  echo "total=$total fallos=$fallos" > "$TRABAJO/r4"
)
cat "$TRABAJO/r4" 2>/dev/null

echo "== actualizar-ips-cloudflare.sh: el script completo con curl y docker simulados"
(
  set +e
  R="$TRABAJO/act"; mkdir -p "$R/bin"
  cp "$DEPLOY/actualizar-ips-cloudflare.sh" "$R/"
  printf '# prueba\n' > "$R/Caddyfile"
  printf 'pem de prueba\n' > "$R/cloudflare-origin-pull-ca.pem"
  for i in $(seq 1 12); do echo "198.51.100.$((i * 8))/29"; done > "$R/v4.txt"
  for i in 1 2 3 4 5 6; do echo "2001:db8:$i::/48"; done > "$R/v6.txt"
  # curl simulado: copia el archivo según la URL
  printf '%s\n' '#!/usr/bin/env bash' 'out=""; url=""' \
    'while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2;; http*) url="$1"; shift;; *) shift;; esac; done' \
    'case "$url" in *v4) cp "$STUB_V4" "$out";; *v6) cp "$STUB_V6" "$out";; esac' > "$R/bin/curl"
  # docker simulado: `run` (caddy validate) sale con DOCKER_RUN_EXIT; lo demás no hace nada
  printf '%s\n' '#!/usr/bin/env bash' '[ "$1" = run ] && exit "${DOCKER_RUN_EXIT:-0}"' 'exit 0' > "$R/bin/docker"
  chmod +x "$R/bin/curl" "$R/bin/docker"
  export PATH="$R/bin:$PATH" STUB_V4="$R/v4.txt" STUB_V6="$R/v6.txt"

  # 1. caddy validate falla: no se crea ningún archivo
  DOCKER_RUN_EXIT=1 bash "$R/actualizar-ips-cloudflare.sh" >/dev/null 2>&1
  [ $? -ne 0 ] && pasa || falla "caddy validate rechaza: el script debe fallar"
  { [ ! -e "$R/cloudflare-trusted.caddy" ] && [ ! -e "$R/cloudflare-remoto.caddy" ]; } && pasa || falla "caddy validate rechaza: no debe crear archivos"

  # 2. todo bien: crea los dos archivos
  DOCKER_RUN_EXIT=0 bash "$R/actualizar-ips-cloudflare.sh" >/dev/null 2>&1
  [ $? -eq 0 ] && pasa || falla "caso feliz: el script debe terminar bien"
  grep -q '^trusted_proxies static 198.51.100.8/29' "$R/cloudflare-trusted.caddy" && pasa || falla "trusted_proxies no quedó escrito"
  grep -q '^@fuera_de_cloudflare not remote_ip' "$R/cloudflare-remoto.caddy" && pasa || falla "remote_ip no quedó escrito"
  cp "$R/cloudflare-trusted.caddy" "$R/trusted.antes"; cp "$R/cloudflare-remoto.caddy" "$R/remoto.antes"

  # 3. descarga con un rango peligroso: falla y los archivos existentes quedan intactos
  { cat "$R/v4.txt"; echo "0.0.0.0/0"; } > "$R/v4mal.txt"
  STUB_V4="$R/v4mal.txt" bash "$R/actualizar-ips-cloudflare.sh" >/dev/null 2>&1
  [ $? -ne 0 ] && pasa || falla "0.0.0.0/0 en la descarga: el script debe fallar"
  cmp -s "$R/cloudflare-trusted.caddy" "$R/trusted.antes" && cmp -s "$R/cloudflare-remoto.caddy" "$R/remoto.antes" && pasa || falla "0.0.0.0/0: los archivos cambiaron"

  # 4. caddy validate falla con archivos ya existentes: no se reescriben
  { cat "$R/v4.txt"; echo "198.51.100.200/29"; } > "$R/v4nuevo.txt"
  STUB_V4="$R/v4nuevo.txt" DOCKER_RUN_EXIT=1 bash "$R/actualizar-ips-cloudflare.sh" >/dev/null 2>&1
  [ $? -ne 0 ] && pasa || falla "validate falla con archivos previos: el script debe fallar"
  cmp -s "$R/cloudflare-trusted.caddy" "$R/trusted.antes" && cmp -s "$R/cloudflare-remoto.caddy" "$R/remoto.antes" && pasa || falla "validate falla: los archivos existentes cambiaron"

  # 5. lista corta
  head -3 "$R/v4.txt" > "$R/v4corto.txt"
  STUB_V4="$R/v4corto.txt" bash "$R/actualizar-ips-cloudflare.sh" >/dev/null 2>&1
  [ $? -ne 0 ] && pasa || falla "lista corta: el script debe fallar"

  # 6. sin la CA de origin pull: falla antes de tocar nada
  rm -f "$R/cloudflare-origin-pull-ca.pem"
  bash "$R/actualizar-ips-cloudflare.sh" >/dev/null 2>&1
  [ $? -ne 0 ] && pasa || falla "sin CA de origin pull: el script debe fallar"
  echo "total=$total fallos=$fallos" > "$TRABAJO/r5"
)
cat "$TRABAJO/r5" 2>/dev/null

echo "== el token del registro nunca va en la línea de comandos"
(
  set +e
  if grep -nE 'GITLAB_REGISTRY_TOKEN=' "$DEPLOY/README.md" "$DEPLOY/desplegar.sh"; then falla "el token aparece como GITLAB_REGISTRY_TOKEN= en el README o en desplegar.sh"; else pasa; fi
  grep -q 'read -rsp' "$DEPLOY/desplegar.sh" && pasa || falla "desplegar.sh debe pedir el token con read -rs"
  grep -q 'DOCKER_CONFIG' "$DEPLOY/desplegar.sh" && pasa || falla "desplegar.sh debe usar un DOCKER_CONFIG temporal"
  grep -q "00-yellowdata.conf" "$DEPLOY/preparar-servidor.sh" && pasa || falla "el drop-in de sshd debe llamarse 00-yellowdata.conf"
  echo "total=$total fallos=$fallos" > "$TRABAJO/r6"
)
cat "$TRABAJO/r6" 2>/dev/null

# Cada bloque corre en un subshell: se suman los totales por separado.
suma=0; sumaf=0
for f in "$TRABAJO"/r[0-9]*; do
  t=$(sed -E 's/total=([0-9]+) fallos=([0-9]+)/\1/' "$f"); fl=$(sed -E 's/total=([0-9]+) fallos=([0-9]+)/\2/' "$f")
  suma=$((suma + t)); sumaf=$((sumaf + fl))
done
echo
echo "Pruebas de scripts: $suma ejecutadas, $sumaf con fallo"
[ "$sumaf" -eq 0 ]
