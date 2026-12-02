/**
 * ¿Está encendida la API en vivo? Consulta GET /health con timeout corto y guarda el resultado
 * 60 s en memoria del proceso. Sin ASSISTANT_API_URL o sin respuesta, el sitio usa el modo local.
 */
import { assistantApiUrl } from "@/lib/asistente";

const TTL_MS = 60_000;
const g = globalThis as unknown as { __enVivo?: { valor: boolean; hasta: number } };

export async function apiEnVivo(): Promise<string | null> {
  const api = assistantApiUrl();
  if (!api) return null;
  const now = Date.now();
  if (g.__enVivo && g.__enVivo.hasta > now) return g.__enVivo.valor ? api : null;
  let valor = false;
  try {
    const res = await fetch(`${api}/health`, { signal: AbortSignal.timeout(2_500), cache: "no-store" });
    valor = res.ok;
  } catch {
    valor = false;
  }
  g.__enVivo = { valor, hasta: now + TTL_MS };
  return valor ? api : null;
}

/** Marca la API como caída de inmediato (p. ej. tras un error de red en una llamada). */
export function marcarCaida(): void {
  g.__enVivo = { valor: false, hasta: Date.now() + TTL_MS };
}
