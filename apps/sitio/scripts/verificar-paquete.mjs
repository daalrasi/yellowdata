#!/usr/bin/env node
/**
 * Prueba automática del paquete que se sube a la Web App de Hostinger (BASE-003 T7, AC4, R3, R4, R7).
 *
 *   node scripts/verificar-paquete.mjs [carpeta] [--cualquier-plataforma] [--sin-arranque]
 *       [--lock-proyecto <package-lock.json del proyecto>] [--manifiesto <yellowdata-sitio.manifiesto.txt>]
 *
 *   --lock-proyecto: `resolved` e `integrity` de cada paquete deben ser idénticos a los del lock del proyecto.
 *   --manifiesto: compara archivo por archivo (sha256) con el manifiesto que generó el armado. Es un control
 *   compensatorio: el standalone poda archivos de cada paquete, así que no se recalcula el hash del tarball.
 *   Además, siempre: `resolved` solo del registro público de npm, `integrity` sha512, campos del lock de una
 *   lista cerrada, rangos sin git/file/http, ningún paquete con script de instalación, `.npmrc` exactamente
 *   `ignore-scripts=true`, y nada de enlaces ni carpetas con punto dentro de node_modules.
 *
 * Sobre la carpeta del paquete (por defecto `cpanel/`, la que arma `npm run cpanel`):
 *   1. Estructura: existe `server.js`; `package.json` con `start: node server.js` y sin scripts de
 *      build, install ni postinstall (el hosting no debe compilar); `dependencies` y `package-lock.json`
 *      iguales a node_modules (Hostinger corre `npm install` y borraría lo no declarado); ningún `.env*`, llave
 *      privada ni archivo de credenciales. Lista cerrada en la raíz (server.js, package.json, .next,
 *      node_modules y public); sin .git*, pruebas ni comprimidos; y ningún enlace simbólico absoluto, roto
 *      o que salga de la raíz (los relativos internos se aceptan).
 *   2. Secretos: ningún texto con forma de llave (OpenRouter, OpenAI, GitHub, GitLab, AWS, Google, Slack,
 *      llaves privadas PEM).
 *   3. Binarios nativos: solo de Linux x64 (o wasm32), que es el Hostinger. Un paquete armado en macOS trae
 *      `@img/sharp-darwin-arm64` y falla aquí. `--cualquier-plataforma` omite esta revisión (solo para
 *      probar un paquete armado en la máquina local).
 *   4. Arranque: copia el paquete a una carpeta temporal (la prueba no ensucia el paquete), corre en ella
 *      `npm install --offline --no-audit --no-fund --ignore-scripts` (no debe cambiar nada) y la arranca
 *      con un entorno casi vacío (solo PORT, HOSTNAME y NODE_ENV: sin variables del proyecto, como una
 *      Web App recién creada) por `node server.js` y por `npm start`. Comprueba 200 en `/` y en
 *      `/casos/asistente-seguros`, que el chat local responde a «Tuve un siniestro» con la línea de
 *      emergencias primero (AC1), que `/api/chat` responde sin OPENROUTER_API_KEY (R3) y que `/` trae las
 *      cabeceras de seguridad (nosniff, referrer-policy, permissions-policy, X-Frame-Options, HSTS y
 *      `frame-ancestors` en la CSP) y no `x-powered-by` (BASE-003 T12, SEC-005 R2).
 *      `--sin-arranque` hace solo las revisiones 1 a 3.
 *
 * Salida: 0 si todo pasa; 1 con un mensaje por cada problema; 2 si la carpeta no existe.
 * Solo lee el paquete; el arranque ocurre en una copia temporal que se borra al terminar.
 */
import { spawn, spawnSync } from "node:child_process";
import {
  candidatasDelProyecto,
  compararManifiesto,
  dependenciasDePrimerNivel,
  errorDeEntradaLock,
  errorDeRango,
  CAMPOS_LOCK_RAIZ_PERMITIDOS,
  CAMPOS_LOCK_SUPERIOR_PERMITIDOS,
  leerArbol,
  nombreDeClave,
  resolvedsDistintos,
  resolverDependencia,
} from "./arbol-paquete.mjs";
import { closeSync, cpSync, existsSync, lstatSync, mkdtempSync, openSync, readdirSync, readFileSync, readlinkSync, readSync, realpathSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CARPETA_POR_DEFECTO = "cpanel";

/** Los archivos se escanean por bloques de este tamaño, con solape para los patrones que cruzan el corte. */
const BLOQUE_BYTES = 4 * 1024 * 1024;
const SOLAPE_BYTES = 16 * 1024;
const CONTENIDO_NPMRC = "ignore-scripts=true";
const EXTENSIONES_BINARIAS = new Set([".node", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".ico", ".woff", ".woff2", ".ttf", ".otf", ".mp4", ".webm", ".wasm", ".zip", ".gz", ".br", ".pdf"]);

/** Formas de llave conocidas. Ninguna debe aparecer en el paquete. */
export const PATRONES_SECRETO = [
  ["llave de OpenRouter", /sk-or-v1-[A-Za-z0-9]{20,}/],
  ["llave tipo OpenAI/Anthropic", /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ["token de GitHub", /\b(?:ghp|gho|ghs|ghu|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/],
  ["token de GitLab", /\bglpat-[A-Za-z0-9_-]{20,}/],
  ["llave de AWS", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["llave de Google", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["token de Slack", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  // Cubre PKCS8 cifrada («ENCRYPTED PRIVATE KEY») y la llave serializada en JSON o en un literal (con «\n» escrito).
  ["llave privada PEM", /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\s|\\n|\\r)*[A-Za-z0-9+/=]{40,}/],
];

const NOMBRES_PROHIBIDOS = [
  [/^\.env(\..*)?$/i, "archivo de entorno"],
  [/^(id_rsa|id_ed25519|id_ecdsa)$/, "llave SSH"],
  [/\.(pem|key|p12|pfx)$/i, "archivo de llave o certificado"],
  [/^(credentials|\.netrc|service-account.*\.json)$/i, "archivo de credenciales"],
];

/**
 * Lista cerrada: lo único que puede haber en la raíz del paquete. Es lo que produce el armado
 * (`empaquetar-cpanel.mjs`: standalone de Next + .next/static + public). Cualquier otra cosa (.git, .github,
 * openspec, motor, .data, cpanel, salida, un zip...) llegó por error y no se sube.
 */
export const RAIZ_PERMITIDA = new Set(["server.js", "package.json", "package-lock.json", ".npmrc", ".next", "node_modules", "public"]);
/** Dentro del paquete: repositorios, pruebas y comprimidos no son parte del sitio. */
const NOMBRES_AJENOS = [
  [/^\.git(hub|lab|ignore|attributes|modules)?$/i, "carpeta o archivo de git"],
  [/\.test\.[a-z0-9]+$/i, "archivo de pruebas"],
  [/\.(zip|gz|tgz|tar|7z|rar|bz2|xz)$/i, "archivo comprimido"],
];

const SCRIPTS_PROHIBIDOS = ["build", "prebuild", "postbuild", "install", "preinstall", "postinstall", "prepare", "prepublish", "prepack"];

/** Token de sistema operativo o arquitectura en el nombre de un paquete: es un binario por plataforma. */
const PLATAFORMA = /(^|[-_.])(darwin|linux|linuxmusl|musl|win32|android|freebsd|openbsd|netbsd|sunos|aix|openharmony|wasm32|wasi|arm64|arm|x64|ia32|riscv64|ppc64|s390x|loong64)([-_.]|$)/;

// Linux x64 (glibc o musl: sharp instala las dos variantes y elige al ejecutar) o wasm32, que no depende de
// la plataforma. Todo lo demás (darwin, win32, arm64...) es de otra máquina.
const esLinuxX64 = (nombre) => (/linux/.test(nombre) && /x64/.test(nombre)) || /wasm32/.test(nombre);

/** Recorre la carpeta sin seguir enlaces simbólicos. Llama a `visita(rutaRelativa, dirent, rutaAbsoluta)`. */
function recorrer(raiz, visita, relativa = "") {
  for (const entrada of readdirSync(path.join(raiz, relativa), { withFileTypes: true })) {
    const rel = relativa ? `${relativa}/${entrada.name}` : entrada.name;
    visita(rel, entrada, path.join(raiz, rel));
    if (entrada.isDirectory()) recorrer(raiz, visita, rel);
  }
}

/**
 * Enlaces simbólicos: uno absoluto, roto o cuyo `realpath` sale de la raíz del paquete apuntaría a archivos
 * del equipo que lo armó (o del servidor) y se saltaría las revisiones. Los relativos que quedan dentro
 * se aceptan: su destino está dentro de la raíz y se escanea en su sitio como cualquier otro archivo.
 */
export function revisarEnlaces(raiz) {
  const errores = [];
  const real = realpathSync(raiz);
  recorrer(raiz, (rel, entrada, abs) => {
    if (!entrada.isSymbolicLink()) return;
    const destino = readlinkSync(abs);
    if (path.isAbsolute(destino)) return errores.push(`${rel}: enlace simbólico absoluto (${destino}); no debe haber enlaces que apunten fuera del paquete`);
    let resuelto;
    try {
      resuelto = realpathSync(abs);
    } catch {
      return errores.push(`${rel}: enlace simbólico roto (${destino})`);
    }
    if (resuelto !== real && !resuelto.startsWith(real + path.sep))
      errores.push(`${rel}: enlace simbólico que sale del paquete (${destino}); no debe haber enlaces que apunten fuera de él`);
  });
  return errores;
}

/**
 * Hostinger corre `npm install` antes de arrancar. Si `dependencies` no es exactamente lo que hay en
 * `node_modules`, npm borra lo no declarado (en el fallo real desapareció `next` y el sitio dio 503). Aquí:
 * `dependencies` = paquetes de primer nivel de node_modules con su versión exacta, y existe un
 * package-lock.json que describe el mismo árbol (mismas rutas y versiones, ni una más ni una menos).
 */
export function revisarDependencias(raiz, pkg, { lockProyecto = null } = {}) {
  const errores = [];
  const { paquetes, ilegibles, nombres, instalacion } = leerArbol(raiz);
  for (const clave of ilegibles) errores.push(`${clave}: sin package.json legible con version`);
  for (const n of nombres) errores.push(`${n}; el nombre debe coincidir con la carpeta (un paquete con otro nombre dentro de esa ruta)`);
  for (const i of instalacion) errores.push(`${i}: script de instalación o compilación nativa; Hostinger lo ejecutaría con \`npm install\` (agrega una excepción con justificación en EXCEPCIONES_INSTALACION solo si es imprescindible)`);
  const esperadas = dependenciasDePrimerNivel(paquetes);
  const declaradas = pkg.dependencies ?? {};
  for (const [nombre, version] of Object.entries(esperadas)) {
    if (!(nombre in declaradas)) errores.push(`package.json: dependencies no declara "${nombre}" (${version}), que está en node_modules; \`npm install\` lo borraría`);
    else if (declaradas[nombre] !== version) errores.push(`package.json: dependencies "${nombre}" es ${JSON.stringify(declaradas[nombre])} y node_modules trae la versión exacta ${version}`);
  }
  for (const nombre of Object.keys(declaradas)) {
    if (!(nombre in esperadas)) errores.push(`package.json: dependencies declara "${nombre}", que no está en node_modules; \`npm install\` intentaría descargarlo`);
  }

  const rutaLock = path.join(raiz, "package-lock.json");
  if (!existsSync(rutaLock)) return [...errores, "falta package-lock.json (sin él, `npm install` resolvería versiones nuevas y descargaría paquetes)"];
  let lock;
  try {
    lock = JSON.parse(readFileSync(rutaLock, "utf8"));
  } catch {
    return [...errores, "package-lock.json no es JSON válido"];
  }
  if (lock.lockfileVersion !== 3 || typeof lock.packages !== "object" || lock.packages === null) return [...errores, "package-lock.json: se espera lockfileVersion 3 con `packages`"];
  for (const campo of Object.keys(lock)) {
    if (!CAMPOS_LOCK_SUPERIOR_PERMITIDOS.has(campo)) errores.push(`package-lock.json: campo "${campo}" no permitido`);
  }
  const raizLock = lock.packages[""] ?? {};
  for (const campo of Object.keys(raizLock)) {
    if (!CAMPOS_LOCK_RAIZ_PERMITIDOS.has(campo)) errores.push(`package-lock.json: la raíz tiene el campo "${campo}", no permitido`);
  }
  if (JSON.stringify(raizLock.dependencies ?? {}) !== JSON.stringify(declaradas)) errores.push("package-lock.json: las dependencies de la raíz no coinciden con las de package.json");
  const candidatasProyecto = lockProyecto ? candidatasDelProyecto(lockProyecto) : null;
  for (const [clave, { version }] of paquetes) {
    const entrada = lock.packages[clave];
    if (!entrada) {
      errores.push(`package-lock.json: falta ${clave}`);
      continue;
    }
    if (entrada.version !== version) {
      errores.push(`package-lock.json: ${clave} es ${entrada.version} y node_modules trae ${version}`);
      continue;
    }
    // Campos permitidos, `resolved` del registro público de npm con ese nombre y versión, `integrity` sha512.
    errores.push(...errorDeEntradaLock(clave, entrada));
    for (const campo of ["dependencies", "optionalDependencies"]) {
      for (const [dep, rango] of Object.entries(entrada[campo] ?? {})) {
        const destino = resolverDependencia(clave, dep, paquetes);
        if (destino === null) errores.push(`package-lock.json: ${clave} declara ${campo} "${dep}", que no está instalado; \`npm install\` lo descargaría`);
        else {
          const problema = errorDeRango(rango, paquetes.get(destino).version);
          if (problema) errores.push(`package-lock.json: ${clave} ${campo} "${dep}": ${problema}`);
        }
      }
    }
    // Contra el lock del proyecto: resolved e integrity idénticos a los de alguna entrada con ese nombre y versión.
    if (candidatasProyecto) {
      const candidatas = candidatasProyecto.get(`${nombreDeClave(clave)}@${version}`) ?? [];
      if (!candidatas.some((c) => c.resolved === entrada.resolved && c.integrity === entrada.integrity))
        errores.push(`package-lock.json: ${clave}@${version} no coincide con package-lock.json del proyecto (resolved o integrity distintos, o paquete ausente del lock del proyecto)`);
    }
  }
  if (candidatasProyecto) {
    for (const [id, entradas] of candidatasProyecto) {
      const usadas = [...paquetes.values()].some((p) => `${p.name}@${p.version}` === id);
      if (usadas && resolvedsDistintos(entradas).length > 1) errores.push(`package-lock.json del proyecto: ${id} tiene entradas ambiguas (distinto resolved)`);
    }
  }
  for (const clave of Object.keys(lock.packages)) {
    if (clave !== "" && !paquetes.has(clave)) errores.push(`package-lock.json: ${clave} no está en node_modules; \`npm install\` lo descargaría`);
  }
  return errores;
}

/**
 * Simula el despliegue de Hostinger sobre la copia: `npm install --offline` no debe borrar, agregar ni
 * cambiar nada (ni node_modules, ni package.json, ni package-lock.json), y `next` debe seguir ahí.
 * `npm ci` no se prueba: borra node_modules y sin red ni caché no puede reinstalarlo; con el lock
 * coherente (mismas versiones, resolved e integrity) instala el mismo árbol desde el registro.
 */
export function probarInstalacion(carpeta) {
  const errores = [];
  const foto = () => {
    const { paquetes } = leerArbol(carpeta);
    return JSON.stringify([...paquetes].sort(([a], [b]) => a.localeCompare(b)));
  };
  const antes = { tieneNext: existsSync(path.join(carpeta, "node_modules", "next", "package.json")), arbol: foto(), pkg: readFileSync(path.join(carpeta, "package.json"), "utf8"), lock: existsSync(path.join(carpeta, "package-lock.json")) ? readFileSync(path.join(carpeta, "package-lock.json"), "utf8") : null };
  const r = spawnSync("npm", ["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts"], {
    cwd: carpeta,
    env: { PATH: `${path.dirname(process.execPath)}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: carpeta, NODE_ENV: "production" },
    encoding: "utf8",
    timeout: 120_000,
  });
  if (r.status !== 0) errores.push(`npm install --offline falló (${r.status ?? r.error?.message}); Hostinger lo corre en cada despliegue:\n${String(r.stderr ?? "").trim().split("\n").slice(-8).join("\n")}`);
  const despues = foto();
  if (despues !== antes.arbol) {
    const a = new Map(JSON.parse(antes.arbol));
    const d = new Map(JSON.parse(despues));
    const quitados = [...a.keys()].filter((k) => !d.has(k));
    const nuevos = [...d.keys()].filter((k) => !a.has(k));
    errores.push(`npm install cambió node_modules: ${quitados.length} paquete(s) borrados${quitados.length ? ` (${quitados.slice(0, 6).join(", ")})` : ""}, ${nuevos.length} agregados${nuevos.length ? ` (${nuevos.slice(0, 6).join(", ")})` : ""}`);
  }
  if (antes.tieneNext && !existsSync(path.join(carpeta, "node_modules", "next", "package.json"))) errores.push("tras `npm install` ya no existe node_modules/next (el sitio daría 503: Cannot find module 'next')");
  // Se compara el contenido, no el formato: npm reescribe el JSON con su propia sangría.
  const igual = (a, b) => JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));
  if (!igual(readFileSync(path.join(carpeta, "package.json"), "utf8"), antes.pkg)) errores.push("npm install modificó package.json");
  if (antes.lock !== null && !igual(readFileSync(path.join(carpeta, "package-lock.json"), "utf8"), antes.lock)) errores.push("npm install modificó el contenido de package-lock.json");
  return errores;
}

/**
 * Revisión 1: estructura, `package.json` y nombres de archivo.
 * @param {string} raiz
 * @param {{ lockProyecto?: any }} [opciones] `lockProyecto`: el package-lock.json del proyecto ya leído
 */
export function revisarEstructura(raiz, { lockProyecto = null } = {}) {
  const errores = [];
  if (!existsSync(path.join(raiz, "server.js"))) errores.push("falta server.js (el archivo de entrada de la Web App): ¿se armó con `npm run cpanel`?");

  const ruta = path.join(raiz, "package.json");
  if (!existsSync(ruta)) errores.push("falta package.json");
  else {
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(ruta, "utf8"));
    } catch {
      errores.push("package.json no es JSON válido");
    }
    if (pkg) {
      const scripts = pkg.scripts ?? {};
      if (scripts.start !== "node server.js") errores.push(`package.json: scripts.start debe ser "node server.js" y es ${JSON.stringify(scripts.start)} (Hostinger puede ejecutar \`npm start\`)`);
      for (const nombre of SCRIPTS_PROHIBIDOS) {
        if (nombre in scripts) errores.push(`package.json: scripts.${nombre} no debe existir (el paquete va compilado: el hosting no compila ni instala)`);
      }
      for (const campo of ["devDependencies", "optionalDependencies", "peerDependencies"]) {
        if (pkg[campo] && Object.keys(pkg[campo]).length > 0) errores.push(`package.json: ${campo} debe estar vacío (solo \`dependencies\`, igual a node_modules)`);
      }
      errores.push(...revisarDependencias(raiz, pkg, { lockProyecto }));
    }
  }

  // .npmrc: el paquete lo lleva y su contenido es exactamente `ignore-scripts=true` (ningún paquete ejecuta
  // código al instalarse). Cualquier otro .npmrc, en cualquier carpeta, puede traer registros o credenciales.
  const rutaNpmrc = path.join(raiz, ".npmrc");
  if (!existsSync(rutaNpmrc)) errores.push(`falta .npmrc con exactamente \`${CONTENIDO_NPMRC}\` (Hostinger corre \`npm install\` en cada despliegue)`);
  else if (readFileSync(rutaNpmrc, "utf8").replace(/\n$/, "") !== CONTENIDO_NPMRC) errores.push(`.npmrc: su contenido debe ser exactamente \`${CONTENIDO_NPMRC}\``);

  for (const entrada of readdirSync(raiz)) {
    if (!RAIZ_PERMITIDA.has(entrada)) errores.push(`${entrada}: no es parte del paquete (la raíz solo admite: ${[...RAIZ_PERMITIDA].join(", ")}); no se sube`);
  }
  errores.push(...revisarEnlaces(raiz));

  recorrer(raiz, (rel, entrada) => {
    const nombre = entrada.name;
    // Los paquetes de node_modules traen sus propios .gitignore y pruebas: ahí solo se vigilan los comprimidos.
    const partes = rel.split("/");
    const dentro = partes.includes("node_modules");
    for (const [patron, que] of dentro ? NOMBRES_AJENOS.slice(2) : NOMBRES_AJENOS) {
      if (patron.test(nombre)) errores.push(`${rel}: ${que}; no debe ir en el paquete`);
    }
    if (nombre === ".npmrc" && rel !== ".npmrc") errores.push(`${rel}: archivo .npmrc que no es el de la raíz; no debe ir en el paquete`);
    // node_modules: sin enlaces simbólicos (salvo dentro de .bin), sin carpetas con punto (salvo .bin) y sin
    // el .package-lock.json oculto que npm deja tras instalar (no es el lock que se verificó).
    if (dentro && !partes.includes(".bin")) {
      if (entrada.isSymbolicLink()) errores.push(`${rel}: enlace simbólico dentro de node_modules; no se admiten`);
      const i = partes.length < 2 ? -1 : partes.lastIndexOf("node_modules", partes.length - 2);
      const hijoDirecto = i !== -1 && (partes.length - 2 === i || (partes[i + 1].startsWith("@") && partes.length - 3 === i));
      if (hijoDirecto && nombre.startsWith(".") && nombre !== ".bin" && (entrada.isDirectory() || entrada.isSymbolicLink())) errores.push(`${rel}: carpeta con punto dentro de node_modules; no se admiten (solo .bin)`);
      if (hijoDirecto && nombre === ".package-lock.json") errores.push(`${rel}: lock oculto de npm; no debe ir en el paquete (no es el package-lock.json verificado)`);
    }
    for (const [patron, que] of NOMBRES_PROHIBIDOS) {
      if (patron.test(nombre)) {
        errores.push(`${rel}: ${que}; no debe ir en el paquete (las variables se ponen en el panel, R7)`);
        break;
      }
    }
  });
  return errores;
}

/** Revisión 2: texto con forma de llave. Todo archivo se escanea entero, por bloques con solape (sin tope de tamaño). */
export function revisarSecretos(raiz) {
  const errores = [];
  recorrer(raiz, (rel, entrada, abs) => {
    if (!entrada.isFile() || EXTENSIONES_BINARIAS.has(path.extname(rel).toLowerCase())) return;
    const encontrados = new Set();
    const fd = openSync(abs, "r");
    try {
      const buffer = Buffer.alloc(BLOQUE_BYTES + SOLAPE_BYTES);
      let posicion = 0;
      for (;;) {
        const leidos = readSync(fd, buffer, 0, buffer.length, posicion);
        if (leidos === 0) break;
        const texto = buffer.toString("latin1", 0, leidos);
        for (const [que, patron] of PATRONES_SECRETO) {
          if (patron.test(texto)) encontrados.add(que);
        }
        if (leidos <= BLOQUE_BYTES) break; // era el último bloque
        posicion += BLOQUE_BYTES; // el siguiente empieza SOLAPE_BYTES antes del final de este
      }
    } finally {
      closeSync(fd);
    }
    for (const que of encontrados) errores.push(`${rel}: tiene forma de ${que}`);
  });
  return errores;
}

/** Revisión 3: solo binarios nativos de Linux x64. */
export function revisarBinarios(raiz) {
  const errores = [];
  recorrer(raiz, (rel, entrada) => {
    const partes = rel.split("/");
    const nombre = entrada.name;
    if (/\.(node|so(\.\d+)*|dylib|dll|exe)$/i.test(nombre) && entrada.isFile()) {
      const ext = nombre.toLowerCase();
      if (/\.(dylib|dll|exe)$/.test(ext) || (ext.endsWith(".node") && !esLinuxX64(rel))) {
        errores.push(`${rel}: binario nativo que no es de Linux x64 (Hostinger); arme el paquete en Linux x86-64 (Docker amd64 o la CI)`);
        return;
      }
    }
    // Paquete por plataforma dentro de un node_modules: node_modules/<nombre> o node_modules/@ambito/<nombre>.
    const i = partes.length < 2 ? -1 : partes.lastIndexOf("node_modules", partes.length - 2);
    if (i === -1 || !(entrada.isDirectory() || entrada.isSymbolicLink())) return;
    const resto = partes.slice(i + 1);
    const paquete = resto[0].startsWith("@") ? (resto.length === 2 ? resto.join("/") : null) : resto.length === 1 ? resto[0] : null;
    if (paquete && PLATAFORMA.test(paquete) && !esLinuxX64(paquete))
      errores.push(`${rel}: paquete nativo que no es de Linux x64 (Hostinger); arme el paquete en Linux x86-64 (Docker amd64 o la CI)`);
  });
  return errores;
}

/** Un puerto libre del equipo. */
export function puertoLibre() {
  return new Promise((resolver, rechazar) => {
    const srv = createServer();
    srv.once("error", rechazar);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolver(port));
    });
  });
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function pedir(puerto, ruta, opciones = {}) {
  return fetch(`http://127.0.0.1:${puerto}${ruta}`, { signal: AbortSignal.timeout(20_000), redirect: "manual", ...opciones });
}

/** Cabeceras de seguridad que debe enviar el sitio (BASE-003 T12, SEC-005 R2). */
// Valores exactos, en minúsculas. Una prueba (lib/cabeceras-seguridad.test.ts) exige que sean iguales a los de
// `cabecerasDeLaApp(false)`: si cambian en un solo lugar, falla.
export const CABECERAS_ESPERADAS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)",
  "x-frame-options": "DENY",
  "strict-transport-security": "max-age=15552000",
  "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
};

/** Ruta `/_next/static/...` del primer `.js` de `.next/static` del paquete, o null. */
export function primerEstatico(carpeta) {
  const base = path.join(carpeta, ".next", "static");
  if (!existsSync(base)) return null;
  let hallado = null;
  try {
    recorrer(base, (rel, entrada) => {
      if (!hallado && entrada.isFile() && rel.endsWith(".js")) hallado = rel;
    });
  } catch {
    return null;
  }
  return hallado ? `/_next/static/${hallado.split(path.sep).join("/")}` : null;
}

/** Problemas de las cabeceras de una respuesta (`Headers`); `donde` encabeza cada mensaje. */
export function revisarCabeceras(cabeceras, donde) {
  const errores = [];
  for (const [nombre, valor] of Object.entries(CABECERAS_ESPERADAS)) {
    const real = cabeceras.get(nombre);
    if (real !== valor) errores.push(`${donde}: la cabecera ${nombre} es ${JSON.stringify(real)}, se esperaba ${JSON.stringify(valor)} (SEC-005 R2)`);
  }
  if (cabeceras.has("x-powered-by")) errores.push(`${donde}: publica x-powered-by (${cabeceras.get("x-powered-by")}); debe quitarse (SEC-005 R2)`);
  return errores;
}

/**
 * Arranca el paquete en `carpeta` con `comando` (["node","server.js"] o ["npm","start"]) y un entorno casi
 * vacío; devuelve la lista de problemas. Siempre detiene el proceso.
 */
export async function probarArranque(carpeta, comando, { esperaMs = 45_000 } = {}) {
  const errores = [];
  const etiqueta = comando.join(" ");
  const puerto = await puertoLibre();
  const dirNode = path.dirname(process.execPath);
  // Entorno casi vacío: nada del proyecto ni del asistente (ASSISTANT_API_URL, OPENROUTER_API_KEY...).
  const env = {
    PATH: `${dirNode}${path.delimiter}/usr/bin${path.delimiter}/bin`,
    HOME: carpeta,
    PORT: String(puerto),
    HOSTNAME: "127.0.0.1",
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const ejecutable = comando[0] === "node" ? process.execPath : comando[0];
  const hijo = spawn(ejecutable, comando.slice(1), { cwd: carpeta, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let salida = "";
  hijo.stdout.on("data", (d) => (salida += d));
  hijo.stderr.on("data", (d) => (salida += d));
  let terminado = null;
  hijo.on("exit", (codigo) => (terminado = codigo ?? "señal"));
  hijo.on("error", (e) => (terminado = `no arrancó: ${e.message}`));
  const ultimas = () => salida.trim().split("\n").slice(-8).join("\n");

  try {
    // Espera a que `/` responda.
    const limite = Date.now() + esperaMs;
    let listo = false;
    while (Date.now() < limite && terminado === null) {
      try {
        await pedir(puerto, "/");
        listo = true;
        break;
      } catch {
        await dormir(250);
      }
    }
    if (!listo) {
      errores.push(`${etiqueta}: el servidor ${terminado !== null ? `terminó (${terminado})` : "no respondió a tiempo"}${ultimas() ? `\n${ultimas()}` : ""}`);
      return errores;
    }

    for (const ruta of ["/", "/casos/asistente-seguros"]) {
      const res = await pedir(puerto, ruta).catch((e) => e);
      if (res instanceof Error) errores.push(`${etiqueta}: GET ${ruta} falló: ${res.message}`);
      else if (res.status !== 200) errores.push(`${etiqueta}: GET ${ruta} dio ${res.status}, se esperaba 200`);
      // BASE-003 T12 (SEC-005 R2): las cabeceras de seguridad en el artefacto que se despliega.
      if (!(res instanceof Error) && ruta === "/") errores.push(...revisarCabeceras(res.headers, `${etiqueta}: GET /`));
    }
    // Las cabeceras también en un 404 y en un estático de Next (SEC-005 R2).
    const rutaEstatica = primerEstatico(carpeta);
    const otras = [["/ruta-inexistente", 404], ...(rutaEstatica ? [[rutaEstatica, 200]] : [])];
    if (!rutaEstatica) errores.push(`${etiqueta}: no hay ningún .js en .next/static para probar las cabeceras de los estáticos (SEC-005 R2)`);
    for (const [ruta, estado] of otras) {
      const res = await pedir(puerto, ruta).catch((e) => e);
      if (res instanceof Error) errores.push(`${etiqueta}: GET ${ruta} falló: ${res.message}`);
      else {
        if (res.status !== estado) errores.push(`${etiqueta}: GET ${ruta} dio ${res.status}, se esperaba ${estado}`);
        errores.push(...revisarCabeceras(res.headers, `${etiqueta}: GET ${ruta}`));
      }
    }

    // AC1: sin la API, «Tuve un siniestro» responde en modo local con la línea de emergencias primero.
    const chat = await pedir(puerto, "/api/asistente/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensaje: "Tuve un siniestro", modo: "auto" }),
    }).catch((e) => e);
    if (chat instanceof Error) errores.push(`${etiqueta}: POST /api/asistente/chat falló: ${chat.message}`);
    else if (chat.status !== 200) errores.push(`${etiqueta}: POST /api/asistente/chat dio ${chat.status}, se esperaba 200`);
    else {
      const turno = await chat.json().catch(() => null);
      const fuentes = Array.isArray(turno?.fuentes) ? turno.fuentes : [];
      const respuesta = String(turno?.respuesta ?? "");
      const primerBloque = respuesta.split("\n\n").slice(1, 2).join("");
      if (turno?.origen !== "local") errores.push(`${etiqueta}: el chat no respondió en modo local (origen: ${JSON.stringify(turno?.origen)})`);
      if (turno?.intencion !== "siniestro") errores.push(`${etiqueta}: «Tuve un siniestro» no se clasificó como siniestro (${JSON.stringify(turno?.intencion)})`);
      if (!String(fuentes[0] ?? "").includes("canales-de-atencion") || !/emergencia/i.test(primerBloque))
        errores.push(`${etiqueta}: la línea de emergencias no va primero en la respuesta del chat local`);
    }

    // R3: el bot «Paso a paso» no debe pedir OPENROUTER_API_KEY.
    const proceso = await pedir(puerto, "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "¿Cuánto tiempo toma tener una propuesta?" }] }),
    }).catch((e) => e);
    if (proceso instanceof Error) errores.push(`${etiqueta}: POST /api/chat falló: ${proceso.message}`);
    else {
      const datos = await proceso.json().catch(() => null);
      if (proceso.status !== 200 || typeof datos?.reply !== "string" || !datos.reply)
        errores.push(`${etiqueta}: POST /api/chat sin OPENROUTER_API_KEY dio ${proceso.status} ${JSON.stringify(datos?.error ?? datos)}; debe responder en modo local (R3)`);
    }
  } finally {
    // detached: el grupo entero (npm y su hijo node) recibe la señal.
    try {
      process.kill(-hijo.pid, "SIGTERM");
    } catch {
      /* ya terminó */
    }
    await dormir(300);
    try {
      process.kill(-hijo.pid, "SIGKILL");
    } catch {
      /* ya terminó */
    }
  }
  return errores;
}

/**
 * Revisa un paquete: devuelve { codigo, errores }.
 * @param {string} carpeta
 * @param {{ cualquierPlataforma?: boolean, arranque?: boolean, lockProyecto?: string | null, manifiesto?: string | null }} [opciones]
 */
export async function verificarPaquete(carpeta, { cualquierPlataforma = false, arranque = true, lockProyecto = null, manifiesto = null } = {}) {
  if (!existsSync(carpeta) || !lstatSync(carpeta).isDirectory()) return { codigo: 2, errores: [`no existe la carpeta del paquete: ${carpeta}`] };
  const raiz = realpathSync(carpeta);
  const leerJson = (ruta, que) => {
    try {
      return { valor: JSON.parse(readFileSync(ruta, "utf8")) };
    } catch (e) {
      return { error: `no se pudo leer ${que} (${ruta}): ${e.message}` };
    }
  };
  const errores = [];
  let lockDelProyecto = null;
  if (lockProyecto) {
    const r = leerJson(lockProyecto, "el lock del proyecto");
    if (r.error) return { codigo: 2, errores: [r.error] };
    lockDelProyecto = r.valor;
  }
  errores.push(...revisarEstructura(raiz, { lockProyecto: lockDelProyecto }), ...revisarSecretos(raiz));
  if (manifiesto) {
    if (!existsSync(manifiesto)) return { codigo: 2, errores: [`no existe el manifiesto: ${manifiesto}`] };
    errores.push(...compararManifiesto(raiz, readFileSync(manifiesto, "utf8")));
  }
  if (!cualquierPlataforma) errores.push(...revisarBinarios(raiz));
  if (errores.length === 0 && arranque) {
    // Solo si lo estático pasó: arrancar un paquete con secretos o sin server.js no aporta nada.
    const copia = mkdtempSync(path.join(tmpdir(), "paquete-"));
    try {
      cpSync(raiz, copia, { recursive: true, verbatimSymlinks: true });
      // Hostinger corre `npm install` antes de arrancar: se simula primero y se arranca el árbol resultante.
      const instalacion = probarInstalacion(copia);
      errores.push(...instalacion);
      if (instalacion.length > 0) return { codigo: 1, errores };
      errores.push(...(await probarArranque(copia, ["node", "server.js"])));
      errores.push(...(await probarArranque(copia, ["npm", "start", "--silent"])));
    } finally {
      rmSync(copia, { recursive: true, force: true });
    }
  }
  return { codigo: errores.length === 0 ? 0 : 1, errores };
}

async function main() {
  const args = process.argv.slice(2);
  // Opciones con valor: --lock-proyecto <ruta> y --manifiesto <ruta>; el resto de lo que no empieza con -- es la carpeta.
  const valor = (nombre) => {
    const i = args.indexOf(nombre);
    if (i === -1) return null;
    const v = args[i + 1];
    if (!v || v.startsWith("--")) {
      console.error(`${nombre} necesita una ruta`);
      process.exit(2);
    }
    return v;
  };
  const lockProyecto = valor("--lock-proyecto");
  const manifiesto = valor("--manifiesto");
  const carpeta = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--lock-proyecto" && args[i - 1] !== "--manifiesto") ?? CARPETA_POR_DEFECTO;
  const { codigo, errores } = await verificarPaquete(carpeta, {
    cualquierPlataforma: args.includes("--cualquier-plataforma"),
    arranque: !args.includes("--sin-arranque"),
    lockProyecto,
    manifiesto,
  });
  if (codigo === 0) console.log(`Paquete OK: ${carpeta}/ (estructura, secretos, binarios de Linux x64 y arranque con \`node server.js\` y \`npm start\`).`);
  else {
    console.error(`El paquete ${carpeta}/ NO está listo para subir (${errores.length} problema(s)):`);
    for (const e of errores) console.error(`  - ${e}`);
  }
  process.exit(codigo);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
