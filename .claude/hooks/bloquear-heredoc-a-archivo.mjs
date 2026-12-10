#!/usr/bin/env node
/**
 * Hook PreToolUse para Bash (ERR-008): bloquea los comandos que escriben un archivo desde un heredoc
 * y los heredocs anidados con el mismo delimitador.
 *
 * Entrada (stdin): JSON de PreToolUse con `tool_name` y `tool_input.command`.
 * Salida: 0 = permitir · 2 = bloquear (el mensaje en stderr le llega al agente).
 * Nunca ejecuta el comando. La lógica está en `evaluar-comando.mjs`; este archivo siempre ejecuta main().
 */
import { evaluar } from "./evaluar-comando.mjs";

function permitir(aviso) {
  // Fail-open: un hook roto no debe frenar todo el trabajo. Con código 0 el aviso casi no se ve.
  console.error(`bloquear-heredoc-a-archivo: ${aviso}; se permite el comando.`);
  process.exit(0);
}

let crudo = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (trozo) => (crudo += trozo));
process.stdin.on("end", () => {
  let entrada;
  try {
    entrada = JSON.parse(crudo);
  } catch {
    permitir("la entrada no es JSON válido");
  }
  if (entrada?.tool_name !== "Bash") process.exit(0);
  const comando = entrada?.tool_input?.command;
  if (typeof comando !== "string") permitir("tool_input.command no es texto");
  let mensaje;
  try {
    mensaje = evaluar(comando);
  } catch {
    permitir("falló el análisis del comando");
  }
  if (mensaje) {
    console.error(mensaje);
    process.exit(2);
  }
  process.exit(0);
});
