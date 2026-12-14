# Despliegue de la Plataforma Agro (AGR-004)

Droplet **permanente** (distinto del temporal del motor) que sirve la demo de `apps/sitio` compilada con `AGRO_ONLY=1` en `https://agro.yellowdata.com.co`. El sitio sigue en cPanel y el motor sigue en su Droplet por demanda.

```
Visitante ──▶ Cloudflare (proxy, SSL/TLS Full strict, WAF) ──443──▶ caddy ──▶ agro:3000 (Next, solo agro)
```

| Archivo | Para qué |
|---|---|
| `docker-compose.yml` | `agro` (sin root, solo lectura, sin capacidades, límites) y `caddy` (80 y 443) |
| `Caddyfile` | HTTPS automático, HSTS, 403 a todo lo que no venga de Cloudflare |
| `actualizar-ips-cloudflare.sh` | Baja, valida y regenera los rangos oficiales de Cloudflare |
| `preparar-servidor.sh` | Endurece el Droplet (SEC-009): usuarios, SSH, ufw, fail2ban, actualizaciones, Docker |
| `desplegar.sh` | Despliega una etiqueta o un digest, espera la salud y vuelve atrás si falla; `--volver` |
| `humo.sh` | Prueba de humo (AC1, AC2, AC3) contra una URL |
| `pruebas/pruebas.sh` | Pruebas de las funciones de validación de los scripts (IP, rangos de Cloudflare, ufw, etiquetas, digests); corre en la CI |
| `pruebas/caddy-origen.sh` | Prueba con Docker de que Caddy rechaza lo que no viene de Cloudflare (mTLS y 403 por IP) |
| `agro.env.example` | Variables no secretas (`DOMINIO`, `IMAGEN_AGRO`) |

## Secretos y variables (ninguno va al repositorio)

| Dónde | Nombre | Qué es |
|---|---|---|
| GitHub Secrets **del environment `registry-agro`** | `GITLAB_REGISTRY_USER`, `GITLAB_REGISTRY_TOKEN` | Deploy token de GitLab con `read_registry` y `write_registry`; lo usa solo el job `publicar` de `agro-imagen.yml` (ver «Proteger la publicación») |
| GitHub Variables | `GITLAB_IMAGEN_AGRO` (opcional) | Imagen sin etiqueta; por defecto `registry.gitlab.com/daalrasi/yellowdata-plataforma/agro` |
| Máquina de Daniel | llave SSH de `admin` y llave SSH **dedicada** de `deploy` | Se generan con `ssh-keygen -t ed25519`; solo las públicas viajan al servidor |
| Al desplegar | `GITLAB_REGISTRY_USER` (no es secreto) y el token | Otro deploy token, solo `read_registry`. **El token nunca va en la línea de comandos**: `desplegar.sh` lo pide con `read -rs` (no se muestra ni queda en el historial) o usa la sesión de `docker login` que ya tenga el servidor |
| Droplet | `.env` (`DOMINIO`, `IMAGEN_AGRO`; `desplegar.sh` agrega `ETIQUETA` y `REFERENCIA`) | No son secretos, pero `desplegar.sh` lo deja en `chmod 600` |
| Droplet | `cloudflare-origin-pull-ca.pem` | CA **pública** de Cloudflare para Authenticated Origin Pulls; no es secreta (ver «Authenticated Origin Pulls») |

La imagen no recibe secretos ni `ASSISTANT_API_URL`. Las llaves de DigitalOcean y Cloudflare no se usan en ningún script: crear el Droplet y el DNS es manual (consola).

## 1. Crear el Droplet (T4, Daniel)

1. Ubuntu LTS (24.04), el tamaño más pequeño que alcance: **1 vCPU, 1 GB de RAM** (Basic, ~6 USD/mes). Confirma el costo al crearlo. La app limita su memoria a 512 MB y Caddy a 128 MB; el script agrega 1 GB de swap.
2. Región cercana (p. ej. NYC), sin backups ni monitoreo extra por ahora. Autenticación por **llave SSH** (la de `admin`), nunca por contraseña.
3. **Cloud Firewall de DigitalOcean** (Networking → Firewalls), asociado al Droplet:
   - Entrada `TCP 22` solo desde **tu IP** (`IP_DE_DANIEL/32`).
   - Entrada `TCP 80` y `TCP 443`: por defecto desde cualquier lugar (R5 y AC5 hablan de 80 y 443 abiertos; el mTLS y el 403 por IP protegen el origen). **Opción más estricta:** restringir también 80 y 443 en el Cloud Firewall a los rangos de Cloudflare (`https://www.cloudflare.com/ips-v4` e `ips-v6`). Con eso, quien escanee el Droplet desde otra IP ve **todo** filtrado. Contras: hay que mantener los rangos en el firewall de DigitalOcean cuando Cloudflare los cambie (es manual; DigitalOcean no importa la lista sola), y el escaneo de AC5 «solo 80 y 443» debe hacerse desde una IP de Cloudflare o contando los puertos «filtrados» como cerrados. El desafío HTTP-01 de Let's Encrypt pasa por Cloudflare, así que la emisión sigue funcionando.
   - Todo lo demás cerrado.
4. Decisión sobre el puerto 22: R5 dice «solo 80/443». Hacia internet **solo quedan expuestos 80 y 443**; el 22 solo responde a la IP de Daniel, filtrado por el Cloud Firewall (fuera del servidor) y por `ufw` (dentro). Si Daniel cambia de IP, actualiza las dos capas y vuelve a correr `preparar-servidor.sh` con la IP nueva (reemplaza la regla anterior).
5. Prepara el servidor (una vez; se puede repetir sin romper nada):

   ```bash
   ssh root@IP_DEL_DROPLET "bash -s -- '$(cat ~/.ssh/agro_admin.pub)' '$(cat ~/.ssh/agro_deploy.pub)' 'IP_DE_DANIEL/32'" \
     < deploy/agro/preparar-servidor.sh
   ```

   Reglas que el script comprueba y que abortan si no se cumplen:
   - Las llaves deben ser **una sola línea** `ssh-ed25519 ...` o `sk-ssh-ed25519@...` (genera con `ssh-keygen -t ed25519`).
   - La IP de administración es IPv4 `/32` o con prefijo ≥ 24, o IPv6 con prefijo ≥ 56; sin prefijo se toma `/32` o `/128`. `0.0.0.0/0`, `::/0` y rangos amplios se rechazan.
   - La llave de `deploy` queda en `authorized_keys` con `from="IP_DE_DANIEL",no-agent-forwarding,no-port-forwarding,no-X11-forwarding`: aunque se filtre, solo entra desde tu IP.
   - La configuración de SSH queda en `/etc/ssh/sshd_config.d/00-yellowdata.conf` (el `00-` hace que gane sobre otros archivos) y el script verifica con `sshd -T` que `passwordauthentication` y `permitrootlogin` valgan `no`.
   - Al final solo puede quedar **una** regla ufw del 22, la de tu IP.

   **Antes de cerrar esa sesión**, abre otra y prueba `ssh admin@IP` y `ssh deploy@IP`. Desde ahora `root` y las contraseñas no entran.
6. Copia los archivos de despliegue (desde tu máquina) y baja la CA de Authenticated Origin Pulls (ver más abajo, «Authenticated Origin Pulls»):

   ```bash
   scp deploy/agro/{docker-compose.yml,Caddyfile,actualizar-ips-cloudflare.sh,desplegar.sh,agro.env.example} deploy@IP_DEL_DROPLET:/opt/yellowdata-agro/
   ssh deploy@IP_DEL_DROPLET 'cd /opt/yellowdata-agro && cp agro.env.example .env && chmod 600 .env'
   ```

## 2. DNS en Cloudflare (T6, Daniel)

1. En la zona `yellowdata.com.co`: registro `A` con nombre `agro`, contenido = IP del Droplet, **Proxy activado (nube naranja)**.
2. SSL/TLS → Overview → modo **Full (strict)**.
3. Recomendado: SSL/TLS → Edge Certificates → *Always Use HTTPS* y HSTS lo manda Caddy (no lo actives también en Cloudflare con valores distintos). WAF con reglas administradas y límite de peticiones (SEC-009 R3).
4. No actives reglas de caché para HTML de `agro`: las páginas llevan un nonce distinto por petición y salen con `Cache-Control: private, no-store`. **Cloudflare tampoco debe cachear las redirecciones** (308 y 204) hacia el sitio principal: la app responde distinto según `Sec-Fetch-Mode` (prefetch de un `<Link>` → 204; navegación → 308) y lo marca con `Vary: Sec-Fetch-Mode` y `Cache-Control: no-store`. En Cloudflare (Caching → Cache Rules) deja «Respetar la cabecera del origen» o crea una regla `Bypass cache` para `agro.yellowdata.com.co`; no actives «Cache Everything».
5. Authenticated Origin Pulls (mTLS): ver la sección siguiente. **Actívalo solo cuando Caddy ya haya emitido su certificado** (primer despliegue hecho y `humo.sh` en verde).

## Authenticated Origin Pulls (mTLS): el origen solo acepta a Cloudflare

El 403 por IP (`remote_ip`) solo comprueba que la conexión venga de *algún* rango de Cloudflare, y esos rangos los comparten todos los clientes de Cloudflare. Para reforzarlo, Caddy exige en el puerto 443 un **certificado de cliente** firmado por la CA de origin-pull de Cloudflare (`client_auth` en modo `require_and_verify`, ver `Caddyfile`): sin él, ni siquiera se completa la conexión TLS. Las dos capas (mTLS y 403 por IP) se mantienen.

**Descargar y verificar la CA** (en el Droplet, como `deploy`, antes de `desplegar.sh` y de `actualizar-ips-cloudflare.sh`):

```bash
cd /opt/yellowdata-agro
curl --fail --silent --show-error --proto '=https' --tlsv1.2 \
  -o cloudflare-origin-pull-ca.pem https://developers.cloudflare.com/ssl/static/authenticated_origin_pull_ca.pem
openssl x509 -in cloudflare-origin-pull-ca.pem -noout -subject -enddate -fingerprint -sha256
```

Debe mostrar `CN=origin-pull.cloudflare.net` y la huella SHA-256 `9A:1A:C2:B4:BE:15:F9:F2:7E:EE:20:A7:34:CB:A4:E9:89:8F:61:00:1B:3B:D7:C8:4B:69:B5:6A:3E:25:A2:B9` (vence en noviembre de 2029; esa huella es la que se observó el 2026-12-09). **Contrástala con la página de Cloudflare «Authenticated Origin Pulls»** antes de seguir; si no coincide, borra el archivo y no despliegues. Con la CA expirada o cambiada, vuelve a descargarla, verifica la huella y corre `desplegar.sh <referencia actual>` (recrea Caddy al cambiar el archivo).

**Activarlo en Cloudflare (T6, Daniel):** SSL/TLS → Origin Server → **Authenticated Origin Pulls** → activar. Para la CA propia de tu zona (certificado de cliente por zona o por host, que sí identifica a *tu* cuenta y no a cualquier cliente de Cloudflare), usa la opción «Zone-level» con tu propio certificado: súbelo a Cloudflare y reemplaza `cloudflare-origin-pull-ca.pem` por la CA que lo firmó (misma ruta, mismo `client_auth`). La CA compartida de Cloudflare prueba «viene de Cloudflare»; la de zona prueba «viene de **mi** zona de Cloudflare».

**Orden y el desafío ACME HTTP-01:** el mTLS aplica solo al puerto 443. El desafío HTTP-01 de Let's Encrypt llega por el puerto 80 (a través de Cloudflare), que Caddy resuelve antes de cualquier ruta y sin mTLS, por eso la emisión y la renovación no se ven afectadas. El orden correcto es: (1) DNS con proxy y Full (strict), (2) primer despliegue (Caddy emite el certificado por el 80), (3) `humo.sh` en verde, (4) activar Authenticated Origin Pulls en Cloudflare. Si se activa antes del paso 2, Cloudflare no puede hablar con el origen por 443 (503/525) pero el 80 sigue sirviendo el desafío, así que se recupera solo. Aviso: con el mTLS activo, una prueba directa a la IP (`curl -k https://IP`) falla el handshake; es lo esperado. Prueba automática del comportamiento: `bash deploy/agro/pruebas/caddy-origen.sh`.

## Modo Full (strict): certificado de origen

**Elegido: Let's Encrypt por desafío HTTP-01, gestionado por Caddy.**

- Full (strict) exige que el origen presente un certificado válido y emitido por una CA de confianza (o uno de origen de Cloudflare). Caddy pide el certificado solo, lo renueva solo (R4: «renovación automática») y no hay llaves privadas que copiar al servidor a mano.
- Con el proxy de Cloudflare activo, el desafío **TLS-ALPN-01 no sirve**: Let's Encrypt hablaría con el borde de Cloudflare, no con el origen. **HTTP-01 sí funciona**: Cloudflare deja pasar `/.well-known/acme-challenge/`, y Caddy responde ese desafío antes de las rutas del sitio, por lo que no lo bloquea el 403 a lo que no sea Cloudflare.
- Requisito: el puerto 80 abierto (ya lo está) y el registro `agro` apuntando al Droplet antes del primer arranque de Caddy. Si el primer intento falla, Caddy reintenta solo; los certificados quedan en el volumen `caddy_datos`.

**Alternativa: certificado de origen de Cloudflare** (SSL/TLS → Origin Server → Create Certificate; hasta 15 años). Se monta en Caddy con `tls /certs/origen.pem /certs/origen.key` dentro del bloque del sitio y un volumen de solo lectura con los dos archivos. Sirve si Let's Encrypt no es una opción, pero obliga a guardar una llave privada en el servidor (permisos `600`) y a recordar renovarlo; además solo es confiable para Cloudflare (el navegador vería un certificado no confiable si alguien salta el proxy, que el 403 ya impide).

## 3. Primer despliegue

```bash
ssh deploy@IP_DEL_DROPLET
cd /opt/yellowdata-agro
nano .env                      # ajusta DOMINIO e IMAGEN_AGRO si cambian
                               # (antes: baja y verifica cloudflare-origin-pull-ca.pem, ver «Authenticated Origin Pulls»)
./actualizar-ips-cloudflare.sh # primera vez: crea cloudflare-trusted.caddy y cloudflare-remoto.caddy
GITLAB_REGISTRY_USER=nombre-del-deploy-token ./desplegar.sh <referencia>   # pide el token con read -rs
```

Solo `GITLAB_REGISTRY_USER` (el nombre del deploy token, que no es secreto) va en el comando: `desplegar.sh` pide el **token** por teclado, sin mostrarlo. Hace el login en un directorio temporal (`DOCKER_CONFIG`, modo 700) que borra al salir: no toca la sesión de Docker del servidor y no deja credenciales en `~/.docker`. Alternativa: iniciar sesión una sola vez, de forma interactiva (`docker login registry.gitlab.com`, deploy token `read_registry`) y ejecutar `./desplegar.sh <referencia>` sin la variable.

`<referencia>` puede ser la etiqueta (SHA corto de 7 caracteres que escribe el job `Imagen Agro`, o una etiqueta git `v*`), `etiqueta@sha256:<64 hex>` o solo `sha256:<64 hex>`. **Se recomienda desplegar por digest**: el job `publicar` imprime «Digest publicado» (y lo deja en el resumen del job), y así corre exactamente la imagen que escaneó Trivy aunque alguien moviera la etiqueta. Luego, **desde tu máquina** (no desde el Droplet):

```bash
deploy/agro/humo.sh https://agro.yellowdata.com.co
```

## 4. Actualizar

```bash
ssh -t deploy@IP_DEL_DROPLET 'cd /opt/yellowdata-agro && GITLAB_REGISTRY_USER=nombre-del-deploy-token ./desplegar.sh <referencia-nueva>'
```

(`-t` da una terminal para que el script pueda pedir el token; sin ella y sin sesión de `docker login` previa, el script se detiene con un mensaje.) `desplegar.sh` baja la imagen **antes** de tocar nada (si no existe o no se puede bajar, la versión actual sigue corriendo), guarda la referencia actual como anterior, levanta la nueva y espera hasta 120 s a que quede `healthy` y responda por la red interna. Si no lo logra, restaura sola la etiqueta anterior y sale con error. El corte es de segundos (AC7: menos de 5 minutos).

## 5. Volver a la versión anterior

```bash
ssh deploy@IP_DEL_DROPLET 'cd /opt/yellowdata-agro && ./desplegar.sh --volver'
```

Vuelve a la etiqueta guardada antes del último despliegue (la imagen sigue en disco, no se baja de nuevo) e intercambia: la que se retiró queda como «anterior». Para ver qué corre: `grep ETIQUETA .env`. Limpieza de imágenes viejas, cuando haga falta espacio: `docker image prune -a --filter until=720h`.

## 6. Renovar las IP de Cloudflare

Cloudflare publica rangos nuevos de vez en cuando. `actualizar-ips-cloudflare.sh` baja `https://www.cloudflare.com/ips-v4` e `ips-v6`, valida cada rango (formato estricto, IPv4 con prefijo ≥ 12, IPv6 con prefijo ≥ 29; `0.0.0.0/0`, `::/0` y direcciones mal formadas como `:::/1` se rechazan; y un mínimo de entradas), prueba la configuración nueva con `caddy validate` en un contenedor temporal y solo entonces reescribe los dos archivos; si algo falla, no toca los actuales. Usa un directorio temporal propio (`mktemp -d`) que borra al salir. Si hubo cambios, recarga Caddy sin cortar conexiones.

```bash
cd /opt/yellowdata-agro && ./actualizar-ips-cloudflare.sh
```

Para hacerlo cada semana, con el usuario `deploy` (`crontab -e`): `17 6 * * 1 cd /opt/yellowdata-agro && ./actualizar-ips-cloudflare.sh >> /var/log/agro-ips.log 2>&1` (crea antes el archivo de log o usa una ruta de `deploy`, p. ej. `~/agro-ips.log`). Si los rangos quedaran viejos, el efecto es un 403 a una IP nueva de Cloudflare, no una apertura: falla cerrado.

## Proteger la publicación de la imagen (Daniel, en GitHub)

`agro-imagen.yml` publica en el Registry de GitLab solo en push a `main` o etiquetas `v*`. Para que nadie con acceso de escritura pueda publicar una imagen sin revisión:

1. **Environment `registry-agro`** (Settings → Environments → New environment): ahí van los secretos `GITLAB_REGISTRY_USER` y `GITLAB_REGISTRY_TOKEN` (no como secretos del repositorio). Agrega **revisores obligatorios** (Daniel) y limita el environment a las ramas/etiquetas permitidas (`main`, `v*`). El job `publicar` lo usa; el job de build y escaneo no necesita secretos y es el único que corre en los PR.
2. **Ruleset de etiquetas** (Settings → Rules → Rulesets → New tag ruleset): objetivo `v*`, restringir creación, actualización y borrado a Daniel (y activar «bloquear forzados»). Así una etiqueta `v*` no se puede mover ni crear sin permiso.
3. Deploy token de GitLab con la mínima vigencia práctica y solo `read_registry`/`write_registry`; rótalo si se sospecha de fuga (SEC-003 R3).

## 7. Retirar el Droplet o el subdominio (SEC-009 R4)

**Primero se borra el registro DNS `agro` en Cloudflare** y solo después se destruye el Droplet. Así el subdominio nunca apunta a una IP liberada que otra persona podría recibir (toma de subdominios). Después, elimina también el Cloud Firewall y revisa que no queden registros que apunten a recursos inexistentes.

## Qué verificar después del primer despliegue

- AC1 a AC3: `deploy/agro/humo.sh https://agro.yellowdata.com.co`.
- AC4: la prueba e2e (`npm run test:e2e:agro`) corre antes, en la CI y en local.
- AC5: desde una IP que no sea la tuya, `nmap -Pn -p 1-1024 IP_DEL_DROPLET` solo debe mostrar 80 y 443; `ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no deploy@IP` debe rechazarse; en el Droplet, `docker inspect $(docker compose ps -q agro) --format '{{.Config.User}} {{.HostConfig.ReadonlyRootfs}}'` debe dar `10001:10001 true`.
- Una petición directa a la IP del Droplet (`curl -k https://IP -H 'Host: agro.yellowdata.com.co'`) debe dar 403.
- AC6: el job `Imagen Agro` (Trivy) y `gitleaks` en verde.

## Pendientes conocidos

- La imagen de Caddy (`caddy:2.10-alpine`) va fijada por digest en `docker-compose.yml` y en los scripts que la usan (ERR-011); Dependabot (`docker-compose`) actualiza el compose, y los scripts se cambian a mano con el mismo digest (una prueba los compara). Firmar las imágenes con cosign y publicar su SBOM (SEC-003 R9) queda para cuando se abra a usuarios reales.
- El despliegue es manual (decisión de T1). Un workflow con `workflow_dispatch` por SSH es la siguiente mejora.
