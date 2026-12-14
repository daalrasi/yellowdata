// Pruebas de scripts/revisar-permisos.mjs: usan repos temporales, nunca el repo real.
// Correr: node --test scripts/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync, unlinkSync, symlinkSync, mkdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "revisar-permisos.mjs");
const dirs = [];

// Entorno sin variables GIT_* (por ejemplo, dentro de un hook de git) para no tocar el repo real.
function entornoLimpio(extra = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  return { ...env, ...extra };
}

function crearDir() {
  const d = mkdtempSync(path.join(tmpdir(), "revisar-permisos-"));
  dirs.push(d);
  return d;
}

function git(cwd, ...args) {
  execFileSync("git", args, { cwd, stdio: "ignore", env: entornoLimpio() });
}

function repo() {
  const d = crearDir();
  git(d, "init", "-q");
  return d;
}

function correr(cwd) {
  const r = spawnSync("node", [SCRIPT, cwd], { encoding: "utf8", env: entornoLimpio() });
  return { codigo: r.status, salida: r.stdout + r.stderr };
}

after(() => {
  for (const d of dirs) {
    try {
      // un 444 dentro de un directorio escribible se borra bien, pero por si acaso:
      rmSync(d, { recursive: true, force: true });
    } catch {
      /* limpieza best-effort */
    }
  }
});

test("sale con 0 si todos los archivos son escribibles", () => {
  const d = repo();
  writeFileSync(path.join(d, "a.txt"), "a");
  git(d, "add", "a.txt");
  assert.equal(correr(d).codigo, 0);
});

test("sale con 1 y lista el archivo en solo lectura", () => {
  const d = repo();
  writeFileSync(path.join(d, "ok.txt"), "ok");
  writeFileSync(path.join(d, "ro.txt"), "ro");
  chmodSync(path.join(d, "ro.txt"), 0o444);
  git(d, "add", ".");
  const r = correr(d);
  assert.equal(r.codigo, 1);
  assert.match(r.salida, /ro\.txt/);
  assert.doesNotMatch(r.salida, /ok\.txt/);
});

test("ignora archivos versionados que ya no existen en disco", () => {
  const d = repo();
  writeFileSync(path.join(d, "borrado.txt"), "x");
  git(d, "add", "borrado.txt");
  unlinkSync(path.join(d, "borrado.txt"));
  assert.equal(correr(d).codigo, 0);
});

test("sale con 2 fuera de un repo git", () => {
  const d = crearDir();
  const r = spawnSync("node", [SCRIPT, d], {
    encoding: "utf8",
    env: entornoLimpio({ GIT_CEILING_DIRECTORIES: path.dirname(d) }),
  });
  assert.equal(r.status, 2);
});

test("ignora symlinks versionados aunque apunten a un archivo 0444 y no cambia el destino", () => {
  const d = repo();
  const fuera = crearDir();
  const destino = path.join(fuera, "destino.txt");
  writeFileSync(destino, "x");
  chmodSync(destino, 0o444);
  symlinkSync(destino, path.join(d, "enlace"));
  git(d, "add", "enlace");
  assert.equal(correr(d).codigo, 0);
  assert.equal(statSync(destino).mode & 0o777, 0o444);
});

test("escapa nombres con espacio y salto de línea", () => {
  const d = repo();
  const nombre = "raro nombre\nconsalto.txt";
  writeFileSync(path.join(d, nombre), "ro");
  chmodSync(path.join(d, nombre), 0o444);
  git(d, "add", "-A");
  const r = correr(d);
  assert.equal(r.codigo, 1);
  assert.ok(r.salida.includes(JSON.stringify(nombre)));
  assert.ok(!r.salida.includes("raro nombre\nconsalto"));
});

test("con una subcarpeta como argumento revisa el repo completo", () => {
  const d = repo();
  mkdirSync(path.join(d, "sub"));
  writeFileSync(path.join(d, "raiz-ro.txt"), "ro");
  chmodSync(path.join(d, "raiz-ro.txt"), 0o444);
  git(d, "add", "-A");
  const r = correr(path.join(d, "sub"));
  assert.equal(r.codigo, 1);
  assert.match(r.salida, /raiz-ro\.txt/);
});
