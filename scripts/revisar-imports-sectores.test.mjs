import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { importsJS, importsPython, resolverJS, dentroDe, revisarImports } from "./revisar-imports-sectores.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "revisar-imports-sectores.mjs");

/**
 * Raíz temporal con dos sectores:
 *  - alfa (TypeScript): apps/sitio/lib/alfa, apps/sitio/lib/alfa-solo.ts
 *  - beta (Python y TS): sectores/beta/motor (con src/beta_pkg), apps/sitio/lib/beta
 * y código común en apps/sitio/lib/comun y compartido/.
 */
function raizTemporal() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "imports-sectores-"));
  const escribir = (rel, texto = "") => {
    fs.mkdirSync(path.dirname(path.join(raiz, rel)), { recursive: true });
    fs.writeFileSync(path.join(raiz, rel), texto);
  };
  const sector = (id, rutas) => escribir(`sectores/${id}/sector.json`, JSON.stringify({ id, stack: { rutas_codigo: rutas } }));
  sector("alfa", ["apps/sitio/lib/alfa", "apps/sitio/lib/alfa-solo.ts"]);
  sector("beta", ["sectores/beta/motor", "apps/sitio/lib/beta"]);
  escribir("apps/sitio/lib/alfa/a.ts", 'import { c } from "@/lib/comun/c";\nimport x from "./b";\n');
  escribir("apps/sitio/lib/alfa/b.ts", "export default 1;\n");
  escribir("apps/sitio/lib/alfa-solo.ts", "export const solo = 1;\n");
  escribir("apps/sitio/lib/beta/b.ts", "export const b = 1;\n");
  escribir("apps/sitio/lib/comun/c.ts", "export const c = 1;\n");
  escribir("compartido/rag/index.ts", "export const rag = 1;\n");
  escribir("sectores/beta/motor/src/beta_pkg/__init__.py", "");
  escribir("sectores/beta/motor/src/beta_pkg/uno.py", "import os\nfrom beta_pkg import dos\n");
  escribir("sectores/beta/motor/tests/test_x.py", "import beta_pkg\n");
  return { raiz, escribir };
}

const mensajes = (r) => r.violaciones.map((v) => `${v.sector}->${v.destino} ${v.archivo}:${v.linea} ${v.especificador}`);

test("importsJS reconoce import, export from, import() y require, y no mira comentarios", () => {
  const texto = [
    'import a from "@/x/a";',
    'import { b } from "../b";',
    'import type { T } from "./t";',
    'import "./efecto";',
    'export * from "./reexporta";',
    'const c = await import("@/x/dinamico");',
    'const d = require("./cjs");',
    '// import muerto from "@/x/comentado";',
    '/* import otro from "@/x/bloque"; */',
    "import {\n  e,\n  f,\n} from '@/x/multilinea';",
  ].join("\n");
  const espec = importsJS(texto).map((i) => i.especificador);
  assert.deepEqual(
    espec.sort(),
    ["../b", "./cjs", "./efecto", "./reexporta", "./t", "@/x/a", "@/x/dinamico", "@/x/multilinea"].sort(),
  );
});

test("importsPython reconoce import, import a, b y from ... import; ignora relativos y comentarios", () => {
  const texto = "import os, sb_asistente.model as m\nfrom sb_asistente.view import x\nfrom . import y\nfrom .z import w\n# import falso\nx = 1  # import falso2\n";
  assert.deepEqual(
    importsPython(texto).map((i) => i.especificador),
    ["os", "sb_asistente.model", "sb_asistente.view"],
  );
});

test("resolverJS: alias @/, relativos y paquetes de npm", () => {
  assert.equal(resolverJS("@/lib/x", "apps/sitio/app/p.tsx"), "apps/sitio/lib/x");
  assert.equal(resolverJS("../lib/x", "apps/sitio/app/p.tsx"), "apps/sitio/lib/x");
  assert.equal(resolverJS("./y", "apps/sitio/lib/agro/z.ts"), "apps/sitio/lib/agro/y");
  assert.equal(resolverJS("react", "apps/sitio/app/p.tsx"), null);
  assert.equal(resolverJS("next/link", "apps/sitio/app/p.tsx"), null);
});

test("dentroDe: carpeta, archivo con extensión y falsos prefijos", () => {
  assert.ok(dentroDe("apps/sitio/lib/agro/x", "apps/sitio/lib/agro"));
  assert.ok(dentroDe("apps/sitio/lib/asistente", "apps/sitio/lib/asistente.ts"));
  assert.ok(!dentroDe("apps/sitio/lib/agro-otro/x", "apps/sitio/lib/agro"));
  assert.ok(!dentroDe("apps/sitio/lib/agro", "apps/sitio/lib/agro/x"));
});

test("un repo sin cruces pasa; el código común y compartido/ se pueden importar", () => {
  const { raiz } = raizTemporal();
  const r = revisarImports(raiz);
  assert.deepEqual(r.violaciones, []);
  assert.ok(r.archivos >= 5);
});

test("TS: alias @/ de un sector hacia otro falla", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/alfa/malo.ts", 'import { b } from "@/lib/beta/b";\n');
  assert.deepEqual(mensajes(revisarImports(raiz)), ["alfa->beta apps/sitio/lib/alfa/malo.ts:1 @/lib/beta/b"]);
});

test("TS: ruta relativa hacia otro sector falla, también con import() y require()", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/alfa/rel.ts", 'import { b } from "../beta/b";\nconst x = await import("../beta/b");\nconst y = require("../beta/b");\n');
  const m = mensajes(revisarImports(raiz));
  assert.equal(m.length, 3);
  assert.ok(m.every((l) => l.startsWith("alfa->beta apps/sitio/lib/alfa/rel.ts:")));
});

test("TS: importar un archivo suelto de otro sector (declarado con extensión) falla", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/beta/usa-alfa.ts", 'import { solo } from "@/lib/alfa-solo";\n');
  assert.deepEqual(mensajes(revisarImports(raiz)), ["beta->alfa apps/sitio/lib/beta/usa-alfa.ts:1 @/lib/alfa-solo"]);
});

test("TS: un prefijo parecido no cuenta (alfa-otro no es alfa)", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/comun/otro.ts", "export const o = 1;\n");
  escribir("apps/sitio/lib/alfa-otro/x.ts", "export const x = 1;\n");
  escribir("apps/sitio/lib/beta/ok.ts", 'import { x } from "@/lib/alfa-otro/x";\n');
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("TS: importar dentro del propio sector y paquetes npm no falla", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/alfa/propio.ts", 'import { b } from "@/lib/alfa/b";\nimport React from "react";\nimport Link from "next/link";\n');
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("Python: importar el paquete de otro sector falla (import y from)", () => {
  const { raiz, escribir } = raizTemporal();
  // alfa se declara con una ruta Python que importa el paquete de beta
  escribir("sectores/alfa/sector.json", JSON.stringify({ id: "alfa", stack: { rutas_codigo: ["apps/sitio/lib/alfa", "sectores/alfa/py"] } }));
  escribir("sectores/alfa/py/main.py", "import beta_pkg.uno\nfrom beta_pkg import dos\nimport os\n");
  assert.deepEqual(mensajes(revisarImports(raiz)), [
    "alfa->beta sectores/alfa/py/main.py:1 beta_pkg.uno",
    "alfa->beta sectores/alfa/py/main.py:2 beta_pkg",
  ]);
});

test("Python: un sector puede importar su propio paquete", () => {
  const { raiz } = raizTemporal();
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("Python: un paquete que solo existe fuera de rutas_codigo no se considera de ningún sector", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("sectores/alfa/sector.json", JSON.stringify({ id: "alfa", stack: { rutas_codigo: ["sectores/alfa/py"] } }));
  escribir("sectores/alfa/py/main.py", "import numpy\nimport comun_externo\n");
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("un sector.json con JSON roto o sin rutas_codigo lanza un error claro", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("sectores/roto/sector.json", "{ no");
  assert.throws(() => revisarImports(raiz), /sectores\/roto\/sector\.json: JSON no válido/);
  escribir("sectores/roto/sector.json", "{}");
  assert.throws(() => revisarImports(raiz), /no tiene stack\.rutas_codigo/);
});

test("una ruta inválida en rutas_codigo lanza error (la CLI sale con 2)", () => {
  const { raiz, escribir } = raizTemporal();
  for (const mala of ["..", "../fuera", ".", "/etc", "a/../b", "a/"]) {
    escribir("sectores/alfa/sector.json", JSON.stringify({ id: "alfa", stack: { rutas_codigo: [mala] } }));
    assert.throws(() => revisarImports(raiz), /rutas_codigo\[0\] no es una ruta válida/, mala);
  }
  const r = spawnSync(process.execPath, [SCRIPT, raiz], { encoding: "utf8" });
  assert.equal(r.status, 2);
});

test("seguridad: un sector.json que es un enlace simbólico se rechaza", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("fuera.json", JSON.stringify({ id: "x", stack: { rutas_codigo: ["apps/sitio/lib/alfa"] } }));
  fs.rmSync(path.join(raiz, "sectores/alfa/sector.json"));
  fs.symlinkSync(path.join(raiz, "fuera.json"), path.join(raiz, "sectores/alfa/sector.json"));
  assert.throws(() => revisarImports(raiz), /enlace simbólico/);
});

test("imports con backticks: literal se resuelve; con ${} o variable falla como dinámico", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/alfa/bt.ts", "const a = await import(`@/lib/beta/b`);\nconst b = require(`../beta/b`);\n");
  const m = mensajes(revisarImports(raiz));
  assert.equal(m.length, 2);
  assert.ok(m.every((l) => l.startsWith("alfa->beta ")));
  fs.rmSync(path.join(raiz, "apps/sitio/lib/alfa/bt.ts"));

  escribir("apps/sitio/lib/alfa/dina.ts", "const a = await import(`@/lib/${nombre}/b`);\nconst b = require(ruta);\nconst c = import(\"@/lib/\" + x);\n");
  const v = revisarImports(raiz).violaciones;
  assert.equal(v.length, 3);
  assert.ok(v.every((x) => x.dinamico === true && x.sector === "alfa" && x.archivo === "apps/sitio/lib/alfa/dina.ts"));
});

test("importsJS: literal con backtick sin ${ no es dinámico; métodos .import( no cuentan", () => {
  const r = importsJS("import(`./x`);\nobj.import(foo);\nconst require2 = 1;\nimport(a ? './x' : './y');");
  assert.deepEqual(r.map((i) => i.dinamico ?? i.especificador), ["./x", true]);
});

test("extensiones .jsx, .cjs, .mts y .cts también se revisan", () => {
  const { raiz, escribir } = raizTemporal();
  for (const ext of ["jsx", "cjs", "mts", "cts"]) escribir(`apps/sitio/lib/alfa/x.${ext}`, 'import b from "@/lib/beta/b";\n');
  const archivos = mensajes(revisarImports(raiz)).map((l) => l.split(" ")[1].split(":")[0]).sort();
  assert.deepEqual(archivos, ["jsx", "cjs", "mts", "cts"].map((e) => `apps/sitio/lib/alfa/x.${e}`).sort());
});

test("build/, dist/ y coverage/ dentro de un sector SÍ se revisan", () => {
  const { raiz, escribir } = raizTemporal();
  for (const d of ["build", "dist", "coverage"]) escribir(`apps/sitio/lib/alfa/${d}/x.js`, 'import b from "@/lib/beta/b";\n');
  assert.equal(revisarImports(raiz).violaciones.length, 3);
});

test("Python: varias sentencias por línea (;) y prefijos como try:", () => {
  const texto = "import os; import sb_x\ntry: import sb_y\nexcept ImportError: from sb_z import q\nif True: import sb_w; x = 1\n";
  assert.deepEqual(
    importsPython(texto).map((i) => i.especificador),
    ["os", "sb_x", "sb_y", "sb_z", "sb_w"],
  );
});

test("Python: importlib.import_module y __import__ con literal se resuelven; sin literal son dinámicos", () => {
  const texto = 'import importlib\nm = importlib.import_module("beta_pkg.uno")\nn = __import__("beta_pkg")\nfrom importlib import import_module\no = import_module(nombre)\np = importlib.import_module(f"beta_{x}")\nq = import_module(".local", __package__)\n';
  const r = importsPython(texto);
  assert.deepEqual(
    r.map((i) => i.dinamico ?? i.especificador),
    ["importlib", "beta_pkg.uno", "beta_pkg", "importlib", true, true],
  );
});

test("Python: importlib hacia otro sector falla; dinámico dentro de un sector falla", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("sectores/alfa/sector.json", JSON.stringify({ id: "alfa", stack: { rutas_codigo: ["apps/sitio/lib/alfa", "sectores/alfa/py"] } }));
  escribir("sectores/alfa/py/main.py", 'import importlib\nm = importlib.import_module("beta_pkg.uno")\nn = __import__("beta_pkg"); o = __import__(x)\n');
  const v = revisarImports(raiz).violaciones;
  assert.deepEqual(
    v.map((x) => [x.linea, x.dinamico ? "dinamico" : x.destino]),
    [[2, "beta"], [3, "beta"], [3, "dinamico"]],
  );
});

test("Python: un paquete de espacio de nombres (sin __init__.py) cuenta como paquete del sector", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("sectores/beta/motor/src/ns_pkg/modulo.py", "x = 1\n");
  escribir("sectores/alfa/sector.json", JSON.stringify({ id: "alfa", stack: { rutas_codigo: ["apps/sitio/lib/alfa", "sectores/alfa/py"] } }));
  escribir("sectores/alfa/py/main.py", "from ns_pkg.modulo import x\n");
  assert.deepEqual(mensajes(revisarImports(raiz)), ["alfa->beta sectores/alfa/py/main.py:1 ns_pkg.modulo"]);
});

test("compartido/ no puede importar código de un sector (TS y Python)", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("compartido/rag/malo.ts", 'import { b } from "@/lib/beta/b";\nimport { a } from "../../apps/sitio/lib/alfa/b";\n');
  escribir("compartido/rag/malo.py", "from beta_pkg import uno\n");
  const m = mensajes(revisarImports(raiz)).map((l) => l.replace(/^compartido/, "C"));
  assert.deepEqual(m.sort(), [
    "C->alfa compartido/rag/malo.ts:2 ../../apps/sitio/lib/alfa/b",
    "C->beta compartido/rag/malo.py:1 beta_pkg",
    "C->beta compartido/rag/malo.ts:1 @/lib/beta/b",
  ]);
  const r = spawnSync(process.execPath, [SCRIPT, raiz], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /compartido\/ importa código del sector "beta": compartido\/rag\/malo\.ts:1/);
});

test("compartido/ puede importar código común y a sí mismo", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("compartido/rag/otro.ts", 'import { rag } from "./index";\nimport { c } from "@/lib/comun/c";\n');
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("límite documentado: el chequeo no es transitivo (un sector que importa un módulo común que importa a otro sector no se detecta)", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/comun/puente.ts", 'export { b } from "@/lib/beta/b";\n');
  escribir("apps/sitio/lib/alfa/via-puente.ts", 'import { b } from "@/lib/comun/puente";\n');
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("no entra en node_modules", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/alfa/node_modules/pkg/index.js", 'import x from "@/lib/beta/b";\n');
  assert.deepEqual(revisarImports(raiz).violaciones, []);
});

test("CLI: sale con 1 e indica sector, archivo, línea e import", () => {
  const { raiz, escribir } = raizTemporal();
  escribir("apps/sitio/lib/alfa/malo.ts", '\nimport { b } from "@/lib/beta/b";\n');
  const r = spawnSync(process.execPath, [SCRIPT, raiz], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /sector "alfa" importa código del sector "beta": apps\/sitio\/lib\/alfa\/malo\.ts:2 → "@\/lib\/beta\/b"/);
});

test("CLI: sin cruces sale con 0", () => {
  const { raiz } = raizTemporal();
  const r = spawnSync(process.execPath, [SCRIPT, raiz], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Imports OK/);
});

test("el repo real no tiene imports entre sectores (CLI: exit 0)", () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});
