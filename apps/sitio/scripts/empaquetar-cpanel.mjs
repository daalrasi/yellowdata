#!/usr/bin/env node
/**
 * Arma la carpeta cpanel/ para subir a "Setup Node.js App" de cPanel (npm run cpanel).
 *
 * Next.js en modo standalone deja un server.js con sus dependencias mínimas; aquí se le copian
 * los archivos estáticos (.next/static) y public/, que el modo standalone no incluye. En cPanel:
 * Application root = la carpeta subida, Application startup file = server.js. No hace falta
 * npm install en el servidor: el hosting compartido suele quedarse sin memoria al compilar.
 */
import { cpSync, existsSync, rmSync } from "node:fs";

const STANDALONE = ".next/standalone";
const DESTINO = "cpanel";
if (!existsSync(`${STANDALONE}/server.js`)) {
  console.error("No hay build standalone: corra `npm run cpanel` (compila con NEXT_STANDALONE=1).");
  process.exit(1);
}
rmSync(DESTINO, { recursive: true, force: true });
cpSync(STANDALONE, DESTINO, { recursive: true });
cpSync(".next/static", `${DESTINO}/.next/static`, { recursive: true });
if (existsSync("public")) cpSync("public", `${DESTINO}/public`, { recursive: true });
// Nunca subir secretos locales al hosting: las variables se ponen en el panel de Node.js.
for (const f of [".env", ".env.local", ".env.production"]) rmSync(`${DESTINO}/${f}`, { force: true });
console.log(`Listo: ${DESTINO}/ (startup file: server.js)`);
