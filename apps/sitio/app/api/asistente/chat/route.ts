import { NextResponse } from "next/server";
import { addEvent, tecnologia } from "@/lib/agent-events";
import { apiEnVivo, marcarCaida } from "@/lib/en-vivo";
import { responderLocal } from "@/lib/local/motor";
import {
  allowRequest,
  clientIp,
  codigoDe,
  httpStatus,
  rpc,
  RpcError,
  ID_SEGURO,
  turnoDesdeAgente,
  type ChatRequest,
  type Turno,
  type TurnoAgente,
} from "@/lib/asistente";

export const dynamic = "force-dynamic";

const MODOS = new Set(["auto", "conocimiento", "recomendador", "clasificador", "agente"]);

/**
 * Proxy del chat hacia la API por JSON-RPC 2.0 (POST /rpc):
 * - modo "agente" → agente.conversar (tools + salida estructurada + memoria): `conversacion_id` es la
 *   memoria de corto plazo (checkpointer) y `usuario_id`, opcional, la de largo plazo (perfil)
 * - demás modos  → asistente.chat (orquestador: clasificador → herramienta)
 * Limita el uso por IP y publica en el panel de agentes un evento SIN el texto del usuario.
 * Si la API en vivo está apagada (fuera de una demo agendada), responde el modo local (lib/local).
 */
export async function POST(request: Request) {
  let body: Partial<ChatRequest>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
  const mensaje = typeof body.mensaje === "string" ? body.mensaje.trim() : "";
  if (!mensaje || mensaje.length > 800) {
    return NextResponse.json({ error: "Escriba un mensaje de 1 a 800 caracteres." }, { status: 422 });
  }
  const modo = body.modo && MODOS.has(body.modo) ? body.modo : "auto";

  // Sin la API en vivo (fuera de una demo agendada) responde el modo local: base pública, sin costo.
  const api = await apiEnVivo();
  if (!api) return NextResponse.json(responderLocal(mensaje));
  if (!allowRequest(clientIp(request))) {
    return NextResponse.json(
      { error: "Alcanzó el límite de preguntas de esta demostración. Intente de nuevo en unos minutos." },
      { status: 429 },
    );
  }

  try {
    let turno: Turno;
    if (modo === "agente") {
      const conversacion_id = typeof body.conversacion_id === "string" ? body.conversacion_id : "";
      if (!ID_SEGURO.test(conversacion_id)) {
        return NextResponse.json({ error: "Conversación inválida." }, { status: 422 });
      }
      const usuario_id = typeof body.usuario_id === "string" && ID_SEGURO.test(body.usuario_id) ? body.usuario_id : undefined;
      turno = turnoDesdeAgente(
        await rpc<TurnoAgente>(
          api,
          "agente.conversar",
          { mensaje, conversacion_id, ...(usuario_id ? { usuario_id } : {}) },
          90_000,
          codigoDe(request),
        ),
      );
    } else {
      turno = await rpc<Turno>(
        api,
        "asistente.chat",
        { mensaje, modo, skill: body.skill || null, cliente_id: body.cliente_id || null },
        90_000,
        codigoDe(request),
      );
    }
    const tools = turno.traza.filter((p) => p.agente !== "memoria").map((p) => p.accion);
    await addEvent({
      ts: new Date().toISOString(),
      evento: "Chat",
      agente: modo === "agente" ? "agente" : "orquestador",
      herramienta: modo === "agente" ? tools.join(" + ") || "sin tools" : turno.herramienta,
      comando: turno.skill ? `${turno.intencion} + ${turno.skill}` : turno.intencion,
      ok: true,
    });
    await Promise.all(turno.traza.map((p) => tecnologia(p.agente, p.accion, p.ms ? `${Math.round(p.ms)} ms` : undefined)));
    return NextResponse.json({ ...turno, origen: "en-vivo" } satisfies Turno);
  } catch (e) {
    if (e instanceof RpcError) {
      return NextResponse.json({ error: e.message, codigo: e.code }, { status: httpStatus(e.code) });
    }
    // La API se apagó durante la conversación: sigue con el modo local en vez de fallar.
    marcarCaida();
    return NextResponse.json(responderLocal(mensaje));
  }
}
