#!/usr/bin/env node
/**
 * Verifica que ningún sector importe código de otro sector (BASE-010 R3, AC3) y que `compartido/` no
 * dependa de ningún sector (R4).
 *
 *   node scripts/revisar-imports-sectores.mjs            # revisa el repo que contiene este script
 *   node scripts/revisar-imports-sectores.mjs <carpeta>  # revisa otra raíz (pruebas)
 *
 * Para cada `sectores/<id>/sector.json` toma `stack.rutas_codigo` y revisa los archivos .ts, .tsx, .mts, .cts,
 * .js, .jsx, .mjs, .cjs y .py de esas rutas. Falla si un import o require apunta a una ruta de `rutas_codigo`
 * de OTRO sector. También revisa `compartido/**` (cuando existe): no puede importar código de ningún sector.
 *  - TypeScript/JavaScript: resuelve el alias `@/` (apunta a apps/sitio/) y las rutas relativas. Los paquetes
 *    de npm (imports "desnudos") no son código del repo y se ignoran. `import()` y `require()` con literal
 *    (comillas o backticks sin `${`) se resuelven; con cualquier otro argumento fallan como
 *    «import dinámico no resoluble», porque no se puede saber a dónde apuntan.
 *  - Python: compara el primer segmento de `import x` / `from x import y` con los paquetes de los demás
 *    sectores (toda carpeta con archivos .py dentro de `<ruta>/src/`, o de `<ruta>/` si no hay src/; no hace
 *    falta `__init__.py`, así que cuentan los paquetes de espacio de nombres). Reconoce varias sentencias por
 *    línea (`;`), prefijos como `try:` e `importlib.import_module("x")` / `__import__("x")` con literal; con
 *    argumento no literal falla igual que en JS.
 *
 * LÍMITES CONOCIDOS (se documentan porque son los que un revisor debe tener presentes):
 *  - Solo se revisan los archivos DENTRO de las `rutas_codigo` de cada sector y `compartido/`. La vitrina común
 *    (apps/sitio fuera de esas rutas) no se revisa: por R5 presenta a todos los sectores, así que importar a
 *    varios es su trabajo, y revisarla marcaría falsos positivos. Por eso el chequeo NO es transitivo: un sector
 *    que importe un módulo común que a su vez importe a otro sector no se detecta. La defensa es la revisión de
 *    humanos en PR y mantener la vitrina sin lógica de sector (R5).
 *  - `quitarComentarios` quita bloques `/* ... *\/` y líneas que empiezan por `//`, sin entender cadenas de
 *    texto: un `/*` dentro de un string abriría un "comentario" falso que oculta imports hasta el siguiente
 *    cierre. Es un falso negativo posible; un revisor humano lo vería (un string así es muy raro en imports).
 *  - Las comprobaciones son textuales (regex), no un análisis sintáctico completo.
 *  - `dist/`, `build/` y `coverage/` SÍ se revisan: solo se ignoran `node_modules`, `.next`, `.venv`,
 *    `__pycache__` y `.git`. Se prefirió revisarlos siempre a consultar `git check-ignore`: es más simple,
 *    funciona en una copia sin git y no deja un hueco donde esconder código; la CI parte de un checkout limpio,
 *    donde esas carpetas no existen, así que no produce falsos positivos allí.
 *
 * Salida: 0 = sin cruces · 1 = hay imports entre sectores (se listan) · 2 = no se pudo leer algún sector.json
 * o alguna ruta de `rutas_codigo` no es válida.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerSectorJson, rutaValida } from "./validar-sectores.mjs";

const EXT_JS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const EXT_PY = [".py"];
const EXT_RESOLUBLES = [...EXT_JS, ".json"];
const IGNORAR = new Set(["node_modules", ".next", ".venv", "__pycache__", ".git"]);
const ALIAS_SITIO = "apps/sitio";

const sinExt = (p) => p.replace(/\.[A-Za-z0-9]+$/, "");

/** Lee los sectores con su lista de rutas de código. Lanza si un sector.json es ilegible o una ruta no es válida. */
export function cargarSectores(raiz) {
  const dir = path.join(raiz, "sectores");
  if (!existsSync(dir)) return [];
  const sectores = [];
  for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!e.isDirectory() || e.name.startsWith(".")) continue;
    const archivo = path.join(dir, e.name, "sector.json");
    if (!existsSync(archivo)) continue;
    const { datos, error } = leerSectorJson(archivo);
    if (error) throw new Error(`sectores/${e.name}/sector.json: ${error}; corre scripts/validar-sectores.mjs`);
    const rutas = datos?.stack?.rutas_codigo;
    if (!Array.isArray(rutas)) throw new Error(`sectores/${e.name}/sector.json no tiene stack.rutas_codigo (lista); corre scripts/validar-sectores.mjs`);
    rutas.forEach((r, i) => {
      if (!rutaValida(r)) throw new Error(`sectores/${e.name}/sector.json: stack.rutas_codigo[${i}] no es una ruta válida del repo (relativa, sin '.', '..' ni barra final)`);
    });
    sectores.push({ id: e.name, rutas: [...rutas] });
  }
  return sectores;
}

/** Lista archivos (repo-relativos, con /) de una ruta que sea archivo o carpeta, con las extensiones dadas. */
export function listarArchivos(raiz, ruta, extensiones) {
  const abs = path.join(raiz, ruta);
  if (!existsSync(abs)) return [];
  const st = statSync(abs);
  if (st.isFile()) return extensiones.includes(path.extname(ruta)) ? [ruta] : [];
  const salida = [];
  const recorrer = (rel) => {
    for (const e of readdirSync(path.join(raiz, rel), { withFileTypes: true })) {
      if (IGNORAR.has(e.name) || e.isSymbolicLink()) continue;
      const hijo = `${rel}/${e.name}`;
      if (e.isDirectory()) recorrer(hijo);
      else if (e.isFile() && extensiones.includes(path.extname(e.name))) salida.push(hijo);
    }
  };
  recorrer(ruta);
  return salida;
}

/** Quita comentarios `/* *\/` y líneas `//` conservando saltos de línea. Ver LÍMITES CONOCIDOS: ignora strings. */
function quitarComentarios(texto) {
  return texto.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/^\s*\/\/.*$/gm, (m) => " ".repeat(m.length));
}

/**
 * Imports de un archivo JS/TS: [{ especificador, linea }] y, para `import()`/`require()` cuyo argumento no es
 * un literal (comillas, o backticks sin `${`), [{ dinamico: true, linea }].
 */
export function importsJS(texto) {
  const limpio = quitarComentarios(texto);
  const linea = (indice) => limpio.slice(0, indice).split("\n").length;
  const patrones = [
    /\b(?:import|export)\s+(?:type\s+)?[^'"`;]*?\bfrom\s*['"]([^'"\n]+)['"]/g,
    /\bimport\s*['"]([^'"\n]+)['"]/g,
  ];
  const vistos = new Map();
  for (const re of patrones) {
    for (const m of limpio.matchAll(re)) vistos.set(`${m.index}:${m[1]}`, { especificador: m[1], linea: linea(m.index) });
  }
  // import(...) y require(...): literal con comillas o backticks sin ${; cualquier otra cosa es dinámica
  for (const m of limpio.matchAll(/(?<![.\w$])(?:import|require)\s*\(/g)) {
    const resto = limpio.slice(m.index + m[0].length);
    const literal = resto.match(/^\s*(['"`])([^'"`\n$\\]*)\1\s*[,)]/);
    if (literal) vistos.set(`${m.index}:${literal[2]}`, { especificador: literal[2], linea: linea(m.index) });
    else vistos.set(`${m.index}:?`, { dinamico: true, linea: linea(m.index) });
  }
  return [...vistos.values()];
}

/** Resuelve un especificador JS/TS a una ruta repo-relativa (sin extensión); null si es un paquete de npm. */
export function resolverJS(especificador, archivo) {
  let destino;
  if (especificador.startsWith("@/")) destino = `${ALIAS_SITIO}/${especificador.slice(2)}`;
  else if (especificador.startsWith("./") || especificador.startsWith("../") || especificador === "." || especificador === "..")
    destino = path.posix.join(path.posix.dirname(archivo), especificador);
  else return null;
  return path.posix.normalize(destino).replace(/\/$/, "");
}

/** ¿La ruta resuelta cae dentro de una ruta de código (carpeta o archivo, con o sin extensión)? */
export function dentroDe(resuelta, ruta) {
  if (resuelta === ruta || resuelta.startsWith(`${ruta}/`)) return true;
  // un archivo declarado con extensión se importa sin ella (apps/sitio/lib/asistente.ts ← "@/lib/asistente")
  return EXT_RESOLUBLES.includes(path.extname(ruta)) && sinExt(ruta) === resuelta;
}

// `try:`, `else:`, `if x:`, `with y:`... delante de una sentencia en la misma línea
const PREFIJO_PY = /^\s*(?:(?:try|else|finally)\s*:|(?:except|if|elif|with|for|while)\b[^:]*:)\s*/;

/**
 * Imports de un archivo Python: [{ especificador, linea }] con el nombre completo del módulo (los relativos se
 * ignoran) y [{ dinamico: true, linea }] para `import_module(x)` / `__import__(x)` con argumento no literal.
 */
export function importsPython(texto) {
  const salida = [];
  texto.split("\n").forEach((lineaTexto, i) => {
    const linea = i + 1;
    for (const trozo of lineaTexto.replace(/#.*$/, "").split(";")) {
      const s = trozo.replace(PREFIJO_PY, "");
      const desde = s.match(/^\s*from\s+([A-Za-z_][\w.]*)\s+import\b/);
      if (desde) salida.push({ especificador: desde[1], linea });
      const imp = s.match(/^\s*import\s+(.+)$/);
      if (imp) {
        for (const parte of imp[1].split(",")) {
          const nombre = parte.trim().split(/\s+as\s+/)[0].trim();
          if (/^[A-Za-z_][\w.]*$/.test(nombre)) salida.push({ especificador: nombre, linea });
        }
      }
      for (const m of s.matchAll(/(?<![\w.])(?:importlib\s*\.\s*)?(?:import_module|__import__)\s*\(/g)) {
        const resto = s.slice(m.index + m[0].length);
        const literal = resto.match(/^\s*(['"])([^'"\\]*)\1\s*[,)]/);
        if (literal) {
          if (/^[A-Za-z_][\w.]*$/.test(literal[2])) salida.push({ especificador: literal[2], linea });
          // un literal relativo (".x") queda dentro del propio paquete: no cruza sectores
        } else salida.push({ dinamico: true, linea });
      }
    }
  });
  return salida;
}

/** Paquetes y módulos de primer nivel que un sector aporta en Python (carpetas con .py; no exige __init__.py). */
export function paquetesPython(raiz, sector) {
  const nombres = new Set();
  for (const ruta of sector.rutas) {
    const abs = path.join(raiz, ruta);
    if (!existsSync(abs)) continue;
    if (statSync(abs).isFile()) {
      if (ruta.endsWith(".py")) nombres.add(path.basename(ruta, ".py"));
      continue;
    }
    const baseRel = existsSync(path.join(abs, "src")) && statSync(path.join(abs, "src")).isDirectory() ? `${ruta}/src` : ruta;
    for (const e of readdirSync(path.join(raiz, baseRel), { withFileTypes: true })) {
      if (IGNORAR.has(e.name) || e.isSymbolicLink()) continue;
      if (e.isDirectory() && listarArchivos(raiz, `${baseRel}/${e.name}`, EXT_PY).length > 0) nombres.add(e.name);
      else if (e.isFile() && e.name.endsWith(".py") && e.name !== "__init__.py") nombres.add(path.basename(e.name, ".py"));
    }
  }
  return nombres;
}

/**
 * Revisa todo el repo. Devuelve { violaciones, archivos, sectores }.
 * Cada violación: { sector, archivo, linea, especificador, destino } o, si es dinámica, { ..., dinamico: true }.
 * `sector` es el id del sector (o "compartido") donde está el archivo; `destino` el sector importado.
 */
export function revisarImports(raiz) {
  const sectores = cargarSectores(raiz);
  const paquetes = new Map(sectores.map((s) => [s.id, paquetesPython(raiz, s)]));
  const violaciones = [];
  let archivos = 0;

  /** Revisa un archivo; `origen` es el id del sector o "compartido"; `propias` sus rutas (vacía en compartido). */
  const revisarArchivo = (archivo, origen, propias, ajenas) => {
    archivos++;
    const texto = readFileSync(path.join(raiz, archivo), "utf8");
    const esPython = EXT_PY.includes(path.extname(archivo));
    for (const item of esPython ? importsPython(texto) : importsJS(texto)) {
      if (item.dinamico) {
        violaciones.push({ sector: origen, archivo, linea: item.linea, dinamico: true });
        continue;
      }
      const { especificador, linea } = item;
      if (esPython) {
        const primero = especificador.split(".")[0];
        const propios = origen === "compartido" ? new Set() : paquetes.get(origen);
        const otro = ajenas.find((s) => paquetes.get(s.id).has(primero));
        if (otro && !propios.has(primero)) violaciones.push({ sector: origen, archivo, linea, especificador, destino: otro.id });
      } else {
        const resuelta = resolverJS(especificador, archivo);
        if (resuelta === null || propias.some((r) => dentroDe(resuelta, r))) continue;
        const otro = ajenas.find((s) => s.rutas.some((r) => dentroDe(resuelta, r)));
        if (otro) violaciones.push({ sector: origen, archivo, linea, especificador, destino: otro.id });
      }
    }
  };

  for (const sector of sectores) {
    const ajenas = sectores.filter((s) => s.id !== sector.id);
    const vistos = new Set();
    for (const ruta of sector.rutas) {
      for (const archivo of listarArchivos(raiz, ruta, [...EXT_JS, ...EXT_PY])) {
        if (vistos.has(archivo)) continue;
        vistos.add(archivo);
        revisarArchivo(archivo, sector.id, sector.rutas, ajenas);
      }
    }
  }

  // compartido/ lo usan dos o más sectores (R4): no puede depender de ninguno
  for (const archivo of listarArchivos(raiz, "compartido", [...EXT_JS, ...EXT_PY])) revisarArchivo(archivo, "compartido", [], sectores);

  return { violaciones, archivos, sectores: sectores.map((s) => s.id) };
}

function main() {
  const raiz = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  let resultado;
  try {
    resultado = revisarImports(raiz);
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  const { violaciones, archivos, sectores } = resultado;
  if (violaciones.length === 0) {
    console.log(`Imports OK: ${archivos} archivo(s) de ${sectores.length} sector(es) (${sectores.join(", ")}) y compartido/ sin importar código de otro sector.`);
    return;
  }
  console.error(`${violaciones.length} problema(s) de imports entre sectores (BASE-010 R3 y R4: un sector no importa código de otro y compartido/ no importa de ningún sector):`);
  for (const v of violaciones) {
    const quien = v.sector === "compartido" ? "compartido/" : `sector "${v.sector}"`;
    if (v.dinamico) console.error(`  - ${quien}: import dinámico no resoluble en ${v.archivo}:${v.linea} (usa un literal para que se pueda verificar)`);
    else console.error(`  - ${quien} importa código del sector "${v.destino}": ${v.archivo}:${v.linea} → "${v.especificador}"`);
  }
  console.error("Si el código lo usan dos sectores, muévelo a compartido/ o al código común del sitio (BASE-010 R4).");
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
