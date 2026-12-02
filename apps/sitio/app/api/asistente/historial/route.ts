import { NextResponse } from "next/server";
import { ID_SEGURO, rpc, type MensajeHilo } from "@/lib/asistente";

import { apiEnVivo } from "@/lib/en-vivo";

export const dynamic = "force-dynamic";

/**
 * Mensajes que el agente guardó para una conversación (RPC agente.historial, memoria de corto
 * plazo en el checkpointer SQLite). Con esto Yelo recupera el hilo al recargar o al cambiar de
 * conversación, igual que el frontend del curso.
 */
export async function GET(request: Request) {
  const api = await apiEnVivo();
  const conversacion_id = new URL(request.url).searchParams.get("conversacion_id") ?? "";
  // Modo local (sin demo en vivo): no hay memoria en el servidor; el hilo vive en el navegador.
  if (!api) return NextResponse.json({ conversacion_id, mensajes: [] });
  if (!ID_SEGURO.test(conversacion_id)) {
    return NextResponse.json({ conversacion_id, mensajes: [] }, { status: 422 });
  }
  try {
    const data = await rpc<{ conversacion_id: string; mensajes: MensajeHilo[] }>(
      api, "agente.historial", { conversacion_id }, 10_000,
    );
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ conversacion_id, mensajes: [] }, { status: 502 });
  }
}
