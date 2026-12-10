#!/usr/bin/env node
/**
 * Revisa que package-lock.json sea portable entre plataformas (ERR-002, L-002, SEC-003).
 *
 * Bug de npm: `npm install` solo escribe en el lock los binarios opcionales de la plataforma donde
 * corre y omite los demás; luego `npm ci` falla en otro sistema (p. ej. la CI en Linux).
 * Para cada paquete del lock con `optionalDependencies` de binarios por plataforma (rolldown,
 * @next/swc-*, lightningcss-*, @tailwindcss/oxide-*, sharp, etc.) comprueba que cada binario
 * declarado tenga su entrada `node_modules/<binario>`.
 *
 * Uso:  node scripts/revisar-lockfile.mjs [ruta/al/package-lock.json]
 * Salida: 0 si está completo; 1 si faltan entradas (las lista); 2 si el lock no se puede leer,
 * pesa más de 20 MB o tiene forma inválida (sin `packages`, sin raíz "" o sin entradas node_modules).
 * Limitación: solo detecta binarios cuyo nombre lleve un token de plataforma (darwin, linux, win32...).
 * Solo lee el archivo: no ejecuta ni descarga nada.
 *
 * Si npm corrige el bug, este script se puede retirar (junto con su paso en la CI).
 */
import { readFileSync, realpathSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Un binario por plataforma lleva en su nombre el sistema operativo o la arquitectura
 * (darwin, linux, win32, android, freebsd, wasm32...). Se mantiene aquí, en un solo lugar.
 * Dependencias opcionales sin esos tokens (p. ej. fsevents) no se consideran binarios multiplataforma.
 */
const PLATAFORMA = /(^|[-_/.])(darwin|linux|linuxmusl|win32|android|freebsd|openbsd|netbsd|sunos|aix|openharmony|wasm32|wasi)([-_.]|$)/;

export const LOCK_POR_DEFECTO = "package-lock.json";
/** Tope de tamaño del lock: un archivo mayor no es un lock normal y no se lee entero en memoria. */
export const TOPE_BYTES = 20 * 1024 * 1024;

/**
 * Valida la forma mínima del lock. Devuelve un mensaje de error o null.
 * Falla en cerrado (SEC-003): un lock vacío o malformado no puede pasar como «completo».
 */
export function errorDeForma(lock) {
  const paquetes = lock?.packages;
  if (lock === null || typeof lock !== "object" || paquetes === null || typeof paquetes !== "object" || Array.isArray(paquetes)) {
    return "el lock no tiene un objeto `packages` (¿lockfileVersion 1 o archivo corrupto?)";
  }
  if (!Object.prototype.hasOwnProperty.call(paquetes, "")) return "falta la entrada raíz \"\" en `packages`";
  if (!Object.keys(paquetes).some((k) => k.startsWith("node_modules/") || k.includes("/node_modules/"))) {
    return "no hay ninguna entrada `node_modules/...` en `packages`";
  }
  return null;
}

/** @param {{ packages?: Record<string, { optionalDependencies?: Record<string, string> }> }} lock */
export function binariosFaltantes(lock) {
  const paquetes = lock?.packages ?? {};
  // Se indexan los nombres de paquete una sola vez (raíz y anidados) en vez de recorrer las claves por binario.
  const nombres = new Set();
  for (const k of Object.keys(paquetes)) {
    const i = k.lastIndexOf("node_modules/");
    if (i !== -1) nombres.add(k.slice(i + "node_modules/".length));
  }
  const presente = (nombre) => nombres.has(nombre);
  /** @type {Array<{ paquete: string, binario: string }>} */
  const faltan = [];
  for (const [clave, info] of Object.entries(paquetes)) {
    const dueno = clave === "" ? "(raíz)" : clave.replace(/^.*node_modules\//, "");
    for (const binario of Object.keys(info?.optionalDependencies ?? {})) {
      if (PLATAFORMA.test(binario) && !presente(binario)) faltan.push({ paquete: dueno, binario });
    }
  }
  return faltan;
}

/** Devuelve { codigo, mensajes } sin tocar el proceso (facilita probarlo). */
export function revisarArchivo(ruta, topeBytes = TOPE_BYTES) {
  let lock;
  try {
    const tamano = statSync(ruta).size;
    if (tamano > topeBytes) return { codigo: 2, mensajes: [`${ruta} pesa ${tamano} bytes, más del tope de ${topeBytes}; no se revisa.`] };
    lock = JSON.parse(readFileSync(ruta, "utf8"));
  } catch (e) {
    return { codigo: 2, mensajes: [`No se pudo leer ${ruta}: ${e instanceof Error ? e.message : e}`] };
  }
  const malForma = errorDeForma(lock);
  if (malForma) return { codigo: 2, mensajes: [`Lock inválido en ${ruta}: ${malForma}.`] };
  const faltan = binariosFaltantes(lock);
  if (faltan.length === 0) return { codigo: 0, mensajes: [`OK: ${ruta} tiene los binarios de todas las plataformas.`] };
  return {
    codigo: 1,
    mensajes: [
      `FALTAN ${faltan.length} entradas de binarios por plataforma en ${ruta}:`,
      ...faltan.map((f) => `  - ${f.binario} (declarado por ${f.paquete})`),
      "Regenera el lock: rm -rf node_modules package-lock.json && npm install (ver apps/sitio/README.md).",
    ],
  };
}

/** True si el módulo se ejecuta como comando; compara rutas reales para que funcione a través de symlinks. */
function esComando() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (esComando()) {
  const { codigo, mensajes } = revisarArchivo(process.argv[2] ?? LOCK_POR_DEFECTO);
  for (const m of mensajes) (codigo === 0 ? console.log : console.error)(m);
  process.exit(codigo);
}
