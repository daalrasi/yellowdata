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

## Despliegue en cPanel

```bash
npm run cpanel   # compila en modo standalone y arma la carpeta cpanel/
```

1. Sube el contenido de `cpanel/` a una carpeta fuera de `public_html` (por ejemplo `yellowdata-app`).
2. En cPanel → **Setup Node.js App** → Create Application: Application root = esa carpeta, Application URL = el dominio, Application startup file = `server.js`.
3. Variables de entorno en esa misma pantalla, nunca en archivos subidos. Ninguna es obligatoria; sin ellas el sitio queda en modo local.
4. **Start App**. No ejecutes `npm install` ni `npm run build` en el servidor.

## Modo `AGRO_ONLY` (Plataforma Agro en su Droplet, AGR-004)

La misma base de código tiene dos formas de correr:

| | Sitio completo | Plataforma Agro |
|---|---|---|
| Dónde | cPanel, `next start` / `npm run cpanel` | Droplet permanente, imagen Docker (`Dockerfile`) |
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
npm run build && npm run start                         # sitio completo (como en cPanel)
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
