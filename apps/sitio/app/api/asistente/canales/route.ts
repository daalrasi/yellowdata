import { NextResponse } from "next/server";
import { allowRequest, assistantApiUrl, clientIp, rpc, RpcError, type CanalesOut } from "@/lib/asistente";

export const dynamic = "force-dynamic";

const SERVICIOS = new Set(["autos", "soat", "hogar", "salud", "vida", "arl", "pqr", "general"]);
const ID_ASEGURADORA = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_RESUMEN = 1000;

/**
 * A dónde llevar a la persona (RPC mercado.canales, SPEC-070): el WhatsApp oficial de SU
 * aseguradora con el resumen del caso ya escrito y las líneas para ese servicio, leídos de las
 * páginas oficiales. No usa el LLM. La API rechaza cédulas, correos y teléfonos en el resumen.
 */
export async function POST(request: Request) {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ error: "El asistente no está conectado todavía." }, { status: 503 });
  if (!allowRequest(`canales:${clientIp(request)}`)) {
    return NextResponse.json({ error: "Alcanzó el límite de esta demostración. Intente en unos minutos." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { aseguradora?: unknown; servicio?: unknown; resumen?: unknown } | null;
  const aseguradora = typeof body?.aseguradora === "string" ? body.aseguradora : "";
  if (!ID_ASEGURADORA.test(aseguradora) || aseguradora.length > 40) {
    return NextResponse.json({ error: "Aseguradora inválida." }, { status: 422 });
  }
  const servicio = typeof body?.servicio === "string" && SERVICIOS.has(body.servicio) ? body.servicio : undefined;
  const resumen = typeof body?.resumen === "string" ? body.resumen.trim().slice(0, MAX_RESUMEN) : "";
  try {
    const data = await rpc<CanalesOut>(api, "mercado.canales", { aseguradora, ...(servicio ? { servicio } : {}), resumen }, 15_000);
    return NextResponse.json(data);
  } catch (e) {
    // -32602: el resumen trae datos personales (correo, teléfono o documento) o un parámetro inválido.
    if (e instanceof RpcError && e.code === -32602) {
      return NextResponse.json(
        { error: "Quita del resumen tu correo, teléfono o número de documento: la aseguradora te los pedirá por su canal." },
        { status: 422 },
      );
    }
    if (e instanceof RpcError && e.code === -32001) return NextResponse.json({ error: "Esa aseguradora no está registrada." }, { status: 404 });
    return NextResponse.json({ error: "No pude consultar los canales de esa aseguradora." }, { status: 502 });
  }
}
