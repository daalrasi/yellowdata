import { NextResponse } from "next/server";
import { addEvent, cleanEvent, latestEvents, resumenEventos } from "@/lib/agent-events";

export const dynamic = "force-dynamic";

/** Lectura pública: últimos eventos saneados para el panel de /casos (o su resumen con ?resumen=1). */
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("resumen")) {
    return NextResponse.json(await resumenEventos(), { headers: { "Cache-Control": "no-store" } });
  }
  const events = await latestEvents();
  return NextResponse.json({ events }, { headers: { "Cache-Control": "no-store" } });
}

/** Escritura privada: solo con el token del equipo (hooks de Claude Code y la CI). */
export async function POST(request: Request) {
  const token = process.env.AGENT_EVENTS_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "Panel sin configurar (falta AGENT_EVENTS_TOKEN)." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${token}`) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 4096) {
    return NextResponse.json({ error: "Evento demasiado grande." }, { status: 413 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }
  const event = cleanEvent(body);
  if (!event) {
    return NextResponse.json({ error: "Faltan 'evento' o 'agente'." }, { status: 422 });
  }
  await addEvent(event);
  return NextResponse.json({ ok: true }, { status: 201 });
}
