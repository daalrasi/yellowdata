/**
 * Lógica del hook de ERR-008: decide si un comando de Bash escribe un archivo desde un heredoc,
 * o si repite el delimitador de un heredoc dentro de su propio cuerpo (la firma real del error).
 * Solo lee texto: nunca ejecuta el comando. Es heurística, no un parser de shell (ver plan.md).
 */

export const MENSAJE_ESCRITURA =
  "Bloqueado (ERR-008): no crees ni edites archivos con heredoc, `cat >`, `tee`, `dd of=` ni `printf >` en Bash. " +
  "Un delimitador repetido dentro del contenido cierra el heredoc antes de tiempo y el resto se ejecuta en esta máquina. " +
  "Usa las herramientas Write o Edit. Los destinos en /tmp o en el scratchpad sí se permiten.";

export const MENSAJE_ANIDADO =
  "Bloqueado (ERR-008): el cuerpo del heredoc abre otro heredoc con el mismo delimitador. " +
  "El primer delimitador interno cierra el heredoc externo y las líneas siguientes se ejecutan en esta máquina. " +
  "Escribe el archivo con las herramientas Write o Edit en lugar de pasarlo por la shell.";

// Heredoc: `<<` o `<<-` con delimitador (con o sin comillas). `<<<` (here-string) no cuenta.
const HEREDOC = /(?<!<)<<(?!<)(-?)\s*(["']?)([A-Za-z_][\w-]*)\2/g;
const DESTINOS_NEUTROS = new Set(["/dev/null", "/dev/stdout", "/dev/stderr", "/dev/tty"]);
const SCRATCHPAD = /^\/(private\/)?tmp\/claude-[^/]+\/.*\/scratchpad\//;
const DEST = String.raw`(\u0000\d+\u0000|[^\s"';|&<>()\u0000]+)`;
const LIMITE = String.raw`(?:^|[\s;&|(])`;

export function destinoPermitido(destino) {
  if (DESTINOS_NEUTROS.has(destino)) return true;
  if (destino.split("/").includes("..")) return false;
  return (
    destino.startsWith("/tmp/") ||
    destino.startsWith("/private/tmp/") ||
    destino.startsWith("/private/var/folders/") ||
    destino.startsWith("/var/folders/") ||
    SCRATCHPAD.test(destino)
  );
}

/** Destinos de escritura (redirecciones, tee y dd of=) de una línea que contiene un heredoc. */
function destinosDeEscritura(linea) {
  const textos = [];
  const limpia = linea
    .replace(HEREDOC, "")
    .replace(/"[^"]*"|'[^']*'/g, (m) => `\u0000${textos.push(m.slice(1, -1)) - 1}\u0000`);
  const resolver = (t) => t.replace(/\u0000(\d+)\u0000/g, (_, i) => textos[Number(i)]);
  const destinos = [];

  const redireccion = new RegExp(String.raw`(?<![-=>])(?:&|\d+)?>>?(&)?\|?\s*${DEST}`, "g");
  for (const m of limpia.matchAll(redireccion)) {
    const destino = resolver(m[2]);
    if (m[1] && /^(\d+|-)$/.test(destino)) continue; // >&1, >&2, >&-
    destinos.push(destino);
  }

  const tee = new RegExp(String.raw`${LIMITE}(?:\S*\/)?tee\s+([^;&|<>()]*)`, "g");
  for (const m of limpia.matchAll(tee)) {
    for (const token of m[1].split(/\s+/).filter(Boolean)) {
      if (!token.startsWith("-")) destinos.push(resolver(token));
    }
  }

  const dd = new RegExp(String.raw`${LIMITE}(?:\S*\/)?dd\s+(?:[^;&|<>()]*\s)?of=${DEST}`, "g");
  for (const m of limpia.matchAll(dd)) destinos.push(resolver(m[1]));

  return destinos;
}

/** Devuelve el mensaje de bloqueo, o null si el comando se permite. */
export function evaluar(comando) {
  if (typeof comando !== "string") return null;
  const lineas = comando.replace(/\\\r?\n/g, " ").split("\n");
  let pendientes = []; // delimitadores de heredocs abiertos, en orden de cierre
  for (const linea of lineas) {
    if (pendientes.length > 0) {
      const { delimitador, tabulado } = pendientes[0];
      const cierre = tabulado ? linea.replace(/^\t+/, "") : linea;
      if (cierre === delimitador) {
        pendientes.shift();
        continue;
      }
      // Dentro del cuerpo: otro heredoc con el mismo delimitador es la firma del error.
      for (const m of linea.matchAll(HEREDOC)) {
        if (m[3] === delimitador) return MENSAJE_ANIDADO;
      }
      continue;
    }
    const aperturas = [...linea.matchAll(HEREDOC)];
    if (aperturas.length === 0) continue;
    if (destinosDeEscritura(linea).some((d) => !destinoPermitido(d))) return MENSAJE_ESCRITURA;
    pendientes = aperturas.map((m) => ({ delimitador: m[3], tabulado: m[1] === "-" }));
  }
  return null;
}
