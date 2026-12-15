/**
 * Lee el árbol de `node_modules` de un paquete ya armado (lo comparten `empaquetar-cpanel.mjs` y
 * `verificar-paquete.mjs`). BASE-003: Hostinger corre `npm install` antes de arrancar; si el `package.json`
 * del paquete no declara lo que hay en `node_modules`, npm lo borra como «paquetes sobrantes» y el sitio
 * da 503 con `Cannot find module 'next'`. Por eso `dependencies` y `package-lock.json` deben describir
 * exactamente este árbol, y el lock solo puede apuntar al registro público de npm con su integridad.
 */
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** semver, si el proyecto lo trae (llega por dependencias de desarrollo). Sin él solo se exige el formato. */
let semver = null;
try {
  const m = await import("semver");
  semver = m.default ?? m;
} catch {
  semver = null;
}

/** Campos que puede tener una entrada del lock del paquete; cualquier otro (link, inBundle, hasInstallScript...) se rechaza. */
export const CAMPOS_LOCK_PERMITIDOS = new Set(["version", "resolved", "integrity", "license", "dependencies", "optionalDependencies"]);
export const CAMPOS_LOCK_RAIZ_PERMITIDOS = new Set(["name", "version", "dependencies", "engines"]);
export const CAMPOS_LOCK_SUPERIOR_PERMITIDOS = new Set(["name", "version", "lockfileVersion", "requires", "packages"]);
export const RE_INTEGRITY = /^sha512-[A-Za-z0-9+/]{86}==$/;

/**
 * Paquetes con script de instalación o compilación nativa que se aceptan, cada uno con su justificación.
 * Revisados: sharp 0.35.x no define preinstall, install ni postinstall (descarga nada al instalar: sus
 * binarios son paquetes opcionales `@img/sharp-*`), así que no hay excepciones.
 */
export const EXCEPCIONES_INSTALACION = new Map();

/** Nombre del paquete a partir de la ruta del lock (`node_modules/a/node_modules/@x/y` → `@x/y`). */
export const nombreDeClave = (clave) => clave.slice(clave.lastIndexOf("node_modules/") + "node_modules/".length);

/** URL exacta del tarball en el registro público para ese nombre y versión. */
export function resolvedEsperado(nombre, version) {
  const base = nombre.startsWith("@") ? nombre.split("/")[1] : nombre;
  return `https://registry.npmjs.org/${nombre}/-/${base}-${version}.tgz`;
}

/** Problemas de una entrada del lock de un paquete (campos permitidos, resolved del registro, integrity). */
export function errorDeEntradaLock(clave, entrada) {
  const errores = [];
  if (entrada === null || typeof entrada !== "object") return [`${clave}: entrada inválida`];
  for (const campo of Object.keys(entrada)) {
    if (!CAMPOS_LOCK_PERMITIDOS.has(campo)) errores.push(`${clave}: campo "${campo}" no permitido en el lock del paquete (permitidos: ${[...CAMPOS_LOCK_PERMITIDOS].join(", ")})`);
  }
  const nombre = nombreDeClave(clave);
  const esperado = resolvedEsperado(nombre, String(entrada.version));
  if (entrada.resolved !== esperado) errores.push(`${clave}: resolved ${JSON.stringify(entrada.resolved)} debe ser ${esperado} (solo el registro público de npm, con el nombre y la versión de la entrada)`);
  if (typeof entrada.integrity !== "string" || !RE_INTEGRITY.test(entrada.integrity)) errores.push(`${clave}: integrity inválida (se espera sha512-<86 caracteres base64>==)`);
  return errores;
}

/**
 * Revisa un rango de dependencia del lock: nada de git, file:, http, npm:, link: ni workspace:, y la versión
 * instalada debe satisfacerlo (con semver; sin él solo se exige el formato). Devuelve un mensaje o null.
 */
export function errorDeRango(rango, version) {
  if (typeof rango !== "string") return "el rango no es texto";
  if (/^(git|file:|http|npm:|link:|workspace:)/i.test(rango.trim())) return `el rango ${JSON.stringify(rango)} apunta fuera del registro`;
  if (semver) {
    if (semver.validRange(rango) === null) return `el rango ${JSON.stringify(rango)} no es un rango semver válido`;
    if (!semver.satisfies(version, rango, { includePrerelease: true })) return `la versión instalada ${version} no satisface ${JSON.stringify(rango)}`;
  } else if (!/^[\w\s.^~<>=|*+-]+$/.test(rango)) return `el rango ${JSON.stringify(rango)} no tiene formato de versión`;
  return null;
}

/**
 * Devuelve { paquetes, ilegibles, nombres, instalacion }:
 *  - paquetes: Map «ruta de lock» → { name, version } de cada paquete instalado, a cualquier profundidad
 *    (p. ej. `node_modules/sharp/node_modules/semver`). Los de ámbito (`@next/env`) cuentan como uno.
 *  - ilegibles: rutas sin package.json legible con version.
 *  - nombres: paquetes cuyo `name` no coincide con su carpeta (una carpeta con otro paquete dentro).
 *  - instalacion: paquetes con preinstall/install/postinstall, binding.gyp o gypfile y sin excepción.
 * No sigue enlaces simbólicos.
 */
export function leerArbol(raizPaquete) {
  const paquetes = new Map();
  const ilegibles = [];
  const nombres = [];
  const instalacion = [];
  const visitar = (nodeModules, prefijo) => {
    if (!existsSync(nodeModules) || !lstatSync(nodeModules).isDirectory()) return;
    for (const entrada of readdirSync(nodeModules, { withFileTypes: true })) {
      if (entrada.name.startsWith(".") || !entrada.isDirectory()) continue;
      const nombresDeCarpeta = entrada.name.startsWith("@")
        ? readdirSync(path.join(nodeModules, entrada.name), { withFileTypes: true })
            .filter((e) => e.isDirectory() && !e.name.startsWith("."))
            .map((e) => `${entrada.name}/${e.name}`)
        : [entrada.name];
      for (const nombre of nombresDeCarpeta) {
        const dir = path.join(nodeModules, nombre);
        const clave = `${prefijo}node_modules/${nombre}`;
        try {
          const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
          if (typeof pkg.version !== "string") throw new Error("sin version");
          paquetes.set(clave, { name: nombre, version: pkg.version });
          if (pkg.name !== nombre) nombres.push(`${clave}: su package.json dice ${JSON.stringify(pkg.name)}`);
          const scripts = pkg.scripts && typeof pkg.scripts === "object" ? pkg.scripts : {};
          const motivos = ["preinstall", "install", "postinstall"].filter((s) => s in scripts);
          if (pkg.gypfile) motivos.push("gypfile");
          if (existsSync(path.join(dir, "binding.gyp"))) motivos.push("binding.gyp");
          if (motivos.length > 0 && !EXCEPCIONES_INSTALACION.has(nombre)) instalacion.push(`${clave}: ${motivos.join(", ")}`);
        } catch {
          ilegibles.push(clave);
        }
        visitar(path.join(dir, "node_modules"), `${clave}/`);
      }
    }
  };
  visitar(path.join(raizPaquete, "node_modules"), "");
  return { paquetes, ilegibles, nombres, instalacion };
}

/**
 * Ruta del paquete que satisface `dep` para el paquete en `clave`, con la regla de Node: primero su propio
 * `node_modules`, luego el de cada ancestro, hasta el de la raíz. null si no está instalado.
 */
export function resolverDependencia(clave, dep, paquetes) {
  let actual = clave;
  for (;;) {
    const candidata = `${actual}/node_modules/${dep}`;
    if (paquetes.has(candidata)) return candidata;
    const i = actual.lastIndexOf("/node_modules/");
    if (i === -1) break;
    actual = actual.slice(0, i);
  }
  return paquetes.has(`node_modules/${dep}`) ? `node_modules/${dep}` : null;
}

/**
 * Candidatas del lock del proyecto para `nombre@versión`: { entradas, resolveds }. Hay más de un `resolved`
 * distinto cuando el lock tiene entradas ambiguas (mismo nombre y versión desde orígenes distintos).
 */
export function candidatasDelProyecto(lockProyecto) {
  const porNombreYVersion = new Map();
  for (const [clave, entrada] of Object.entries(lockProyecto.packages ?? {})) {
    if (!clave.includes("node_modules/") || !entrada.version) continue;
    const id = `${nombreDeClave(clave)}@${entrada.version}`;
    if (!porNombreYVersion.has(id)) porNombreYVersion.set(id, []);
    porNombreYVersion.get(id).push(entrada);
  }
  return porNombreYVersion;
}

/** `resolved` distintos entre las candidatas (las que no tienen, p. ej. las inBundle, no cuentan). */
export const resolvedsDistintos = (entradas) => [...new Set(entradas.map((e) => e.resolved).filter(Boolean))];

/**
 * Arma el `package-lock.json` (lockfileVersion 3) del paquete a partir del árbol instalado y del lock del
 * proyecto, que es de donde salen `resolved` e `integrity` (el `package.json` instalado no los trae).
 *
 * Por qué a mano y no con `npm install --package-lock-only`: esa orden resuelve contra el registro (sin red
 * falla) y, al leer las dependencias de cada paquete, añadiría al lock cientos de paquetes que el standalone
 * podó a propósito (postcss, caniuse-lite, el resto de @next/swc-*...). Entonces `npm install` en Hostinger
 * los descargaría y el paquete ya no sería el que se verificó. Aquí cada entrada lleva solo versión, URL e
 * integridad y, de sus dependencias, solo las que están instaladas: el árbol ideal de npm es igual al
 * instalado y no hay nada que agregar ni quitar. Tampoco lleva `os`/`cpu`/`libc` (sharp trae las variantes
 * musl y wasm32) ni banderas `dev`/`optional`/`peer`, que serían falsas aquí.
 *
 * Devuelve { lock, faltan, ambiguas, invalidas }: `faltan` son los paquetes que no están en el lock del
 * proyecto; `ambiguas`, los que tienen varias candidatas con distinto `resolved`; `invalidas`, entradas o
 * rangos que no cumplen las reglas del registro y de los rangos.
 */
export function construirLock(paquetes, lockProyecto, raiz) {
  const origen = lockProyecto.packages ?? {};
  const candidatas = candidatasDelProyecto(lockProyecto);
  const faltan = [];
  const ambiguas = [];
  const invalidas = [];
  const packages = {
    "": {
      name: raiz.name,
      version: raiz.version,
      dependencies: dependenciasDePrimerNivel(paquetes),
      engines: raiz.engines,
    },
  };
  for (const [clave, { name, version }] of [...paquetes].sort(([a], [b]) => a.localeCompare(b))) {
    const todas = candidatas.get(`${name}@${version}`) ?? [];
    const origenes = resolvedsDistintos(todas);
    if (origenes.length > 1) {
      ambiguas.push(`${clave}@${version}: ${origenes.join(" | ")}`);
      continue;
    }
    // Las entradas empaquetadas dentro de otro paquete (inBundle) no traen `resolved`: no son candidatas.
    const entrada = origen[clave]?.resolved && origen[clave]?.version === version ? origen[clave] : todas.find((e) => e.resolved);
    if (!entrada?.resolved || !entrada?.integrity) {
      faltan.push(`${clave}@${version}`);
      continue;
    }
    packages[clave] = { version, resolved: entrada.resolved, integrity: entrada.integrity };
    if (entrada.license) packages[clave].license = entrada.license;
    // Solo las dependencias que SÍ están instaladas. Si un paquete anidado (sharp/node_modules/semver) no
    // fuera alcanzable desde su padre, npm lo daría por sobrante y lo borraría; las que el standalone podó
    // se omiten para que npm no las descargue.
    for (const campo of ["dependencies", "optionalDependencies"]) {
      const presentes = {};
      for (const [dep, rango] of Object.entries(entrada[campo] ?? {})) {
        const destino = resolverDependencia(clave, dep, paquetes);
        if (destino === null) continue;
        const problema = errorDeRango(rango, paquetes.get(destino).version);
        if (problema) invalidas.push(`${clave}: ${campo} "${dep}": ${problema}`);
        else presentes[dep] = rango;
      }
      if (Object.keys(presentes).length > 0) packages[clave][campo] = presentes;
    }
    invalidas.push(...errorDeEntradaLock(clave, packages[clave]));
  }
  return { lock: { name: raiz.name, version: raiz.version, lockfileVersion: 3, requires: true, packages }, faltan, ambiguas, invalidas };
}

/** Dependencias de primer nivel: { nombre: versión exacta }, ordenado. */
export function dependenciasDePrimerNivel(paquetes) {
  const deps = {};
  for (const [clave, { name, version }] of [...paquetes].sort(([a], [b]) => a.localeCompare(b))) {
    if (clave === `node_modules/${name}`) deps[name] = version;
  }
  return deps;
}

/** Rutas (con `/`) de todos los archivos de la carpeta, ordenadas por bytes. No sigue enlaces. */
export function listarArchivos(raiz) {
  const rutas = [];
  const visitar = (relativa) => {
    for (const e of readdirSync(path.join(raiz, relativa), { withFileTypes: true })) {
      const rel = relativa ? `${relativa}/${e.name}` : e.name;
      if (e.isDirectory()) visitar(rel);
      else if (e.isFile()) rutas.push(rel);
    }
  };
  visitar("");
  return rutas.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

const sha256 = (archivo) => createHash("sha256").update(readFileSync(archivo)).digest("hex");

/** Manifiesto «sha256  ruta» (como `sha256sum`) de todos los archivos del paquete. */
export function generarManifiesto(raiz) {
  return listarArchivos(raiz).map((rel) => `${sha256(path.join(raiz, rel))}  ${rel}\n`).join("");
}

/** Compara el paquete con un manifiesto, archivo por archivo. Devuelve los problemas. */
export function compararManifiesto(raiz, texto) {
  const errores = [];
  const esperado = new Map();
  for (const linea of texto.split("\n")) {
    if (linea === "") continue;
    const m = /^([0-9a-f]{64}) {2}(.+)$/.exec(linea);
    if (!m) errores.push(`manifiesto: línea inválida ${JSON.stringify(linea.slice(0, 80))}`);
    else esperado.set(m[2], m[1]);
  }
  const reales = new Set(listarArchivos(raiz));
  for (const rel of reales) {
    if (!esperado.has(rel)) errores.push(`${rel}: no figura en el manifiesto (archivo agregado después del armado)`);
    else if (sha256(path.join(raiz, rel)) !== esperado.get(rel)) errores.push(`${rel}: su sha256 no coincide con el manifiesto (archivo modificado)`);
  }
  for (const rel of esperado.keys()) {
    if (!reales.has(rel)) errores.push(`${rel}: figura en el manifiesto y no está en el paquete`);
  }
  return errores;
}
