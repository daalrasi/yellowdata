#!/usr/bin/env node
/**
 * Lista los archivos versionados que existen sin permiso de escritura del dueño (ERR-003).
 *
 *   node scripts/revisar-permisos.mjs            # revisa el repo actual
 *   node scripts/revisar-permisos.mjs <carpeta>  # revisa el repo completo que contiene <carpeta>
 *
 * Salida: 0 = todo escribible · 1 = hay archivos de solo lectura (se listan) · 2 = no es un repo git.
 * Solo informa: no cambia permisos. Git no versiona el bit de escritura, por eso el chequeo es local
 * o de pre-commit, no de CI.
 */
import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";
import path from "node:path";

const inicio = path.resolve(process.argv[2] ?? process.cwd());

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

let raiz;
let salida;
try {
  raiz = git(["rev-parse", "--show-toplevel"], inicio).trim();
  salida = git(["ls-files", "-z"], raiz);
} catch {
  console.error("No es un repo git (o git no está disponible): no se puede revisar.");
  process.exit(2);
}

const soloLectura = [];
for (const archivo of salida.split("\0").filter(Boolean)) {
  let st;
  try {
    st = lstatSync(path.join(raiz, archivo));
  } catch {
    continue; // versionado pero borrado en disco (sin commit): no aplica
  }
  if (st.isSymbolicLink() || !st.isFile()) continue; // symlinks (su modo no cuenta), submódulos o directorios
  if ((st.mode & 0o200) === 0) soloLectura.push(archivo);
}

if (soloLectura.length === 0) {
  console.log("Permisos OK: todos los archivos versionados son escribibles.");
  process.exit(0);
}

console.error(`${soloLectura.length} archivo(s) versionado(s) sin permiso de escritura del dueño:`);
for (const f of soloLectura) console.error(`  ${JSON.stringify(f)}`);
console.error("Para arreglarlo (tú decides): chmod u+w <archivo>. Reporta el origen (ERR-003).");
process.exit(1);
