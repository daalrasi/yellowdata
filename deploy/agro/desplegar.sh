#!/usr/bin/env bash
# Despliegue de la Plataforma Agro en el Droplet · AGR-004 (R8), AC7.
# Se ejecuta como `deploy`, en /opt/yellowdata-agro (con docker-compose.yml, Caddyfile y .env):
#   ./desplegar.sh <referencia>   baja esa imagen, la levanta, espera la salud y, si falla, vuelve a la anterior
#   ./desplegar.sh --volver       vuelve a la referencia anterior (la de antes del último despliegue)
#
# <referencia> es una de:
#   etiqueta                 a1b2c3d, v1.2.0
#   etiqueta@sha256:<64 hex> a1b2c3d@sha256:...   (la etiqueta es informativa; manda el digest)
#   sha256:<64 hex>          solo el digest (el job «Imagen Agro» imprime el digest publicado)
# Desplegar por digest garantiza que corre EXACTAMENTE la imagen que escaneó la CI.
#
# Registro de GitLab (el token NUNCA va en la línea de comandos):
#   - Con GITLAB_REGISTRY_USER definido y una terminal, el script pide el token con `read -rs` (no se
#     imprime). Inicia sesión en un directorio temporal (DOCKER_CONFIG, modo 700), baja la imagen y
#     borra ese directorio al salir: no toca tu sesión de Docker ni deja credenciales en ~/.docker.
#   - Sin GITLAB_REGISTRY_USER usa la sesión de `docker login` que ya tenga el servidor (una sola vez,
#     interactivo, con un deploy token `read_registry`).
#
# Las funciones de validación se prueban aisladas (deploy/agro/pruebas/): con DESPLEGAR_SOLO_FUNCIONES=1
# el script solo las define.
set -euo pipefail

FORMATO_ETIQUETA='^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$'  # las reglas de etiquetas de Docker
FORMATO_DIGEST='^sha256:[0-9a-f]{64}$'

# 0 si la referencia es una etiqueta, etiqueta@sha256:... o sha256:...
validar_referencia() {
  local r="$1"
  if [[ "$r" == *@* ]]; then
    [[ "${r%%@*}" =~ $FORMATO_ETIQUETA && "${r#*@}" =~ $FORMATO_DIGEST ]]
  else
    [[ "$r" =~ $FORMATO_ETIQUETA || "$r" =~ $FORMATO_DIGEST ]]
  fi
}

# Convierte la referencia en el sufijo de la imagen de Docker: ":etiqueta", ":etiqueta@sha256:..." o "@sha256:...".
sufijo_imagen() {
  local r="$1"
  if [[ "$r" =~ $FORMATO_DIGEST ]]; then printf '@%s\n' "$r"; else printf ':%s\n' "$r"; fi
}

if [ "${DESPLEGAR_SOLO_FUNCIONES:-}" = 1 ]; then
  return 0 2>/dev/null || exit 0
fi

cd "$(dirname "$0")"
ESPERA="${ESPERA:-120}"           # segundos máximos hasta que la app quede healthy
REGISTRO="${REGISTRO:-registry.gitlab.com}"
COMPOSE=(docker compose)

fallo() { echo "ERROR: $*" >&2; exit 1; }

# Un solo despliegue a la vez.
exec 9> .desplegar.lock
flock -n 9 || fallo "ya hay otro despliegue en curso"

[ -f .env ] || fallo "falta .env (copia agro.env.example y ajusta DOMINIO e IMAGEN_AGRO)"
[ -f cloudflare-trusted.caddy ] && [ -f cloudflare-remoto.caddy ] \
  || fallo "faltan los rangos de Cloudflare: corre ./actualizar-ips-cloudflare.sh"
[ -f cloudflare-origin-pull-ca.pem ] \
  || fallo "falta cloudflare-origin-pull-ca.pem (CA de Authenticated Origin Pulls: ver README)"
chmod 600 .env

leer_env() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- || true; }
fijar_referencia() {  # escribe ETIQUETA (lo que se ve) y REFERENCIA (sufijo de la imagen) en .env
  local tmp; tmp=$(mktemp)
  grep -vE '^(ETIQUETA|REFERENCIA)=' .env > "$tmp" || true
  printf 'ETIQUETA=%s\nREFERENCIA=%s\n' "$1" "$(sufijo_imagen "$1")" >> "$tmp"
  cat "$tmp" > .env
  rm -f "$tmp"
}

esperar_salud() {  # 0 si la app queda healthy y responde por la red interna
  local contenedor estado t=0
  while [ "$t" -lt "$ESPERA" ]; do
    contenedor=$("${COMPOSE[@]}" ps -q agro 2>/dev/null || true)
    estado=$([ -n "$contenedor" ] && docker inspect -f '{{.State.Health.Status}}' "$contenedor" 2>/dev/null || echo desconocido)
    echo "agro: $estado (${t}s)"
    if [ "$estado" = healthy ]; then
      # Comprobación de salud por la red interna, desde Caddy: la misma ruta que usará Cloudflare.
      "${COMPOSE[@]}" exec -T caddy wget -q -O /dev/null "http://agro:3000/sectores/agro/plataforma" && return 0
    fi
    sleep 5; t=$((t + 5))
  done
  return 1
}

aplicar() {  # levanta con la referencia ya escrita en .env; recrea Caddy si cambió su configuración
  # `up` sale con error si la app queda unhealthy (Caddy espera su salud): no se aborta aquí, porque
  # quien llama debe pasar por esperar_salud y, si falla, volver a la versión anterior.
  "${COMPOSE[@]}" up -d --remove-orphans || echo "aviso: docker compose up terminó con error" >&2
  local huella; huella=$(cat Caddyfile cloudflare-trusted.caddy cloudflare-remoto.caddy cloudflare-origin-pull-ca.pem | sha256sum | cut -d' ' -f1)
  if [ "$(cat .caddy.sha256 2>/dev/null || true)" != "$huella" ]; then
    echo "Configuración de Caddy nueva: recreando caddy"
    "${COMPOSE[@]}" up -d --no-deps --force-recreate caddy || echo "aviso: no se pudo recrear caddy" >&2
    echo "$huella" > .caddy.sha256
  fi
}

if [ "${1:-}" = "--volver" ]; then
  [ $# -eq 1 ] || fallo "uso: ./desplegar.sh --volver"
  actual=$(leer_env ETIQUETA)
  anterior=$(cat .etiqueta-anterior 2>/dev/null || true)
  [ -n "$anterior" ] || fallo "no hay una referencia anterior guardada"
  validar_referencia "$anterior" || fallo "la referencia anterior guardada no es válida"
  echo "Volviendo de '$actual' a '$anterior'"
  fijar_referencia "$anterior"
  [ -z "$actual" ] || echo "$actual" > .etiqueta-anterior
  aplicar
  esperar_salud || fallo "'$anterior' no quedó healthy en ${ESPERA}s; revisa: docker compose logs agro"
  echo "Listo: ahora corre '$anterior' ('$actual' queda como anterior)."
  exit 0
fi

[ $# -eq 1 ] || fallo "uso: ./desplegar.sh <etiqueta | etiqueta@sha256:... | sha256:...> | --volver"
nueva="$1"
validar_referencia "$nueva" || fallo "referencia inválida: '$nueva' (etiqueta de Docker, etiqueta@sha256:<64 hex> o sha256:<64 hex>)"
previa=$(leer_env ETIQUETA)
[ -z "$previa" ] || validar_referencia "$previa" || fallo "la ETIQUETA actual de .env no es válida"

# 1. Bajar la imagen ANTES de tocar nada: si falla, la versión actual sigue corriendo.
entorno_pull=()
if [ -n "${GITLAB_REGISTRY_USER:-}" ]; then
  token="${GITLAB_REGISTRY_TOKEN:-}"
  if [ -z "$token" ]; then
    [ -t 0 ] || fallo "GITLAB_REGISTRY_USER está definido pero no hay terminal para pedir el token"
    read -rsp "Token del registro para $GITLAB_REGISTRY_USER (no se muestra): " token
    echo
  fi
  [ -n "$token" ] || fallo "token vacío"
  # Sesión de Docker aislada: no toca la del servidor y se borra al salir.
  config_temporal=$(mktemp -d)
  chmod 700 "$config_temporal"
  trap 'rm -rf "$config_temporal"' EXIT
  # El plugin de compose instalado por apt vive en un directorio del sistema y se encuentra igual; si
  # estuviera en el del usuario (instalación manual), se enlaza para que la config temporal lo vea.
  [ -d "$HOME/.docker/cli-plugins" ] && ln -s "$HOME/.docker/cli-plugins" "$config_temporal/cli-plugins"
  printf '%s' "$token" | DOCKER_CONFIG="$config_temporal" docker login -u "$GITLAB_REGISTRY_USER" --password-stdin "$REGISTRO" >/dev/null
  unset token
  entorno_pull=(env "DOCKER_CONFIG=$config_temporal")
fi
env "REFERENCIA=$(sufijo_imagen "$nueva")" ETIQUETA="$nueva" ${entorno_pull[@]+"${entorno_pull[@]}"} "${COMPOSE[@]}" pull agro

# 2. Guardar la anterior y levantar la nueva.
anterior_previo=$(cat .etiqueta-anterior 2>/dev/null || true)
[ -z "$previa" ] || [ "$previa" = "$nueva" ] || echo "$previa" > .etiqueta-anterior
fijar_referencia "$nueva"
aplicar

# 3. Salud; si falla, volver a la anterior.
if esperar_salud; then
  docker image prune -f >/dev/null  # solo imágenes sin etiqueta: la anterior se conserva para --volver
  echo "Desplegado: '$nueva' en https://$(leer_env DOMINIO)"
  exit 0
fi

echo "'$nueva' no quedó healthy en ${ESPERA}s. Últimos registros:" >&2
"${COMPOSE[@]}" logs --tail 40 agro >&2 || true
if [ -n "$previa" ] && [ "$previa" != "$nueva" ]; then
  echo "Volviendo a '$previa'..." >&2
  fijar_referencia "$previa"
  # Tras volver, «anterior» queda como estaba antes de este intento fallido.
  if [ -n "$anterior_previo" ]; then echo "$anterior_previo" > .etiqueta-anterior; else rm -f .etiqueta-anterior; fi
  aplicar
  if esperar_salud; then
    echo "Se restauró '$previa'. El despliegue de '$nueva' FALLÓ." >&2
  else
    echo "ATENCIÓN: tampoco '$previa' quedó healthy; intervención manual necesaria." >&2
  fi
else
  echo "No hay versión anterior a la que volver." >&2
fi
exit 1
