import { NextResponse } from "next/server";
import { ID_SEGURO } from "@/lib/asistente";

import { apiEnVivo } from "@/lib/en-vivo";

export const dynamic = "force-dynamic";

/**
 * Memoria de largo plazo: lo que el agente recuerda de un usuario anónimo entre conversaciones
 * (REST GET/DELETE /agente/usuarios/{usuario_id}/perfil de la API). DELETE es el derecho a la
 * supresión de la Ley 1581.
 */
async function reenviar(request: Request, method: "GET" | "DELETE") {
  const api = await apiEnVivo();
  const usuario_id = new URL(request.url).searchParams.get("usuario_id") ?? "";
  // Modo local (sin demo en vivo): no hay memoria de largo plazo en el servidor.
  if (!api) return NextResponse.json(method === "DELETE" ? { ok: true } : { usuario_id, hechos: {} });
  if (!ID_SEGURO.test(usuario_id)) {
    return NextResponse.json({ usuario_id, hechos: {} }, { status: 422 });
  }
  try {
    const res = await fetch(`${api}/agente/usuarios/${encodeURIComponent(usuario_id)}/perfil`, {
      method,
      signal: AbortSignal.timeout(10_000),
    });
    if (method === "DELETE") return NextResponse.json({ ok: res.ok }, { status: res.ok ? 200 : 502 });
    const data = (await res.json().catch(() => null)) as { hechos?: Record<string, string> } | null;
    return NextResponse.json({ usuario_id, hechos: data?.hechos ?? {} }, { status: res.ok ? 200 : 502 });
  } catch {
    return NextResponse.json({ usuario_id, hechos: {} }, { status: 502 });
  }
}

export const GET = (request: Request) => reenviar(request, "GET");
export const DELETE = (request: Request) => reenviar(request, "DELETE");
