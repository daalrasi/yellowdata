import { NextResponse } from "next/server";
import { allowRequest, assistantApiUrl, clientIp, rpc, RpcError, type ComparacionOut, type OfertaMercado } from "@/lib/asistente";

export const dynamic = "force-dynamic";

const MAX_CONSULTA = 300;
const MAX_OFERTAS = 6;
const MAX_TEXTO = 320;

interface FragmentoRpc { url: string; titulo: string; texto: string }
interface OfertaRpc { aseguradora: string; nombre: string; fragmentos: FragmentoRpc[] }

/**
 * ¿Qué aseguradoras publican algo sobre el caso? (RPC mercado.comparar, SPEC-069). La misma
 * consulta en el corpus público de cada aseguradora, sin LLM: devuelve el pasaje más cercano de
 * cada una con su página. No dice que una póliza cubra el caso: eso solo lo confirma la aseguradora.
 */
export async function POST(request: Request) {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ error: "El asistente no está conectado todavía." }, { status: 503 });
  if (!allowRequest(`comparar:${clientIp(request)}`)) {
    return NextResponse.json({ error: "Alcanzó el límite de esta demostración. Intente en unos minutos." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { consulta?: unknown } | null;
  const consulta = typeof body?.consulta === "string" ? body.consulta.trim().slice(0, MAX_CONSULTA) : "";
  if (consulta.length < 2) return NextResponse.json({ error: "Cuéntame qué pasó para buscarlo." }, { status: 422 });
  try {
    const r = await rpc<{ consulta: string; ofertas: OfertaRpc[] }>(api, "mercado.comparar", { consulta, por_aseguradora: 1 }, 30_000);
    const ofertas: OfertaMercado[] = r.ofertas
      .filter((o) => o.fragmentos.length > 0)
      .slice(0, MAX_OFERTAS)
      .map((o) => {
        const f = o.fragmentos[0];
        const texto = f.texto.replace(/\s+/g, " ").trim();
        return {
          aseguradora: o.aseguradora,
          nombre: o.nombre,
          titulo: f.titulo,
          url: f.url,
          texto: texto.length > MAX_TEXTO ? `${texto.slice(0, MAX_TEXTO - 1)}…` : texto,
        };
      });
    const out: ComparacionOut = { consulta, ofertas };
    return NextResponse.json(out);
  } catch (e) {
    if (e instanceof RpcError && e.code === -32002) {
      return NextResponse.json({ error: "Todavía no hay información de otras aseguradoras cargada." }, { status: 503 });
    }
    if (e instanceof RpcError && e.code === -32602) return NextResponse.json({ error: "No pude buscar esa consulta." }, { status: 422 });
    return NextResponse.json({ error: "No pude comparar las aseguradoras ahora." }, { status: 502 });
  }
}
