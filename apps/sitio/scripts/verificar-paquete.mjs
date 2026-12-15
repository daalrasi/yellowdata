#!/usr/bin/env node
/**
 * Prueba automática del paquete que se sube a la Web App de Hostinger (BASE-003 T7, AC4, R3, R4, R7).
 *
 *   node scripts/verificar-paquete.mjs [carpeta] [--cualquier-plataforma] [--sin-arranque]
 *
 * Sobre la carpeta del paquete (por defecto `cpanel/`, la que arma `npm run cpanel`):
 *   1. Estructura: existe `server.js`; `package.json` con `start: node server.js` y sin scripts de
 *      build, install ni postinstall (el hosting no debe compilar ni instalar); ningún `.env*`, llave
 *      privada ni archivo de credenciales. Lista cerrada en la raíz (server.js, package.json, .next,
 *      node_modules y public); sin .git*, pruebas ni comprimidos; y ningún enlace simbólico absoluto, roto
 *      o que salga de la raíz (los relativos internos se aceptan).
 *   2. Secretos: ningún texto con forma de llave (OpenRouter, OpenAI, GitHub, GitLab, AWS, Google, Slack,
 *      llaves privadas PEM).
 *   3. Binarios nativos: solo de Linux x64 (o wasm32), que es el Hostinger. Un paquete armado en macOS trae
 *      `@img/sharp-darwin-arm64` y falla aquí. `--cualquier-plataforma` omite esta revisión (solo para
 *      probar un paquete armado en la máquina local).
 *   4. Arranque: copia el paquete a una carpeta temporal (la prueba no ensucia el paquete) y lo arranca
 *      con un entorno casi vacío (solo PORT, HOSTNAME y NODE_ENV: sin variables del proyecto, como una
 *      Web App recién creada) por `node server.js` y por `npm start`. Comprueba 200 en `/` y en
 *      `/casos/asistente-seguros`, que el chat local responde a «Tuve un siniestro» con la línea de
 *      emergencias primero (AC1) y que `/api/chat` responde sin OPENROUTER_API_KEY (R3).
 *      `--sin-arranque` hace solo las revisiones 1 a 3.
 *
 * Salida: 0 si todo pasa; 1 con un mensaje por cada problema; 2 si la carpeta no existe.
 * Solo lee el paquete; el arranque ocurre en una copia temporal que se borra al terminar.
 */
import { spawn } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CARPETA_POR_DEFECTO = "cpanel";

const MAX_BYTES_TEXTO = 8 * 1024 * 1024;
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
  [/^(credentials|\.npmrc|\.netrc|service-account.*\.json)$/i, "archivo de credenciales"],
];

/**
 * Lista cerrada: lo único que puede haber en la raíz del paquete. Es lo que produce el armado
 * (`empaquetar-cpanel.mjs`: standalone de Next + .next/static + public). Cualquier otra cosa (.git, .github,
 * openspec, motor, .data, cpanel, salida, un zip...) llegó por error y no se sube.
 */
export const RAIZ_PERMITIDA = new Set(["server.js", "package.json", ".next", "node_modules", "public"]);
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

/** Revisión 1: estructura, `package.json` y nombres de archivo. */
export function revisarEstructura(raiz) {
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
      for (const campo of ["dependencies", "devDependencies", "optionalDependencies"]) {
        if (pkg[campo] && Object.keys(pkg[campo]).length > 0) errores.push(`package.json: ${campo} debe estar vacío (todo va ya en node_modules del paquete; si no, el hosting intentaría instalarlo)`);
      }
    }
  }

  for (const entrada of readdirSync(raiz)) {
    if (!RAIZ_PERMITIDA.has(entrada)) errores.push(`${entrada}: no es parte del paquete (la raíz solo admite: ${[...RAIZ_PERMITIDA].join(", ")}); no se sube`);
  }
  errores.push(...revisarEnlaces(raiz));

  recorrer(raiz, (rel, entrada) => {
    const nombre = entrada.name;
    // Los paquetes de node_modules traen sus propios .gitignore y pruebas: ahí solo se vigilan los comprimidos.
    const dentro = rel.split("/").includes("node_modules");
    for (const [patron, que] of dentro ? NOMBRES_AJENOS.slice(2) : NOMBRES_AJENOS) {
      if (patron.test(nombre)) errores.push(`${rel}: ${que}; no debe ir en el paquete`);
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

/** Revisión 2: texto con forma de llave. */
export function revisarSecretos(raiz) {
  const errores = [];
  recorrer(raiz, (rel, entrada, abs) => {
    if (!entrada.isFile() || EXTENSIONES_BINARIAS.has(path.extname(rel).toLowerCase())) return;
    if (statSync(abs).size > MAX_BYTES_TEXTO) return;
    const texto = readFileSync(abs, "latin1");
    for (const [que, patron] of PATRONES_SECRETO) {
      if (patron.test(texto)) errores.push(`${rel}: tiene forma de ${que}`);
    }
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

/** Revisa un paquete: devuelve { codigo, errores }. */
export async function verificarPaquete(carpeta, { cualquierPlataforma = false, arranque = true } = {}) {
  if (!existsSync(carpeta) || !lstatSync(carpeta).isDirectory()) return { codigo: 2, errores: [`no existe la carpeta del paquete: ${carpeta}`] };
  const raiz = realpathSync(carpeta);
  const errores = [...revisarEstructura(raiz), ...revisarSecretos(raiz)];
  if (!cualquierPlataforma) errores.push(...revisarBinarios(raiz));
  if (errores.length === 0 && arranque) {
    // Solo si lo estático pasó: arrancar un paquete con secretos o sin server.js no aporta nada.
    const copia = mkdtempSync(path.join(tmpdir(), "paquete-"));
    try {
      cpSync(raiz, copia, { recursive: true, verbatimSymlinks: true });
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
  const carpeta = args.find((a) => !a.startsWith("--")) ?? CARPETA_POR_DEFECTO;
  const { codigo, errores } = await verificarPaquete(carpeta, {
    cualquierPlataforma: args.includes("--cualquier-plataforma"),
    arranque: !args.includes("--sin-arranque"),
  });
  if (codigo === 0) console.log(`Paquete OK: ${carpeta}/ (estructura, secretos, binarios de Linux x64 y arranque con \`node server.js\` y \`npm start\`).`);
  else {
    console.error(`El paquete ${carpeta}/ NO está listo para subir (${errores.length} problema(s)):`);
    for (const e of errores) console.error(`  - ${e}`);
  }
  process.exit(codigo);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
