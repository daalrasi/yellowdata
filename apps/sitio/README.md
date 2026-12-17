This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Modo local y modo en vivo

El asistente de seguros (`/casos/asistente-seguros`) funciona de dos formas:

- **En vivo:** cuando `ASSISTANT_API_URL` apunta a la API de advanced-ai-lab y su `/health` responde (durante una demo agendada). Usa los agentes completos: LLM, memoria, recomendador, YOLO.
- **Local:** el resto del tiempo. El chat responde con búsqueda BM25 sobre `data/sectores/seguros/corpus.json` (texto público de segurosbolivar.com), sin LLM y sin costo. La memoria vive solo en el navegador.

El sitio decide solo: consulta `/health` con caché de 60 s (`lib/en-vivo.ts`). Si la API se cae a mitad de una conversación, sigue en modo local.

Para regenerar el corpus desde los fragmentos gold de la API:

```bash
node scripts/corpus-desde-gold.mjs <ruta>/data/gold/chunks.jsonl seguros
```

## Despliegue en Hostinger (Web App de Node.js)

El sitio se sube **ya compilado** (BASE-003): un `.zip` con `server.js` y sus dependencias mínimas. Hostinger no compila ni instala nada. Hostinger corre Linux x86-64: un paquete armado en macOS trae binarios de otra plataforma (`@img/sharp-darwin-arm64`) y falla, y la prueba del paquete lo rechaza.

### 1. Conseguir el paquete

**Opción A, la recomendada: el artefacto de la CI.** El workflow `Paquete del sitio (Hostinger)` (`.github/workflows/sitio-paquete.yml`) lo arma en `ubuntu-latest` con Node 22, corre la prueba del paquete y verifica además el zip ya descomprimido, e imprime en el log el `sha256` de `yellowdata-sitio.zip`. **El artefacto `yellowdata-sitio` (`yellowdata-sitio.zip` y su `.sha256`) solo se sube cuando la corrida es de `main`** (push a `main` o *Run workflow* con la rama `main`); en un PR o en otra rama el paquete se arma y se verifica, pero no se sube. **Nunca subas a Hostinger un zip que no venga de `main`.**

Descarga el artefacto, descomprime el contenedor que baja GitHub y compara el hash **con el que imprime el log de esa corrida** (paso «Comprimir y calcular el sha256»), no solo con el `.sha256` que viene dentro del artefacto: así un artefacto cambiado después no pasa:

```bash
shasum -a 256 yellowdata-sitio.zip   # debe ser igual al del log de la corrida
```

**Opción B: en local con Docker amd64** (desde `apps/sitio/`; en un Mac con Apple Silicon corre emulado, tarda unos minutos):

```bash
rm -rf cpanel salida && mkdir cpanel salida
docker run --rm --platform linux/amd64 \
  -v "$PWD":/src:ro -v "$PWD/cpanel":/paquete -v "$PWD/salida":/salida -w /app node:22-bookworm-slim \
  bash -c 'tar -C /src --exclude=./node_modules --exclude=./.next --exclude=./cpanel --exclude=./salida --exclude="./.env*" -cf - . | tar -xf - \
    && npm ci --no-audit --no-fund && npm run cpanel \
    && node scripts/verificar-paquete.mjs cpanel --lock-proyecto package-lock.json --manifiesto yellowdata-sitio.manifiesto.txt \
    && cp -a cpanel/. /paquete/ && cp yellowdata-sitio.manifiesto.txt /salida/'
(cd cpanel && zip -qry -X ../yellowdata-sitio.zip .)
shasum -a 256 yellowdata-sitio.zip
```

Eso deja `yellowdata-sitio.zip` en `apps/sitio/`, con `server.js` en la raíz del zip, y `salida/yellowdata-sitio.manifiesto.txt` (el sha256 de cada archivo; va **fuera** del zip). Ambos están ignorados por git. (`npm run cpanel` y su alias `npm run hostinger` también existen para armar el paquete en una máquina Linux x64; el nombre `cpanel/` de la carpeta viene del primer destino.)

El paquete lleva su propio `package.json` con `start` = `node server.js` y sin `build` ni `postinstall`, así que `node server.js` y `npm start` arrancan igual. **Hostinger ejecuta la instalación (`npm install`) en cada despliegue, antes de arrancar.** Por eso ese `package.json` declara en `dependencies`, con versión exacta, justo los paquetes de primer nivel que ya trae `node_modules`, y el paquete incluye un `package-lock.json` del mismo árbol (versión, URL e integridad salen del lock del proyecto; de cada paquete solo constan las dependencias instaladas). Así `npm install` no borra, agrega ni cambia nada. Si el `package.json` no declarara lo instalado, npm borraría `node_modules` como paquetes sobrantes y el sitio daría 503 con `Cannot find module 'next'`. El `package.json` del proyecto no se toca.

**`.npmrc` del paquete y `npm ci`.** El paquete lleva un `.npmrc` cuyo contenido es exactamente `ignore-scripts=true`: ningún paquete puede ejecutar código al instalarse (la prueba además exige que ninguno defina `preinstall`, `install` ni `postinstall`, ni traiga `binding.gyp`). Un `.npmrc` con otro contenido, o en otra carpeta, hace fallar la prueba. **Hostinger no debe usar `npm ci`:** borra `node_modules` y lo reinstala completo desde el registro, con los archivos que el standalone había podado. Usa `npm install` (el paquete ya está instalado y no cambia).

**Riesgo residual (hash del tarball).** El standalone de Next poda archivos de cada paquete, así que no se puede recalcular el hash del tarball de npm de lo que hay en `node_modules` y compararlo con `integrity`. Como control compensatorio, el armado genera `yellowdata-sitio.manifiesto.txt` con el sha256 de cada archivo, fuera del zip, y la prueba lo compara archivo por archivo (`--manifiesto`). El manifiesto detecta que el paquete cambió después del armado, no que el armado partiera de un paquete de npm alterado: eso lo cubren el lock del proyecto (`--lock-proyecto`), `npm audit` y Dependabot en la CI. En la CI el manifiesto se sube junto al zip.

### 2. La prueba del paquete

```bash
npm run paquete:verificar            # revisa cpanel/
node scripts/verificar-paquete.mjs <carpeta> [--cualquier-plataforma] [--sin-arranque] \
  [--lock-proyecto package-lock.json] [--manifiesto yellowdata-sitio.manifiesto.txt]
```

Además de lo siguiente, el `resolved` de cada paquete del lock debe ser el del registro público (`https://registry.npmjs.org/<nombre>/-/<base>-<versión>.tgz`), `integrity` debe ser `sha512`, el lock solo admite una lista cerrada de campos (nada de `link`, `inBundle`, `hasInstallScript`...), los rangos de dependencia no pueden ser `git`, `file:`, `http`, `npm:`, `link:` ni `workspace:` y la versión instalada debe satisfacerlos, el `name` de cada `package.json` debe coincidir con su carpeta, y `node_modules` no puede tener enlaces simbólicos, carpetas con punto (salvo `.bin`) ni el `.package-lock.json` oculto de npm. Con `--lock-proyecto`, `resolved` e `integrity` deben ser idénticos a los del lock del proyecto; si ese lock tiene entradas ambiguas (mismo nombre y versión, distinto `resolved`), falla.

Comprueba que exista `server.js`, que `start` sea `node server.js` y que no haya scripts de build ni `postinstall`; que `dependencies` y `package-lock.json` coincidan exactamente con `node_modules` (paquetes, versiones y anidados), y que `npm install --offline --ignore-scripts` sobre la copia no cambie nada y deje `next` en su sitio (`npm ci` no se prueba sin red: borra `node_modules` y lo reinstala desde el registro; con el lock coherente instala el mismo árbol); que en la raíz solo haya `server.js`, `package.json`, `package-lock.json`, `.next`, `node_modules` y `public` (sin `.git*`, pruebas ni comprimidos); que no haya enlaces simbólicos absolutos, rotos o que salgan del paquete; que no haya ningún `.env*`, llave privada ni texto con forma de llave; que los binarios nativos sean solo de Linux x64; y arranca una copia con un entorno casi vacío (solo `PORT`, `HOSTNAME` y `NODE_ENV`) por `node server.js` y por `npm start`: `/` y `/casos/asistente-seguros` dan 200, «Tuve un siniestro» responde en modo local con la línea de emergencias primero y `/api/chat` responde sin `OPENROUTER_API_KEY`; `/` trae las cabeceras de seguridad y no `x-powered-by`. Falla con un mensaje por cada problema. `--cualquier-plataforma` sirve solo para revisar un paquete armado en tu máquina; no lo subas.

### 3. Subirlo a Hostinger

1. hPanel → **Sitios web** → **Web Apps** → **Añadir sitio web** y sube `yellowdata-sitio.zip` (sin conectar GitHub ni GitLab, y sin el agente de codificación de Hostinger: BASE-003 R6).
2. **Node.js 22.x**. **Gestor de paquetes: `npm`** (Hostinger propone `bun` por defecto: cámbialo; el paquete lleva `package-lock.json` de npm). Hostinger ejecuta la instalación en cada despliegue. **Comando de compilación: ninguno** (el sitio ya va compilado). **Archivo de entrada: `server.js`**.
3. **Variables de entorno solo en el panel de la Web App**, nunca en el archivo subido. Ninguna es obligatoria: sin ellas el sitio queda en modo local. Opcionales: `ASSISTANT_API_URL` (API en vivo), `OPENROUTER_API_KEY` y `OPENROUTER_MODEL` (el bot «Paso a paso»).
   > **Advertencia: no pongas `OPENROUTER_API_KEY` en el panel todavía.** `/api/chat` aún no tiene límite de uso por IP ni comprobación de `Origin` (pendiente, ya existía): con la clave puesta, cualquiera podría gastar tu saldo de OpenRouter. Sin la clave responde en modo local, sin costo. Ponla solo cuando esos dos controles estén implementados.
4. Pruébalo primero en el **dominio temporal** que da Hostinger (`/`, `/casos/asistente-seguros` con «Modo local» y sin errores en consola). Solo después asigna `yellowdata.com.co`, con copia previa del sitio de Website Builder.

**Cabeceras de seguridad (BASE-003 T12, SEC-005 R2).** La app las envía ella misma en todas las respuestas (páginas, `/_next/static`, `/_next/image`, `/api/*` y 404; salvo los 308 de `/apps/agro*`, ver abajo), definidas en `lib/cabeceras-seguridad.ts` y aplicadas desde `next.config.ts`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: DENY`, `Strict-Transport-Security: max-age=15552000` (sin `includeSubDomains` ni `preload` por ahora) y una CSP mínima (`frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`). La app ya no publica `x-powered-by`. **La CSP completa, con nonce para scripts y estilos, llega con BASE-011** (el sitio actual usa scripts y estilos en línea y una política estricta lo rompería). La CDN de Hostinger agrega además `upgrade-insecure-requests` por su cuenta. **Los 308 de `/apps/agro*` salen sin estas cabeceras**, porque Next responde `redirects()` antes de `headers()`; la página de destino (`/sectores/agro/plataforma*`) sí las lleva. La prueba del paquete comprueba las cabeceras (valores exactos, CSP completa) y la ausencia de `x-powered-by` en `/`, en un 404 y en un estático de `/_next/static` del paquete arrancado.

El servidor escribe su caché de imágenes en `.next/cache`: esa carpeta debe poder crearse o escribirse (en Hostinger lo es). Con la carpeta del sitio en solo lectura, `/_next/image` da error (`ENOENT`).

## Modo `AGRO_ONLY` (Plataforma Agro en su Droplet, AGR-004)

La misma base de código tiene dos formas de correr:

| | Sitio completo | Plataforma Agro |
|---|---|---|
| Dónde | Hostinger (Web App), `next start` / `npm run cpanel` | Droplet permanente, imagen Docker (`Dockerfile`) |
| Variable | ninguna | `AGRO_ONLY=1` **al compilar y al ejecutar** |
| Rutas | todas | solo `/sectores/agro/**` y los estáticos de Next |

Con `AGRO_ONLY=1`:

- `/` redirige (308) a `/sectores/agro/plataforma`.
- `/api` y `/api/**` dan **404** (no existen en esa imagen y nunca redirigen).
- Cualquier otra ruta (`/casos/...`, `/privacidad`...) redirige (308) a la constante `SITIO_PRINCIPAL` (`https://yellowdata.com.co`) más la misma ruta, para que los enlaces del Navbar y el Footer sigan funcionando. El host sale siempre de la constante, nunca de la petición ni de un parámetro; las rutas ambiguas (`//x`, `\x`, `%2F%2Fx`, `..`) van a la portada del sitio principal. Los `<Link>` prefetchean con `fetch()`, así que esas peticiones (cabecera `Sec-Fetch-Mode` distinta de `navigate`) reciben 204 en vez de la redirección: nada sale a otro dominio.
- Cada respuesta HTML lleva una CSP con nonce por petición (`default-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`, sin `'unsafe-inline'` en `script-src`), más `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`. `style-src-attr 'unsafe-inline'` es necesario solo para atributos `style=""` que renderizan React y framer-motion; los bloques `<style>` usan nonce. HSTS lo pone Caddy.
- Para que el nonce funcione, todas las páginas se renderizan por petición (`app/layout.tsx` llama a `connection()` solo en este modo). Sin `AGRO_ONLY` el sitio sigue siendo estático y no cambia nada.

La lógica de rutas y de la CSP es una función pura en `lib/agro/solo-agro.ts` (con pruebas Vitest); `proxy.ts` es el proxy de Next 16 (antes `middleware.ts`) que la aplica, y `next.config.ts` agrega la redirección de `/` y las cabeceras de los estáticos.

```bash
npm run build && npm run start                         # sitio completo (como en Hostinger)
AGRO_ONLY=1 npm run build && AGRO_ONLY=1 npm run start # solo agro
npm run test:e2e:agro                                  # build + start con AGRO_ONLY=1 en el puerto 3461 y pruebas de rutas, CSP y demo
docker build --build-arg AGRO_ONLY=1 -t yellowdata-agro:local .   # la imagen del Droplet
```

El despliegue (Droplet, Caddy, Cloudflare, retorno a la versión anterior) está en `deploy/agro/README.md`. `npm run test:e2e` y `npm run test:e2e:agro` reconstruyen `.next`: córrelos uno después del otro, no en paralelo.

## Regenerar `package-lock.json` (ERR-002)

`npm install` puede escribir en el lock solo los binarios opcionales de la plataforma actual (rolldown, `@next/swc-*`, lightningcss, `@tailwindcss/oxide-*`...) y entonces `npm ci` falla en Linux (CI). Para regenerarlo con todas las plataformas:

```bash
rm -rf node_modules package-lock.json && npm install
node scripts/revisar-lockfile.mjs   # debe terminar con código 0
npm ci                              # confirma que la instalación limpia funciona
```

En el día a día instala con `npm ci` (respeta el lock); usa `npm install` solo para cambiar dependencias y vuelve a correr el script. La CI ejecuta el script antes de `npm ci`.
