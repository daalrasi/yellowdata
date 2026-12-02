import { NextResponse } from "next/server";
import { assistantApiUrl, ID_SEGURO, rpc } from "@/lib/asistente";

export const dynamic = "force-dynamic";

/** Borra la memoria del agente para una conversación (cuando el usuario la elimina). */
export async function POST(request: Request) {
  const api = assistantApiUrl();
  const { conversacion_id } = await request.json().catch(() => ({ conversacion_id: "" }));
  if (!api || typeof conversacion_id !== "string" || !ID_SEGURO.test(conversacion_id)) {
    return NextResponse.json({ ok: false }, { status: 422 });
  }
  try {
    await rpc(api, "agente.olvidar", { conversacion_id }, 8_000);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
