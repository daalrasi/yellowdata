#!/usr/bin/env node
/**
 * Valida el `sector.json` de cada carpeta `sectores/<id>/` (BASE-008 R2, BASE-010 R1, R8 y R9).
 *
 *   node scripts/validar-sectores.mjs            # valida el repo que contiene este script
 *   node scripts/validar-sectores.mjs <carpeta>  # valida otra raíz (pruebas)
 *
 * Sin dependencias: valida a mano las reglas de `sectores/sector.schema.json` (que es la documentación
 * del formato) y además lo que JSON Schema no expresa: id igual a la carpeta, archivos y jobs que
 * existen, `rag.consulta_a` apuntando a sectores reales.
 *
 * Salida: 0 = todo válido · 1 = hay errores (cada uno dice sector, campo y motivo) · 2 = no hay carpeta sectores/.
 */
import { existsSync, lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ESTADOS = ["demo", "en-construccion", "produccion"];
const RE_ID = /^[a-z][a-z0-9-]*$/;
const CAMPOS_RAIZ = ["id", "nombre", "caso", "estado", "fuentes", "corpus", "intenciones", "fijados", "stack", "rag"];
const OBLIGATORIOS_RAIZ = ["id", "nombre", "estado", "fuentes", "stack", "rag"];
const CAMPOS_STACK = ["lenguaje", "gestor", "lockfile", "ci", "imagen", "despliegue", "rutas_codigo"];
const CAMPOS_RAG = ["coleccion", "consulta_a", "embeddings"];

const esObjeto = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const esTexto = (v) => typeof v === "string" && v.trim().length > 0;

/** Ruta del repo válida: relativa, sin `.`, `..` ni segmentos vacíos (ni `./x`, `x/`, `a//b`), sin barras invertidas. */
export function rutaValida(r) {
  if (!esTexto(r)) return false;
  if (path.isAbsolute(r) || r.includes("\\") || r.startsWith("/")) return false;
  return !r.split("/").some((s) => s === "" || s === "." || s === "..");
}

/**
 * Raíces demasiado amplias para `rutas_codigo`: declararlas haría que la prueba de imports tratara como
 * "de un sector" (o dejara fuera de ellas) medio repo. Se eligió una lista explícita y no "mínimo 2 segmentos"
 * porque `motor` (1 segmento) es una ruta legítima y `apps/sitio/lib` (3) no lo es: lo que importa es qué
 * contiene la carpeta, no su profundidad. Las carpetas de un sector van un nivel más abajo (apps/sitio/lib/agro).
 */
export const RUTAS_PROHIBIDAS = new Set([
  "apps", "apps/sitio", "apps/sitio/lib", "apps/sitio/components", "apps/sitio/app", "apps/sitio/app/api",
  "apps/sitio/data", "apps/sitio/data/sectores", "apps/sitio/public", "apps/sitio/scripts",
  "sectores", "compartido", "scripts", ".github", ".github/workflows", ".claude", "deploy", "openspec",
]);

export const LIMITE_SECTOR_JSON = 256 * 1024;

/**
 * Lee un sector.json de forma segura: rechaza symlinks y lo que no sea un archivo regular, limita el tamaño
 * a 256 KB y no filtra el mensaje del parser. Devuelve { datos } o { error }.
 */
export function leerSectorJson(archivo) {
  let st;
  try {
    st = lstatSync(archivo);
  } catch {
    return { error: "no se puede leer el archivo" };
  }
  if (st.isSymbolicLink()) return { error: "no puede ser un enlace simbólico" };
  if (!st.isFile()) return { error: "debe ser un archivo regular" };
  if (st.size > LIMITE_SECTOR_JSON) return { error: `pesa más de ${LIMITE_SECTOR_JSON / 1024} KB` };
  try {
    return { datos: JSON.parse(readFileSync(archivo, "utf8")) };
  } catch {
    return { error: "JSON no válido" };
  }
}

/** ¿Una ruta contiene a la otra (o son iguales)? */
const seContienen = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

/**
 * Valida un sector ya leído. Devuelve la lista de errores (vacía si es válido).
 * `carpeta` es el nombre de la carpeta; `raiz` la raíz del repo; `idsSectores` los ids de todas las carpetas.
 */
export function validarSector(datos, carpeta, raiz, idsSectores = []) {
  const errores = [];
  const err = (campo, motivo) => errores.push(`sectores/${carpeta}/sector.json · campo "${campo}": ${motivo}`);

  if (!esObjeto(datos)) {
    err("(raíz)", "el archivo debe contener un objeto JSON");
    return errores;
  }

  for (const clave of Object.keys(datos)) {
    if (!CAMPOS_RAIZ.includes(clave)) err(clave, `campo desconocido (permitidos: ${CAMPOS_RAIZ.join(", ")})`);
  }
  for (const clave of OBLIGATORIOS_RAIZ) {
    if (!(clave in datos)) err(clave, "falta el campo obligatorio");
  }

  // id y nombre
  if ("id" in datos) {
    if (typeof datos.id !== "string" || !RE_ID.test(datos.id)) err("id", "debe ser texto en minúsculas, dígitos y guiones, empezando por letra");
    else if (datos.id !== carpeta) err("id", `es "${datos.id}" pero la carpeta es "${carpeta}": deben coincidir`);
  }
  if ("nombre" in datos && !esTexto(datos.nombre)) err("nombre", "debe ser texto no vacío");
  if ("caso" in datos && !esTexto(datos.caso)) err("caso", "debe ser texto no vacío");

  // estado
  const estado = datos.estado;
  if ("estado" in datos && !ESTADOS.includes(estado)) err("estado", `valor no válido ${JSON.stringify(estado)}; usa ${ESTADOS.join(", ")}`);
  const enConstruccion = estado === "en-construccion";

  // fuentes
  if ("fuentes" in datos) {
    if (!Array.isArray(datos.fuentes)) err("fuentes", "debe ser una lista (vacía si el sector solo usa datos sintéticos)");
    else
      datos.fuentes.forEach((f, i) => {
        if (typeof f !== "string" || !/^https:\/\/\S+$/.test(f)) err(`fuentes[${i}]`, "debe ser una URL https");
      });
  }

  // corpus, intenciones y fijados: van juntos (sectores con RAG); sin corpus no se declaran
  const tieneCorpus = "corpus" in datos;
  if (tieneCorpus) {
    if (!rutaValida(datos.corpus)) err("corpus", "debe ser una ruta relativa a la raíz del repo, sin '..'");
    else if (!existsSync(path.join(raiz, datos.corpus))) err("corpus", `el archivo ${datos.corpus} no existe`);
    if (!("intenciones" in datos)) err("intenciones", "obligatorio cuando el sector tiene corpus");
    if (!("fijados" in datos)) err("fijados", "obligatorio cuando el sector tiene corpus");
  } else {
    const sinCorpusVacio = (c, vacio) => c in datos && !vacio(datos[c]);
    if (sinCorpusVacio("intenciones", (v) => Array.isArray(v) && v.length === 0))
      err("intenciones", "solo aplica a sectores con corpus; quítalo o agrega el campo corpus");
    if (sinCorpusVacio("fijados", (v) => esObjeto(v) && Object.keys(v).length === 0))
      err("fijados", "solo aplica a sectores con corpus; quítalo o agrega el campo corpus");
  }
  let intenciones = [];
  if ("intenciones" in datos) {
    if (!Array.isArray(datos.intenciones)) err("intenciones", "debe ser una lista de textos");
    else {
      intenciones = datos.intenciones;
      datos.intenciones.forEach((v, i) => {
        if (!esTexto(v)) err(`intenciones[${i}]`, "debe ser texto no vacío");
      });
      if (new Set(datos.intenciones).size !== datos.intenciones.length) err("intenciones", "hay valores repetidos");
      if (tieneCorpus && datos.intenciones.length === 0) err("intenciones", "no puede estar vacía cuando hay corpus");
    }
  }
  if ("fijados" in datos) {
    if (!esObjeto(datos.fijados)) err("fijados", "debe ser un objeto {intención: [fragmento_id]}");
    else
      for (const [intencion, lista] of Object.entries(datos.fijados)) {
        if (Array.isArray(datos.intenciones) && !intenciones.includes(intencion))
          err(`fijados.${intencion}`, "la intención no está declarada en intenciones");
        if (!Array.isArray(lista) || lista.some((x) => !esTexto(x))) err(`fijados.${intencion}`, "debe ser una lista de ids de fragmento (texto)");
      }
  }

  // stack
  if ("stack" in datos) validarStack(datos.stack, { carpeta, enConstruccion, estadoValido: ESTADOS.includes(estado), raiz, err });

  // rag
  if ("rag" in datos) validarRag(datos.rag, { carpeta, tieneCorpus, idsSectores, err });

  return errores;
}

function validarStack(stack, { carpeta, enConstruccion, estadoValido, raiz, err }) {
  if (!esObjeto(stack)) return err("stack", "debe ser un objeto");
  for (const clave of Object.keys(stack)) {
    if (!CAMPOS_STACK.includes(clave)) err(`stack.${clave}`, `campo desconocido (permitidos: ${CAMPOS_STACK.join(", ")})`);
  }
  for (const clave of CAMPOS_STACK) {
    if (!(clave in stack)) err(`stack.${clave}`, "falta la clave (en un sector en-construccion se escribe null si aún no se decide)");
  }
  // null solo es válido mientras el sector está en construcción (imagen puede ser null siempre: no todos publican imagen)
  const nulo = (clave) => {
    if (stack[clave] !== null) return false;
    if (!enConstruccion && !(clave === "imagen")) err(`stack.${clave}`, `no puede ser null con estado ${estadoValido ? "distinto de en-construccion" : "no válido"}`);
    return true;
  };

  for (const clave of ["lenguaje", "gestor", "despliegue"]) {
    if (!(clave in stack) || nulo(clave)) continue;
    if (!esTexto(stack[clave])) err(`stack.${clave}`, "debe ser texto no vacío o null");
  }
  if ("imagen" in stack && !nulo("imagen") && !esTexto(stack.imagen)) err("stack.imagen", "debe ser el nombre de la imagen (texto) o null");

  if ("lockfile" in stack && !nulo("lockfile")) {
    if (!rutaValida(stack.lockfile)) err("stack.lockfile", "debe ser una ruta relativa a la raíz del repo, sin '..'");
    else if (!existsSync(path.join(raiz, stack.lockfile))) err("stack.lockfile", `el archivo ${stack.lockfile} no existe`);
  }

  if ("ci" in stack && !nulo("ci")) {
    const lista = Array.isArray(stack.ci) ? stack.ci : [stack.ci];
    if (lista.length === 0) err("stack.ci", "la lista no puede estar vacía");
    lista.forEach((c, i) => {
      const campo = Array.isArray(stack.ci) ? `stack.ci[${i}]` : "stack.ci";
      if (!esObjeto(c)) return err(campo, "debe ser un objeto {workflow, job}");
      for (const k of Object.keys(c)) if (k !== "workflow" && k !== "job") err(`${campo}.${k}`, "campo desconocido (permitidos: workflow, job)");
      if (typeof c.workflow !== "string" || !/^[A-Za-z0-9._-]+\.ya?ml$/.test(c.workflow)) return err(`${campo}.workflow`, "debe ser el nombre de un archivo .yml dentro de .github/workflows/");
      if (typeof c.job !== "string" || !/^[A-Za-z0-9_-]+$/.test(c.job)) return err(`${campo}.job`, "debe ser el id de un job (letras, dígitos, guiones)");
      const archivo = path.join(raiz, ".github", "workflows", c.workflow);
      if (!existsSync(archivo)) return err(`${campo}.workflow`, `no existe .github/workflows/${c.workflow}`);
      const texto = readFileSync(archivo, "utf8");
      if (!new RegExp(`^  ${c.job}:\\s*$`, "m").test(texto)) err(`${campo}.job`, `el job "${c.job}" no está en .github/workflows/${c.workflow}`);
    });
  }

  if ("rutas_codigo" in stack) {
    if (!Array.isArray(stack.rutas_codigo)) err("stack.rutas_codigo", "debe ser una lista de rutas del repo");
    else {
      if (stack.rutas_codigo.length === 0 && !enConstruccion) err("stack.rutas_codigo", "no puede estar vacía fuera de en-construccion");
      if (new Set(stack.rutas_codigo).size !== stack.rutas_codigo.length) err("stack.rutas_codigo", "hay rutas repetidas");
      if (!stack.rutas_codigo.includes(`sectores/${carpeta}`))
        err("stack.rutas_codigo", `debe incluir "sectores/${carpeta}" (el paquete del sector es código suyo)`);
      stack.rutas_codigo.forEach((r, i) => {
        if (!rutaValida(r)) return err(`stack.rutas_codigo[${i}]`, "debe ser una ruta relativa a la raíz del repo, sin '.', '..' ni barras al final");
        if (RUTAS_PROHIBIDAS.has(r)) return err(`stack.rutas_codigo[${i}]`, `"${r}" es una raíz demasiado amplia; declara la carpeta propia del sector (ej. apps/sitio/lib/<sector>)`);
        if (!existsSync(path.join(raiz, r))) err(`stack.rutas_codigo[${i}]`, `la ruta ${r} no existe`);
      });
    }
  }
}

function validarRag(rag, { carpeta, tieneCorpus, idsSectores, err }) {
  if (!esObjeto(rag)) return err("rag", "debe ser un objeto");
  for (const clave of Object.keys(rag)) {
    if (!CAMPOS_RAG.includes(clave)) err(`rag.${clave}`, `campo desconocido (permitidos: ${CAMPOS_RAG.join(", ")})`);
  }
  if (!("coleccion" in rag)) err("rag.coleccion", "falta el campo (texto igual al id del sector, o null si aún no tiene corpus)");
  else if (rag.coleccion === null) {
    if (tieneCorpus) err("rag.coleccion", "no puede ser null cuando el sector tiene corpus");
  } else if (rag.coleccion !== carpeta) err("rag.coleccion", `debe ser "${carpeta}" (una colección por sector, R7) o null`);

  if ("consulta_a" in rag) {
    if (!Array.isArray(rag.consulta_a)) err("rag.consulta_a", "debe ser una lista de ids de sector (por defecto vacía)");
    else {
      if (new Set(rag.consulta_a).size !== rag.consulta_a.length) err("rag.consulta_a", "hay sectores repetidos");
      rag.consulta_a.forEach((s, i) => {
        if (typeof s !== "string" || !RE_ID.test(s)) err(`rag.consulta_a[${i}]`, "debe ser el id de un sector");
        else if (s === carpeta) err(`rag.consulta_a[${i}]`, "un sector no se lista a sí mismo (su colección ya es la predeterminada)");
        else if (!idsSectores.includes(s)) err(`rag.consulta_a[${i}]`, `el sector "${s}" no existe en sectores/`);
      });
    }
  }
  if ("embeddings" in rag && typeof rag.embeddings !== "boolean") err("rag.embeddings", "debe ser true o false (por defecto false)");
}

/** Valida todas las carpetas `sectores/<id>/` de una raíz. Devuelve { errores, sectores }. */
export function validarSectores(raiz) {
  const dirSectores = path.join(raiz, "sectores");
  if (!existsSync(dirSectores) || !statSync(dirSectores).isDirectory()) return { errores: null, sectores: [] };
  const carpetas = readdirSync(dirSectores, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort();
  const errores = [];
  const porSector = new Map();
  for (const carpeta of carpetas) {
    const archivo = path.join(dirSectores, carpeta, "sector.json");
    if (!existsSync(archivo)) {
      errores.push(`sectores/${carpeta}/: falta sector.json (todo sector debe declarar su paquete, ver sectores/sector.schema.json)`);
      continue;
    }
    const lectura = leerSectorJson(archivo);
    if (lectura.error) {
      errores.push(`sectores/${carpeta}/sector.json: ${lectura.error}`);
      continue;
    }
    const datos = lectura.datos;
    errores.push(...validarSector(datos, carpeta, raiz, carpetas));
    const rutas = datos?.stack?.rutas_codigo;
    if (Array.isArray(rutas)) porSector.set(carpeta, rutas.filter(rutaValida));
  }

  // Dos sectores no pueden declarar la misma ruta ni una dentro de la otra: el código tendría dos dueños
  const ids = [...porSector.keys()];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      for (const a of porSector.get(ids[i])) {
        for (const b of porSector.get(ids[j])) {
          if (seContienen(a, b))
            errores.push(`sectores/${ids[i]}/sector.json · campo "stack.rutas_codigo": la ruta "${a}" se solapa con "${b}" del sector "${ids[j]}"; cada ruta debe tener un solo dueño`);
        }
      }
    }
  }
  return { errores, sectores: carpetas };
}

function main() {
  const raiz = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const { errores, sectores } = validarSectores(raiz);
  if (errores === null) {
    console.error(`No existe la carpeta sectores/ en ${raiz}.`);
    process.exit(2);
  }
  if (errores.length === 0) {
    console.log(`sector.json OK: ${sectores.length} sector(es) válidos (${sectores.join(", ")}).`);
    return;
  }
  console.error(`${errores.length} error(es) en los paquetes de sector:`);
  for (const e of errores) console.error(`  - ${e}`);
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
