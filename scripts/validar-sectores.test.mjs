import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validarSectores } from "./validar-sectores.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "validar-sectores.mjs");
const RAIZ_REPO = path.join(path.dirname(SCRIPT), "..");

/** Crea una raíz temporal con los archivos que los sectores de prueba referencian. */
function raizTemporal() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "validar-sectores-"));
  const escribir = (rel, texto = "") => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), texto);
  };
  escribir("pkg/corpus.json", "[]");
  escribir("pkg/bloqueo.lock", "");
  escribir("pkg/codigo/a.ts", "");
  escribir(".github/workflows/ci.yml", "jobs:\n  uno:\n    runs-on: x\n  dos:\n    runs-on: x\n");
  return { raiz, escribir };
}

const baseConCorpus = (id = "uno") => ({
  id,
  nombre: "Uno",
  estado: "demo",
  fuentes: ["https://ejemplo.test"],
  corpus: "pkg/corpus.json",
  intenciones: ["a", "b"],
  fijados: { a: ["x#1"] },
  stack: {
    lenguaje: "Python",
    gestor: "uv",
    lockfile: "pkg/bloqueo.lock",
    ci: { workflow: "ci.yml", job: "uno" },
    imagen: "uno",
    despliegue: "Droplet",
    rutas_codigo: [`sectores/${id}`],
  },
  rag: { coleccion: id, consulta_a: [], embeddings: false },
});

function sector(raiz, id, datos) {
  const dir = path.join(raiz, "sectores", id);
  fs.mkdirSync(dir, { recursive: true });
  if (datos !== undefined) fs.writeFileSync(path.join(dir, "sector.json"), typeof datos === "string" ? datos : JSON.stringify(datos));
}

function errores(raiz) {
  return validarSectores(raiz).errores;
}

test("un sector válido con corpus no produce errores", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "uno", baseConCorpus());
  assert.deepEqual(errores(raiz), []);
});

test("un sector sin corpus (como agro) puede omitir corpus, intenciones y fijados", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  delete d.corpus;
  delete d.intenciones;
  delete d.fijados;
  d.rag.coleccion = null;
  sector(raiz, "uno", d);
  assert.deepEqual(errores(raiz), []);
});

test("sin corpus, declarar intenciones o fijados con contenido falla", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  delete d.corpus;
  d.rag.coleccion = null;
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /"intenciones": solo aplica a sectores con corpus/);
  assert.match(e, /"fijados": solo aplica a sectores con corpus/);
});

test("con corpus, intenciones y fijados son obligatorios", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  delete d.intenciones;
  delete d.fijados;
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /"intenciones": obligatorio cuando el sector tiene corpus/);
  assert.match(e, /"fijados": obligatorio cuando el sector tiene corpus/);
});

test("una carpeta sin sector.json falla y nombra el sector", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "huerfano");
  assert.match(errores(raiz).join("\n"), /sectores\/huerfano\/: falta sector\.json/);
});

test("JSON roto falla con el nombre del sector", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "uno", "{ no es json");
  assert.match(errores(raiz).join("\n"), /sectores\/uno\/sector\.json: JSON no válido/);
});

test("falta de campos obligatorios: dice cuál", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  delete d.nombre;
  delete d.estado;
  delete d.stack.lockfile;
  delete d.rag;
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /sectores\/uno\/sector\.json · campo "nombre": falta el campo obligatorio/);
  assert.match(e, /campo "estado": falta el campo obligatorio/);
  assert.match(e, /campo "stack\.lockfile": falta la clave/);
  assert.match(e, /campo "rag": falta el campo obligatorio/);
});

test("el id debe coincidir con la carpeta", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "uno", baseConCorpus("otro"));
  assert.match(errores(raiz).join("\n"), /campo "id": es "otro" pero la carpeta es "uno"/);
});

test("campos desconocidos en la raíz, en stack y en rag fallan", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.extra = 1;
  d.stack.otro = 2;
  d.rag.raro = 3;
  d.stack.ci.extra = 4;
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /campo "extra": campo desconocido/);
  assert.match(e, /campo "stack\.otro": campo desconocido/);
  assert.match(e, /campo "rag\.raro": campo desconocido/);
  assert.match(e, /campo "stack\.ci\.extra": campo desconocido/);
});

test("valores no válidos: estado, fuente http, intención fijada desconocida, tipos", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.estado = "beta";
  d.fuentes = ["http://inseguro.test"];
  d.fijados = { zzz: ["x#1"] };
  d.rag.embeddings = "si";
  d.stack.rutas_codigo = "pkg";
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /campo "estado": valor no válido "beta"/);
  assert.match(e, /campo "fuentes\[0\]": debe ser una URL https/);
  assert.match(e, /campo "fijados\.zzz": la intención no está declarada/);
  assert.match(e, /campo "rag\.embeddings": debe ser true o false/);
  assert.match(e, /campo "stack\.rutas_codigo": debe ser una lista/);
});

test("seguridad: rutas con .. o absolutas se rechazan y no se siguen", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.stack.lockfile = "../../etc/passwd";
  d.corpus = "/etc/passwd";
  d.stack.rutas_codigo = ["sectores/uno", "pkg/../../fuera", ".", "./pkg", "pkg/"];
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /campo "stack\.lockfile": debe ser una ruta relativa/);
  assert.match(e, /campo "corpus": debe ser una ruta relativa/);
  for (const i of [1, 2, 3, 4]) assert.match(e, new RegExp(`campo "stack\\.rutas_codigo\\[${i}\\]": debe ser una ruta relativa`));
});

test("rutas_codigo demasiado amplias se rechazan", () => {
  const { raiz } = raizTemporal();
  for (const ancha of ["apps", "apps/sitio", "apps/sitio/lib", "sectores", "scripts", ".github"]) {
    const d = baseConCorpus();
    d.stack.rutas_codigo = ["sectores/uno", ancha];
    sector(raiz, "uno", d);
    assert.match(errores(raiz).join("\n"), new RegExp(`"${ancha.replace(".", "\\.")}" es una raíz demasiado amplia`), ancha);
  }
});

test("cada sector debe incluir sectores/<id> en rutas_codigo", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.stack.rutas_codigo = ["pkg/codigo"];
  sector(raiz, "uno", d);
  assert.match(errores(raiz).join("\n"), /campo "stack\.rutas_codigo": debe incluir "sectores\/uno"/);
});

test("dos sectores con rutas iguales o una dentro de la otra fallan", () => {
  const { raiz } = raizTemporal();
  const a = baseConCorpus("uno");
  a.stack.rutas_codigo = ["sectores/uno", "pkg/codigo"];
  const b = baseConCorpus("dos");
  b.stack.ci = { workflow: "ci.yml", job: "dos" };
  b.stack.rutas_codigo = ["sectores/dos", "pkg"];
  sector(raiz, "uno", a);
  sector(raiz, "dos", b);
  assert.match(errores(raiz).join("\n"), /sectores\/dos\/sector\.json · campo "stack\.rutas_codigo": la ruta "pkg" se solapa con "pkg\/codigo" del sector "uno"/);
  b.stack.rutas_codigo = ["sectores/dos", "pkg/codigo"];
  sector(raiz, "dos", b);
  assert.match(errores(raiz).join("\n"), /"pkg\/codigo" se solapa con "pkg\/codigo" del sector "uno"/);
  b.stack.rutas_codigo = ["sectores/dos"];
  sector(raiz, "dos", b);
  assert.deepEqual(errores(raiz), []);
});

test("seguridad: sector.json que es un enlace simbólico se rechaza", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("fuera/real.json", JSON.stringify(baseConCorpus()));
  fs.mkdirSync(path.join(raiz, "sectores", "uno"), { recursive: true });
  fs.symlinkSync(path.join(raiz, "fuera/real.json"), path.join(raiz, "sectores", "uno", "sector.json"));
  assert.match(errores(raiz).join("\n"), /sectores\/uno\/sector\.json: no puede ser un enlace simbólico/);
});

test("seguridad: sector.json que es una carpeta o pesa más de 256 KB se rechaza", () => {
  const { raiz } = raizTemporal();
  fs.mkdirSync(path.join(raiz, "sectores", "uno", "sector.json"), { recursive: true });
  assert.match(errores(raiz).join("\n"), /sectores\/uno\/sector\.json: debe ser un archivo regular/);
  fs.rmSync(path.join(raiz, "sectores", "uno"), { recursive: true });
  sector(raiz, "uno", JSON.stringify({ ...baseConCorpus(), relleno: "x".repeat(300 * 1024) }));
  assert.match(errores(raiz).join("\n"), /sectores\/uno\/sector\.json: pesa más de 256 KB/);
});

test("el error de JSON roto no filtra el mensaje del parser", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "uno", '{ "a": secreto-xyz');
  const e = errores(raiz).join("\n");
  assert.match(e, /sector\.json: JSON no válido$/);
  assert.doesNotMatch(e, /secreto|position|token/i);
});

test("archivos que no existen: lockfile, corpus, ruta de código, workflow y job", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.stack.lockfile = "pkg/no-existe.lock";
  d.corpus = "pkg/no-existe.json";
  d.stack.rutas_codigo = ["pkg/nada"];
  d.stack.ci = [
    { workflow: "no-existe.yml", job: "uno" },
    { workflow: "ci.yml", job: "fantasma" },
  ];
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /campo "stack\.lockfile": el archivo pkg\/no-existe\.lock no existe/);
  assert.match(e, /campo "corpus": el archivo pkg\/no-existe\.json no existe/);
  assert.match(e, /campo "stack\.rutas_codigo\[0\]": la ruta pkg\/nada no existe/);
  assert.match(e, /campo "stack\.ci\[0\]\.workflow": no existe \.github\/workflows\/no-existe\.yml/);
  assert.match(e, /campo "stack\.ci\[1\]\.job": el job "fantasma" no está en/);
});

test("ci acepta un objeto o una lista de objetos", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.stack.ci = [
    { workflow: "ci.yml", job: "uno" },
    { workflow: "ci.yml", job: "dos" },
  ];
  sector(raiz, "uno", d);
  assert.deepEqual(errores(raiz), []);
});

test("en-construccion admite null en el stack; demo no (salvo imagen)", () => {
  const { raiz } = raizTemporal();
  const nulos = {
    id: "uno",
    nombre: "Uno",
    estado: "en-construccion",
    fuentes: [],
    stack: { lenguaje: null, gestor: null, lockfile: null, ci: null, imagen: null, despliegue: null, rutas_codigo: ["sectores/uno"] },
    rag: { coleccion: null },
  };
  sector(raiz, "uno", nulos);
  assert.deepEqual(errores(raiz), []);

  sector(raiz, "dos", { ...nulos, id: "dos", estado: "demo", stack: { ...nulos.stack, rutas_codigo: [] } });
  const e = errores(raiz).join("\n");
  assert.match(e, /sectores\/dos\/sector\.json · campo "stack\.lenguaje": no puede ser null/);
  assert.match(e, /campo "stack\.ci": no puede ser null/);
  assert.match(e, /campo "stack\.rutas_codigo": no puede estar vacía/);
  assert.doesNotMatch(e, /stack\.imagen/);
});

test("en-construccion igual exige que las claves de stack existan", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "uno", { id: "uno", nombre: "Uno", estado: "en-construccion", fuentes: [], stack: {}, rag: { coleccion: null } });
  const e = errores(raiz).join("\n");
  assert.match(e, /campo "stack\.lenguaje": falta la clave/);
  assert.match(e, /campo "stack\.rutas_codigo": falta la clave/);
});

test("rag: coleccion debe ser el id; consulta_a debe apuntar a sectores reales y no a sí mismo", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  d.rag = { coleccion: "otra", consulta_a: ["uno", "fantasma"], embeddings: true };
  sector(raiz, "uno", d);
  const e = errores(raiz).join("\n");
  assert.match(e, /campo "rag\.coleccion": debe ser "uno"/);
  assert.match(e, /campo "rag\.consulta_a\[0\]": un sector no se lista a sí mismo/);
  assert.match(e, /campo "rag\.consulta_a\[1\]": el sector "fantasma" no existe/);
});

test("rag.consulta_a acepta un sector que existe", () => {
  const { raiz } = raizTemporal();
  sector(raiz, "uno", baseConCorpus("uno"));
  const d = baseConCorpus("dos");
  d.rag.consulta_a = ["uno"];
  d.stack.ci = { workflow: "ci.yml", job: "dos" };
  sector(raiz, "dos", d);
  assert.deepEqual(errores(raiz), []);
});

test("el repo real pasa la validación (CLI: exit 0)", () => {
  const r = spawnSync(process.execPath, [SCRIPT, RAIZ_REPO], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /sector\.json OK/);
});

test("CLI: un paquete inválido sale con 1 y el mensaje dice sector, campo y motivo", () => {
  const { raiz } = raizTemporal();
  const d = baseConCorpus();
  delete d.nombre;
  sector(raiz, "uno", d);
  const r = spawnSync(process.execPath, [SCRIPT, raiz], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /sectores\/uno\/sector\.json · campo "nombre": falta el campo obligatorio/);
});

test("CLI: sin carpeta sectores/ sale con 2", () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "validar-sectores-vacio-"));
  const r = spawnSync(process.execPath, [SCRIPT, raiz], { encoding: "utf8" });
  assert.equal(r.status, 2);
});
