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
