#!/usr/bin/env bash
# Preparación (e idempotente) del Droplet permanente de la Plataforma Agro · AGR-004 (R5), SEC-009 R1/R2.
# Ubuntu LTS. Se ejecuta como root, desde el Mac, y se puede repetir sin romper nada:
#
#   ssh root@IP "bash -s -- '$(cat ~/.ssh/agro_admin.pub)' '$(cat ~/.ssh/agro_deploy.pub)' 'IP_DE_DANIEL/32'" \
#     < deploy/agro/preparar-servidor.sh
#
#   1. LLAVE_ADMIN   llave pública ed25519 del usuario `admin` (sudo, solo con llave): mantenimiento
#   2. LLAVE_DEPLOY  llave pública ed25519 DEDICADA de `deploy` (sin sudo); solo entra desde IP_ADMIN
#   3. IP_ADMIN      IP desde la que se permite SSH: IPv4 /32 o prefijo >= 24, IPv6 prefijo >= 56
#                    (sin prefijo se toma /32 o /128). No se aceptan rangos amplios.
#
# Qué deja hecho:
#   - usuarios `admin` y `deploy` sin contraseña; SSH solo con llave, sin root y sin contraseña
#   - ufw: entrada denegada por defecto; 80/tcp y 443/tcp abiertos; 22/tcp SOLO desde IP_ADMIN
#   - fail2ban para SSH, actualizaciones automáticas de seguridad (unattended-upgrades)
#   - Docker Engine y compose del repositorio oficial, con la llave verificada por huella
#
# DECISIÓN SOBRE EL PUERTO 22 (R5 dice «solo 80/443»): hacia internet solo quedan expuestos 80 y 443.
# El 22 está cerrado para todos salvo la IP de Daniel, por DOS capas: el Cloud Firewall de DigitalOcean
# (fuera del servidor, se configura al crear el Droplet: ver README) y ufw (aquí). Un escaneo de puertos
# desde cualquier otra IP ve solo 80 y 443 (AC5).
#
# Las funciones de validación están al principio y se prueban aisladas (deploy/agro/pruebas/):
# con PREPARAR_SOLO_FUNCIONES=1 el script solo las define y no hace nada más.
set -euo pipefail

DIR=/opt/yellowdata-agro
# Huella oficial de la llave GPG de Docker (https://docs.docker.com/engine/install/ubuntu/)
HUELLA_DOCKER="9DC858229FC7DD38854AE2D88D81803C0EBFCD88"

# ---------------------------------------------------------------- validaciones (puras, sin efectos)

OCTETO='(25[0-5]|2[0-4][0-9]|1[0-9]{2}|[1-9]?[0-9])'
RE_IPV4="^${OCTETO}\.${OCTETO}\.${OCTETO}\.${OCTETO}\$"

es_ipv4() { [[ "$1" =~ $RE_IPV4 ]]; }

# IPv6 sin prefijo: solo hexadecimal y ':', grupos de 1 a 4 dígitos, a lo sumo un «::», 8 grupos
# completos o menos de 8 con «::». Rechaza «:::», «1:2», «:1::2» y similares.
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

# Imprime la IP de administración normalizada (con prefijo) o falla.
#   IPv4: /32 o prefijo entre 24 y 32.   IPv6: prefijo entre 56 y 128.   Sin prefijo: /32 o /128.
normalizar_ip_admin() {
  local entrada="$1" dir prefijo
  dir="${entrada%%/*}"
  if [[ "$entrada" == */* ]]; then
    prefijo="${entrada#*/}"
    [[ "$prefijo" =~ ^[0-9]{1,3}$ ]] || return 1
    [[ "$prefijo" == 0 || "$prefijo" != 0* ]] || return 1  # sin ceros a la izquierda
  else
    prefijo=""
  fi
  if es_ipv4 "$dir"; then
    prefijo="${prefijo:-32}"
    [ "$prefijo" -ge 24 ] && [ "$prefijo" -le 32 ] || return 1
  elif es_ipv6 "$dir"; then
    prefijo="${prefijo:-128}"
    [ "$prefijo" -ge 56 ] && [ "$prefijo" -le 128 ] || return 1
  else
    return 1
  fi
  printf '%s/%s\n' "$dir" "$prefijo"
}

# Forma de la llave: una sola línea que empieza con ssh-ed25519 o sk-ssh-ed25519@ (llave de hardware).
forma_llave() {
  local k="$1"
  [[ "$k" != *$'\n'* && "$k" != *$'\r'* ]] || return 1
  [[ "$k" == "ssh-ed25519 "* || "$k" == "sk-ssh-ed25519@"* ]]
}

# La forma y además que ssh-keygen la reconozca como llave pública real.
validar_llave() {
  local f ok=0
  forma_llave "$1" || return 1
  f=$(mktemp)
  printf '%s\n' "$1" > "$f"
  ssh-keygen -l -f "$f" >/dev/null 2>&1 && ok=1
  rm -f "$f"
  [ "$ok" -eq 1 ]
}

# Línea de authorized_keys de `deploy`: solo entra desde la IP de Daniel y sin reenvíos.
linea_authorized_keys_deploy() {  # $1 = llave, $2 = IP_ADMIN normalizada
  printf 'from="%s",no-agent-forwarding,no-port-forwarding,no-X11-forwarding %s\n' "$2" "$1"
}

# `gpg --show-keys --with-colons` de la llave de Docker: exige exactamente UNA llave pública y
# imprime la huella de la principal.
huella_unica() {
  awk -F: '$1=="pub"{p++} $1=="fpr" && f==""{f=$10} END{ if (p==1 && f!="") print f; else exit 1 }'
}

# `ufw status numbered` por la entrada estándar: imprime los números de las reglas del puerto 22
# en orden DESCENDENTE (se borran de mayor a menor para que la numeración no se corra).
# Entiende «[ 1]» y «[10]».
reglas_22_desc() {
  awk '
    match($0, /^\[ *[0-9]+\]/) {
      num = substr($0, 2, RLENGTH - 2); gsub(/ /, "", num)
      resto = substr($0, RLENGTH + 1); sub(/^ +/, "", resto)
      split(resto, c, " ")
      if (c[1] ~ /^22(\/(tcp|udp))?$/) print num
    }' | sort -rn
}

# Éxito solo si en `ufw status numbered` (arg 1) queda UNA regla del 22 y es la de la IP vigente (arg 2).
solo_regla_22_vigente() {
  local texto="$1" ip="$2"
  ip="${ip%/32}"; ip="${ip%/128}"
  printf '%s\n' "$texto" | awk -v ip="$ip" '
    match($0, /^\[ *[0-9]+\]/) {
      resto = substr($0, RLENGTH + 1); sub(/^ +/, "", resto)
      n = split(resto, c, " ")
      if (c[1] ~ /^22(\/(tcp|udp))?$/) {
        total++
        for (i = 2; i <= n; i++) if (c[i] == ip) coincide++
      }
    }
    END { exit !(total == 1 && coincide == 1) }'
}

# `sshd -T` (arg 1): contraseñas y root deben estar en «no».
ssh_ok() {
  grep -qx 'passwordauthentication no' <<<"$1" && grep -qx 'permitrootlogin no' <<<"$1"
}

# ---------------------------------------------------------------- ejecución

principal() {
  local LLAVE_ADMIN="${1:-}" LLAVE_DEPLOY="${2:-}" IP_ENTRADA="${3:-}" IP_ADMIN

  uso() { echo "Uso: bash preparar-servidor.sh '<llave ed25519 admin>' '<llave ed25519 deploy>' '<IP_ADMIN[/prefijo]>'" >&2; exit 1; }
  [ "$(id -u)" -eq 0 ] || { echo "Ejecuta como root." >&2; exit 1; }
  if [ -z "$LLAVE_ADMIN" ] || [ -z "$LLAVE_DEPLOY" ] || [ -z "$IP_ENTRADA" ]; then uso; fi
  IP_ADMIN=$(normalizar_ip_admin "$IP_ENTRADA") || {
    echo "IP_ADMIN inválida o demasiado amplia: '$IP_ENTRADA' (IPv4 /32 o prefijo >= 24; IPv6 prefijo >= 56)." >&2
    exit 1
  }
  . /etc/os-release
  [ "${ID:-}" = ubuntu ] || { echo "Solo Ubuntu LTS (esto es ${ID:-desconocido})." >&2; exit 1; }

  # Se valida todo antes de tocar nada (evita quedar fuera del servidor).
  validar_llave "$LLAVE_ADMIN" || { echo "LLAVE_ADMIN inválida: debe ser UNA línea ssh-ed25519 (o sk-ssh-ed25519@)." >&2; exit 1; }
  validar_llave "$LLAVE_DEPLOY" || { echo "LLAVE_DEPLOY inválida: debe ser UNA línea ssh-ed25519 (o sk-ssh-ed25519@)." >&2; exit 1; }

  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -y -q ca-certificates curl gnupg ufw fail2ban unattended-upgrades

  # --- Docker desde su repositorio oficial, con la llave verificada ---
  install -m 0755 -d /etc/apt/keyrings
  if [ ! -f /etc/apt/keyrings/docker.gpg ]; then
    local tmp huella
    tmp=$(mktemp)
    curl -fsSL --proto '=https' --tlsv1.2 https://download.docker.com/linux/ubuntu/gpg -o "$tmp"
    huella=$(gpg --show-keys --with-colons "$tmp" | huella_unica) || {
      rm -f "$tmp"
      echo "El archivo descargado no trae exactamente una llave pública de Docker." >&2
      exit 1
    }
    if [ "$huella" != "$HUELLA_DOCKER" ]; then
      rm -f "$tmp"
      echo "La llave de Docker no coincide con la huella oficial ($huella)." >&2
      exit 1
    fi
    gpg --dearmor < "$tmp" > /etc/apt/keyrings/docker.gpg
    rm -f "$tmp"
    chmod a+r /etc/apt/keyrings/docker.gpg
  fi
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-compose-plugin
  install -d -m 755 /etc/docker
  cat > /etc/docker/daemon.json <<'FIN_DOCKER'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" },
  "live-restore": true
}
FIN_DOCKER
  systemctl enable docker
  systemctl restart docker

  # --- Usuarios: sin contraseña. `deploy` está en el grupo docker (equivale a root sobre el servidor:
  # por eso su llave es dedicada, no tiene sudo y solo entra desde IP_ADMIN). ---
  crear_usuario() {  # $1 = usuario, $2 = línea completa de authorized_keys
    id "$1" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$1"
    install -d -m 700 -o "$1" -g "$1" "/home/$1/.ssh"
    printf '%s\n' "$2" > "/home/$1/.ssh/authorized_keys"
    chown "$1:$1" "/home/$1/.ssh/authorized_keys"
    chmod 600 "/home/$1/.ssh/authorized_keys"
  }
  crear_usuario admin "$LLAVE_ADMIN"
  crear_usuario deploy "$(linea_authorized_keys_deploy "$LLAVE_DEPLOY" "$IP_ADMIN")"
  usermod -aG sudo admin
  printf 'admin ALL=(ALL) NOPASSWD:ALL\n' > /etc/sudoers.d/90-admin
  chmod 440 /etc/sudoers.d/90-admin
  visudo -cf /etc/sudoers.d/90-admin >/dev/null
  usermod -aG docker deploy
  install -d -m 750 -o deploy -g deploy "$DIR"

  # --- SSH: solo llave, sin root, sin contraseña. El nombre 00- hace que gane sobre otros drop-ins
  # (sshd usa el PRIMER valor que lee; 50-cloud-init.conf de Ubuntu activa contraseñas en algunos
  # Droplets). Se prueba la configuración y se VERIFICA el valor efectivo antes de recargar. ---
  rm -f /etc/ssh/sshd_config.d/99-yellowdata.conf
  cat > /etc/ssh/sshd_config.d/00-yellowdata.conf <<'FIN_SSH'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AuthenticationMethods publickey
AllowUsers admin deploy
MaxAuthTries 3
LoginGraceTime 20
X11Forwarding no
FIN_SSH
  sshd -t
  ssh_ok "$(sshd -T)" || {
    echo "sshd -T no muestra passwordauthentication no y permitrootlogin no: otra configuración los pisa. Abortado." >&2
    exit 1
  }
  systemctl reload ssh

  # --- Firewall: 80 y 443 para todos; 22 solo para la IP de Daniel ---
  ufw default deny incoming
  ufw default allow outgoing
  # Borra TODAS las reglas anteriores del 22 (por si la IP cambió) de mayor a menor número.
  local n
  for n in $(ufw status numbered | reglas_22_desc); do
    ufw --force delete "$n" >/dev/null
  done
  ufw allow from "$IP_ADMIN" to any port 22 proto tcp comment 'SSH solo desde la IP de Daniel'
  ufw allow 80/tcp comment 'HTTP: redireccion y desafio ACME'
  ufw allow 443/tcp comment 'HTTPS'
  ufw --force enable
  solo_regla_22_vigente "$(ufw status numbered)" "$IP_ADMIN" || {
    echo "El 22 no quedó solo para $IP_ADMIN. Reglas actuales:" >&2
    ufw status numbered >&2
    exit 1
  }
  # Nota: Docker publica sus puertos con reglas propias de iptables que se saltan ufw. Por eso el compose
  # solo publica 80 y 443 (Caddy) y la app (3000) no publica nada.

  # --- fail2ban (SSH) ---
  cat > /etc/fail2ban/jail.d/yellowdata.local <<FIN_F2B
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
ignoreip = 127.0.0.1/8 ::1 ${IP_ADMIN}
FIN_F2B
  systemctl enable fail2ban
  systemctl restart fail2ban

  # --- Actualizaciones automáticas de seguridad; reinicio nocturno solo si el kernel lo exige
  # (08:00 UTC = 03:00 en Colombia; los contenedores vuelven solos por `restart: unless-stopped`) ---
  cat > /etc/apt/apt.conf.d/20auto-upgrades <<'FIN_APT1'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
FIN_APT1
  cat > /etc/apt/apt.conf.d/52yellowdata-unattended <<'FIN_APT2'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "08:00";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
FIN_APT2
  systemctl enable --now unattended-upgrades

  # --- 1 GB de swap (el Droplet mínimo tiene 1 GB de RAM) ---
  if ! swapon --show | grep -q /swapfile; then
    fallocate -l 1G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
    swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi

  docker --version
  docker compose version
  ufw status verbose
  echo "Listo. Directorio de despliegue: $DIR (usuario deploy). SSH solo con llave desde $IP_ADMIN."
  echo "Antes de cerrar esta sesión, abre OTRA y prueba:  ssh admin@IP   y   ssh deploy@IP"
}

# Cuando se hace `source` para probar las funciones, no se ejecuta nada.
if [ "${PREPARAR_SOLO_FUNCIONES:-}" = 1 ]; then
  return 0 2>/dev/null || exit 0
fi
principal "$@"
