#!/usr/bin/env node
/**
 * Arma la carpeta cpanel/ con el sitio ya compilado (npm run cpanel, alias npm run hostinger).
 * El nombre «cpanel» viene del primer destino (BASE-003); el paquete sirve igual para la Web App de
 * Node.js de Hostinger, que es el destino actual, y para «Setup Node.js App» de cPanel.
 *
 * Next.js en modo standalone deja un server.js con sus dependencias mínimas; aquí se le copian
 * los archivos estáticos (.next/static) y public/, que el modo standalone no incluye. El paquete
 * se ejecuta con `node server.js` (o `npm start`, que aquí es lo mismo): no hace falta npm install ni
 * compilar en el servidor. Hay que armarlo en Linux x86-64 (Docker amd64 o la CI): los binarios
 * nativos (sharp, etc.) son de la máquina que compila. Luego, `npm run paquete:verificar`.
 *
 * El package.json del paquete se reescribe: el del proyecto trae `start: next start`, `build` y
 * dependencias que el hosting podría intentar instalar o compilar. El del proyecto no se toca.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const STANDALONE = ".next/standalone";
const DESTINO = "cpanel";
if (!existsSync(`${STANDALONE}/server.js`)) {
  console.error("No hay build standalone: corra `npm run cpanel` (compila con NEXT_STANDALONE=1).");
  process.exit(1);
}

/**
 * Enlaces simbólicos: un enlace que sale de la carpeta que se copia (absoluto o con `..`) metería en el
 * paquete archivos de esta máquina, o quedaría roto en el servidor. Si hay uno, el armado falla. Los que
 * quedan dentro se copian como archivos reales (`dereference: true`): el paquete no lleva ningún enlace,
 * así que el zip no depende de que el servidor los respete.
 */
function exigirSinEnlacesQueSalgan(carpeta) {
  const raiz = realpathSync(carpeta);
  const malos = [];
  const visitar = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ruta = path.join(dir, e.name);
      if (e.isSymbolicLink()) {
        let real = null;
        try {
          real = realpathSync(ruta);
        } catch {
          /* roto */
        }
        if (real === null || (real !== raiz && !real.startsWith(raiz + path.sep))) malos.push(`${ruta} -> ${readlinkSync(ruta)}`);
      } else if (e.isDirectory()) visitar(ruta);
    }
  };
  visitar(carpeta);
  if (malos.length > 0) {
    console.error(`Hay enlaces simbólicos que salen de ${carpeta} o están rotos; el paquete no se arma:\n  ${malos.join("\n  ")}`);
    process.exit(1);
  }
}
for (const carpeta of [STANDALONE, ".next/static", ...(existsSync("public") ? ["public"] : [])]) exigirSinEnlacesQueSalgan(carpeta);

rmSync(DESTINO, { recursive: true, force: true });
cpSync(STANDALONE, DESTINO, { recursive: true, dereference: true });
cpSync(".next/static", `${DESTINO}/.next/static`, { recursive: true, dereference: true });
if (existsSync("public")) cpSync("public", `${DESTINO}/public`, { recursive: true, dereference: true });
// Nunca subir secretos locales al hosting: las variables se ponen en el panel de la Web App.
for (const f of [".env", ".env.local", ".env.production"]) rmSync(`${DESTINO}/${f}`, { force: true });

// package.json mínimo: start = node server.js, sin build, sin postinstall y sin dependencias que instalar
// (todo lo necesario ya va en node_modules del paquete).
const proyecto = JSON.parse(readFileSync("package.json", "utf8"));
const paquete = {
  name: proyecto.name,
  version: proyecto.version,
  private: true,
  scripts: { start: "node server.js" },
  engines: { node: ">=22" },
};
writeFileSync(`${DESTINO}/package.json`, `${JSON.stringify(paquete, null, 2)}\n`);

// Next escribe su caché en .next/cache al servir imágenes: esa carpeta debe poder crearse (necesita escritura).
mkdirSync(`${DESTINO}/.next/cache`, { recursive: true });
console.log(`Listo: ${DESTINO}/ (archivo de entrada: server.js; start: node server.js)`);
