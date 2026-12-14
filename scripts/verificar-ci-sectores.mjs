#!/usr/bin/env node
/**
 * Verifica que la CI cubra a cada sector (BASE-010 R2, AC2; «verificar-filtros» del plan, fase 2).
 *
 *   node scripts/verificar-ci-sectores.mjs            # revisa el repo que contiene este script
 *   node scripts/verificar-ci-sectores.mjs <carpeta>  # revisa otra raíz (pruebas)
 *
 * Por cada sector con `estado` distinto de `en-construccion` comprueba:
 *   1. Cada job de `stack.ci` que esté en ci.yml tiene filtro por rutas: su `if` usa una salida del job
 *      `cambios`, y el filtro de esa salida (.github/filtros-sectores.yml) cubre TODAS las `rutas_codigo`,
 *      el lockfile del sector y el propio workflow.
 *   2. El directorio del lockfile tiene su entrada en .github/dependabot.yml con el ecosistema de
 *      `stack.gestor` (npm o uv); si ese directorio trae un Dockerfile, también la entrada `docker`.
 * Y de la CI en general:
 *   3. `cambios` usa los filtros de la RAMA BASE (no los del PR) y declara como salida cada filtro que algún
 *      job usa. Todo `if` con filtro cumple una gramática estricta (solo `== 'true'` unidos con `||`), el job
 *      tiene `needs: cambios`, y cada filtro usado incluye ci.yml, filtros-sectores.yml y los archivos externos
 *      que leen sus pruebas (ARCHIVOS_EXTERNOS).
 *   4. `cambios` y `secretos` no tienen `if`; `controles-repo` solo el del cron.
 *   5. `ci-ok` (el único check obligatorio) lista en `needs` todos los jobs del workflow.
 *
 * Este verificador y sus pruebas corren dentro del PR, así que un PR podría debilitarlos: solo CODEOWNERS y la
 * protección de rama (sobre .github/**, scripts/** y .gitlab-ci.yml) lo impiden. Ver plan.md.
 *
 * Los jobs de otros workflows (motor-imagen.yml, agro-imagen.yml) usan su propio `paths:` nativo y no se
 * revisan aquí; solo se valida que existan (validar-sectores.mjs).
 *
 * Sin dependencias: lee los YAML con analizadores mínimos y estrictos (solo el formato que usa el repo; lo
 * que no entienden lo reportan como error en vez de darlo por bueno). Un patrón con `!` o con comodines
 * distintos de un `/**` final se rechaza, porque no se puede asegurar qué cubre.
 *
 * Salida: 0 = todo cubierto · 1 = hay errores · 2 = falta ci.yml, filtros-sectores.yml, dependabot.yml o sectores/.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerSectorJson } from "./validar-sectores.mjs";

const GESTOR_A_ECOSISTEMA = { npm: "npm", uv: "uv" };
const RUTA_FILTROS = ".github/filtros-sectores.yml";
const RE_SALIDA = /needs\.cambios\.outputs\.([A-Za-z0-9_-]+)/g;

/** Lee `.github/filtros-sectores.yml`: { filtros: Map<nombre, patrones[]>, errores }. */
export function leerFiltros(texto) {
  const filtros = new Map();
  const errores = [];
  let actual = null;
  texto.split("\n").forEach((linea, i) => {
    const n = i + 1;
    if (linea.trim() === "" || linea.trimStart().startsWith("#")) return;
    const cabecera = /^([a-z][a-z0-9-]*):\s*$/.exec(linea);
    if (cabecera) {
      if (filtros.has(cabecera[1])) errores.push(`${RUTA_FILTROS}:${n}: el filtro "${cabecera[1]}" está repetido`);
      actual = [];
      filtros.set(cabecera[1], actual);
      return;
    }
    const patron = /^ {2}- (["'])(.+)\1\s*$/.exec(linea);
    if (patron && actual) {
      const p = patron[2];
      const valido = !p.startsWith("!") && !p.startsWith("/") && !p.includes("..") && !/\*/.test(p.replace(/\/\*\*$/, ""));
      if (!valido) errores.push(`${RUTA_FILTROS}:${n}: patrón "${p}" no soportado (usa rutas relativas literales o con "/**" al final; sin "!" ni otros comodines)`);
      else actual.push(p);
      return;
    }
    errores.push(`${RUTA_FILTROS}:${n}: línea no soportada (formato: «nombre:» y debajo «  - "patrón"»)`);
  });
  return { filtros, errores };
}

/** ¿El patrón (`ruta`, o `carpeta/**`) cubre la ruta (archivo o carpeta) por completo? */
export function cubre(patron, ruta) {
  if (patron === ruta) return true;
  if (!patron.endsWith("/**")) return false;
  const base = patron.slice(0, -3);
  return ruta === base || ruta.startsWith(`${base}/`);
}

/** Divide la sección `jobs:` de un workflow en { id → líneas del bloque }. */
export function leerJobs(texto) {
  const jobs = new Map();
  let dentro = false;
  let actual = null;
  for (const linea of texto.split("\n")) {
    if (/^jobs:\s*$/.test(linea)) {
      dentro = true;
      continue;
    }
    if (!dentro) continue;
    if (/^\S/.test(linea) && !linea.startsWith("#")) break; // otra clave de primer nivel
    const cabecera = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(linea);
    if (cabecera) {
      actual = [];
      jobs.set(cabecera[1], actual);
    } else if (actual) actual.push(linea);
  }
  return jobs;
}

/** Condición `if:` del job (clave a 4 espacios; los `if` de los pasos van más adentro) o null. */
const condicionDelJob = (bloque) => {
  const linea = bloque.find((l) => /^ {4}if:/.test(l));
  return linea ? linea.replace(/^ {4}if:\s*/, "") : null;
};

const TERMINO = "needs\\.cambios\\.outputs\\.[A-Za-z0-9_-]+ == 'true'";
const TERMINOS = `${TERMINO}(?: \\|\\| ${TERMINO})*`;
const RE_CONDICION = new RegExp(`^(?:github\\.event_name != 'schedule' && \\((${TERMINOS})\\)|(${TERMINOS}))$`);
export const CONDICION_SCHEDULE = "github.event_name != 'schedule'";

/**
 * Lee la condición de un job con filtro. Gramática admitida (una sola línea):
 *   needs.cambios.outputs.X == 'true' [|| needs.cambios.outputs.Y == 'true' ...]
 *   github.event_name != 'schedule' && ( <lo anterior> )
 * Todo lo demás (`!=`, `== 'false'`, `&&` entre salidas, `if` multilínea, comentarios) se rechaza: con una
 * condición que no se entiende no se puede asegurar cuándo corre el job. Devuelve { salidas } o { error }.
 */
export function leerCondicion(condicion) {
  const m = RE_CONDICION.exec(condicion.trim());
  if (!m) return { error: "condición no soportada; usa solo \"needs.cambios.outputs.<filtro> == 'true'\" unidos con \"||\" (opcionalmente dentro de \"github.event_name != 'schedule' && (...)\"), en una sola línea" };
  return { salidas: [...new Set([...(m[1] ?? m[2]).matchAll(RE_SALIDA)].map((x) => x[1]))] };
}

/** `needs` del job (en una línea: `x` o `[x, y]`). */
const needsDelJob = (bloque) => {
  const linea = bloque.find((l) => /^ {4}needs:/.test(l));
  if (!linea) return [];
  const valor = linea.replace(/^ {4}needs:\s*/, "").trim();
  return (valor.startsWith("[") ? valor.replace(/^\[|\]$/g, "") : valor).split(",").map((s) => s.trim()).filter(Boolean);
};

/**
 * Archivos que están FUERA de la carpeta de un sector pero que leen sus pruebas: el filtro debe incluirlos
 * o un cambio ahí no correría esas pruebas. Se declara a mano (no se puede deducir del código): al agregar
 * una prueba que lea un archivo externo, agrégalo aquí y al filtro. Solo se exige si el filtro existe.
 */
export const ARCHIVOS_EXTERNOS = {
  seguros: [".gitlab-ci.yml", ".github/workflows/ci.yml", ".github/workflows/motor-imagen.yml", ".github/workflows/agro-imagen.yml", "apps/sitio/Dockerfile", "deploy/agro/docker-compose.yml", "deploy/agro/actualizar-ips-cloudflare.sh", "deploy/agro/pruebas/caddy-origen.sh"], // motor/tests/test_despliegue.py (ERR-011: Dockerfile del sitio y Caddy de agro; todo Dockerfile se revisa abajo)
  sitio: ["deploy/agro/Caddyfile"], // apps/sitio/lib/agro/solo-agro.test.ts
};

const CARPETAS_AJENAS = new Set([".git", "node_modules", ".venv", "venv", ".next", "dist", "__pycache__"]);
const NOMBRE_DE_DOCKERFILE = /^(dockerfile([.-].*)?|.*\.dockerfile|containerfile([.-].*)?|.*\.containerfile)$/i;

/** Rutas (con `/`, relativas a la raíz) de todo Dockerfile o Containerfile del repo, sin distinguir mayúsculas. */
export function dockerfilesDelRepo(raiz, carpeta = "") {
  const rutas = [];
  for (const entrada of readdirSync(path.join(raiz, carpeta), { withFileTypes: true })) {
    const relativa = carpeta ? `${carpeta}/${entrada.name}` : entrada.name;
    if (entrada.isDirectory()) {
      if (!CARPETAS_AJENAS.has(entrada.name)) rutas.push(...dockerfilesDelRepo(raiz, relativa));
    } else if (NOMBRE_DE_DOCKERFILE.test(entrada.name)) rutas.push(relativa);
  }
  return rutas.sort();
}

/** Claves de `outputs:` del job. */
const salidasDelJob = (bloque) => {
  const salidas = [];
  let dentro = false;
  for (const l of bloque) {
    if (/^ {4}outputs:\s*$/.test(l)) {
      dentro = true;
      continue;
    }
    if (!dentro) continue;
    const clave = /^ {6}([A-Za-z0-9_-]+):/.exec(l);
    if (clave) salidas.push(clave[1]);
    else if (/^ {0,4}\S/.test(l)) break;
  }
  return salidas;
};

/** Entradas de dependabot.yml: [{ ecosistema, directorio, directories }]. */
export function leerDependabot(texto) {
  const entradas = [];
  let actual = null;
  for (const linea of texto.split("\n")) {
    const eco = /^\s*-\s*package-ecosystem:\s*["']?([\w-]+)["']?\s*(#.*)?$/.exec(linea);
    if (eco) {
      actual = { ecosistema: eco[1], directorio: null, directories: false };
      entradas.push(actual);
      continue;
    }
    if (!actual) continue;
    const dir = /^\s+directory:\s*["']?([^"'\s#]+)["']?\s*(#.*)?$/.exec(linea);
    if (dir) actual.directorio = dir[1].length > 1 ? dir[1].replace(/\/$/, "") : dir[1];
    else if (/^\s+directories:/.test(linea)) actual.directories = true;
  }
  return entradas;
}

/** Revisa la CI de una raíz. Devuelve { errores, sectores } o { faltantes } si falta un archivo base. */
export function verificarCi(raiz) {
  const archivos = {
    ci: path.join(raiz, ".github", "workflows", "ci.yml"),
    filtros: path.join(raiz, RUTA_FILTROS),
    dependabot: path.join(raiz, ".github", "dependabot.yml"),
  };
  const faltantes = Object.values(archivos).filter((a) => !existsSync(a)).map((a) => path.relative(raiz, a));
  const dirSectores = path.join(raiz, "sectores");
  if (!existsSync(dirSectores) || !statSync(dirSectores).isDirectory()) faltantes.push("sectores/");
  if (faltantes.length > 0) return { faltantes };

  const errores = [];
  const textoCi = readFileSync(archivos.ci, "utf8");
  const jobs = leerJobs(textoCi);
  const { filtros, errores: erroresFiltros } = leerFiltros(readFileSync(archivos.filtros, "utf8"));
  errores.push(...erroresFiltros);
  const dependabot = leerDependabot(readFileSync(archivos.dependabot, "utf8"));
  for (const e of dependabot) {
    if (e.directories) errores.push(`.github/dependabot.yml: la entrada "${e.ecosistema}" usa "directories"; usa una entrada con "directory" por carpeta (el verificador no entiende listas)`);
  }

  // 3. job `cambios` y salidas
  const cambios = jobs.get("cambios");
  let salidasCambios = [];
  if (!cambios) errores.push(".github/workflows/ci.yml: falta el job \"cambios\" (calcula qué sectores cambiaron)");
  else {
    // En un PR los filtros deben salir de la rama base (copia en filtros-base.yml), no de los del PR:
    // si no, un PR podría editar su propio filtro y saltarse sus jobs.
    if (!cambios.some((l) => /^\s+filters:\s*filtros-base\.yml\s*$/.test(l)))
      errores.push('.github/workflows/ci.yml · job "cambios": paths-filter debe usar "filters: filtros-base.yml" (copia de los filtros de la rama base), no los del PR');
    if (!cambios.some((l) => l.includes('git show "origin/${BASE_REF}:.github/filtros-sectores.yml"')))
      errores.push('.github/workflows/ci.yml · job "cambios": falta traer los filtros de la rama base con git show "origin/${BASE_REF}:.github/filtros-sectores.yml"');
    salidasCambios = salidasDelJob(cambios);
  }

  // Los jobs que no dependen de filtro no pueden tener `if` (o solo el del cron): un `if` ahí los saltaría.
  const SIN_IF = { cambios: null, secretos: null, "controles-repo": CONDICION_SCHEDULE };
  for (const [id, permitida] of Object.entries(SIN_IF)) {
    const bloque = jobs.get(id);
    if (!bloque) {
      errores.push(`.github/workflows/ci.yml: falta el job "${id}"`);
      continue;
    }
    const condicion = condicionDelJob(bloque);
    if (condicion !== null && condicion.trim() !== permitida)
      errores.push(`.github/workflows/ci.yml · job "${id}": ${permitida ? `solo puede tener "if: ${permitida}"` : 'no puede tener "if"'} (correría o no según una condición ajena al filtro)`);
  }

  // Todo job con `if` que usa el job `cambios`: condición en la gramática admitida, `needs: cambios`, filtro
  // existente y declarado en outputs, y cada filtro incluye ci.yml y el archivo de filtros (un cambio en
  // ellos debe correr el job) y los archivos externos que leen sus pruebas.
  const salidasPorJob = new Map();
  for (const [id, bloque] of jobs) {
    if (id in SIN_IF || id === "ci-ok") continue;
    const condicion = condicionDelJob(bloque);
    if (condicion === null) continue;
    const donde = `.github/workflows/ci.yml · job "${id}"`;
    if (condicion.trim() === CONDICION_SCHEDULE) continue;
    const lectura = leerCondicion(condicion);
    if (lectura.error) {
      errores.push(`${donde}: ${lectura.error}`);
      continue;
    }
    salidasPorJob.set(id, lectura.salidas);
    if (!needsDelJob(bloque).includes("cambios")) errores.push(`${donde}: usa needs.cambios.outputs pero no tiene "needs: cambios"`);
    for (const nombre of lectura.salidas) {
      if (!filtros.has(nombre)) {
        errores.push(`${donde}: usa el filtro "${nombre}", que no existe en ${RUTA_FILTROS}`);
        continue;
      }
      if (cambios && !salidasCambios.includes(nombre)) errores.push(`${donde}: usa el filtro "${nombre}", que el job "cambios" no declara en outputs`);
      for (const obligatoria of [".github/workflows/ci.yml", RUTA_FILTROS, ...(ARCHIVOS_EXTERNOS[nombre] ?? [])]) {
        if (!filtros.get(nombre).some((p) => cubre(p, obligatoria)))
          errores.push(`${RUTA_FILTROS}: el filtro "${nombre}" no cubre "${obligatoria}" (un cambio ahí no correría los jobs que lo usan)`);
      }
    }
  }

  // ERR-011: motor/tests/test_despliegue.py descubre y revisa TODO Dockerfile del repo; el filtro `seguros` (el
  // del job `motor`) debe cubrirlos, o un PR que solo toque uno nuevo no correría esa prueba.
  if (filtros.has("seguros")) {
    for (const dockerfile of dockerfilesDelRepo(raiz)) {
      if (!filtros.get("seguros").some((p) => cubre(p, dockerfile)))
        errores.push(`${RUTA_FILTROS}: el filtro "seguros" no cubre "${dockerfile}" (un Dockerfile que revisa motor/tests/test_despliegue.py: un cambio ahí no correría la prueba)`);
    }
  }

  // 4. `ci-ok` cubre todos los jobs
  const ciOk = jobs.get("ci-ok");
  if (!ciOk) errores.push(".github/workflows/ci.yml: falta el job \"ci-ok\" (único check obligatorio)");
  else {
    if (condicionDelJob(ciOk) !== "always()") errores.push('.github/workflows/ci.yml · job "ci-ok": debe tener "if: always()" para correr aunque otros fallen u omitan');
    const needs = /^ {4}needs:\s*\[(.*)\]\s*$/.exec(ciOk.find((l) => /^ {4}needs:/.test(l)) ?? "");
    if (!needs) errores.push('.github/workflows/ci.yml · job "ci-ok": "needs" debe ser una lista en una línea: needs: [a, b]');
    else {
      const lista = needs[1].split(",").map((s) => s.trim());
      for (const id of jobs.keys()) {
        if (id !== "ci-ok" && !lista.includes(id)) errores.push(`.github/workflows/ci.yml · job "ci-ok": falta "${id}" en needs; un job que no está ahí puede fallar sin bloquear el PR`);
      }
    }
  }

  // 1 y 2. cada sector
  const carpetas = readdirSync(dirSectores, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort();
  const revisados = [];
  for (const carpeta of carpetas) {
    const archivo = path.join(dirSectores, carpeta, "sector.json");
    if (!existsSync(archivo)) continue; // validar-sectores.mjs ya reporta la falta
    const { datos } = leerSectorJson(archivo);
    const stack = datos?.stack;
    if (!stack || typeof stack !== "object" || datos.estado === "en-construccion") continue;
    revisados.push(carpeta);
    const err = (msg) => errores.push(`sectores/${carpeta}/sector.json: ${msg}`);

    const rutas = [...(Array.isArray(stack.rutas_codigo) ? stack.rutas_codigo : []), ...(typeof stack.lockfile === "string" ? [stack.lockfile] : [])];
    const entradasCi = (Array.isArray(stack.ci) ? stack.ci : stack.ci ? [stack.ci] : []).filter((c) => c?.workflow === "ci.yml");
    for (const { job } of entradasCi) {
      const bloque = jobs.get(job);
      if (!bloque) continue; // validar-sectores.mjs ya reporta que el job no existe
      const nombres = salidasPorJob.get(job);
      if (!nombres) {
        // sin `if`, o con un `if` ya reportado arriba como no soportado
        if (condicionDelJob(bloque) === null || condicionDelJob(bloque).trim() === CONDICION_SCHEDULE)
          err(`el job "${job}" de ci.yml no tiene filtro por rutas: su "if" debe usar needs.cambios.outputs.<filtro> (BASE-010 R2)`);
        continue;
      }
      const patrones = nombres.flatMap((n) => filtros.get(n) ?? []);
      for (const ruta of [...rutas, ".github/workflows/ci.yml"]) {
        if (!patrones.some((p) => cubre(p, ruta)))
          err(`el filtro del job "${job}" (${nombres.join(" o ")}) no cubre "${ruta}": un cambio ahí no correría el job`);
      }
    }

    // Dependabot: lockfile y Dockerfile del mismo directorio
    if (typeof stack.lockfile === "string") {
      const dir = path.posix.dirname(stack.lockfile);
      const directorio = dir === "." ? "/" : `/${dir}`;
      const ecosistema = GESTOR_A_ECOSISTEMA[stack.gestor];
      if (!ecosistema) err(`stack.gestor "${stack.gestor}" no está soportado por el verificador (usa: ${Object.keys(GESTOR_A_ECOSISTEMA).join(", ")}) o agrégalo aquí y a dependabot.yml`);
      else if (!dependabot.some((e) => e.ecosistema === ecosistema && e.directorio === directorio))
        err(`falta en .github/dependabot.yml la entrada "${ecosistema}" con directory "${directorio}" (lockfile ${stack.lockfile})`);
      if (existsSync(path.join(raiz, dir, "Dockerfile")) && !dependabot.some((e) => e.ecosistema === "docker" && e.directorio === directorio))
        err(`falta en .github/dependabot.yml la entrada "docker" con directory "${directorio}" (hay un Dockerfile ahí)`);
    }
  }
  return { errores: [...new Set(errores)], sectores: revisados };
}

function main() {
  const raiz = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const resultado = verificarCi(raiz);
  if (resultado.faltantes) {
    console.error(`Faltan archivos para verificar la CI en ${raiz}: ${resultado.faltantes.join(", ")}`);
    process.exit(2);
  }
  if (resultado.errores.length === 0) {
    console.log(`CI por sector OK: ${resultado.sectores.length} sector(es) con filtro, lockfile y Dependabot (${resultado.sectores.join(", ")}).`);
    return;
  }
  console.error(`${resultado.errores.length} error(es) en la CI por sector (BASE-010 R2):`);
  for (const e of resultado.errores) console.error(`  - ${e}`);
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
