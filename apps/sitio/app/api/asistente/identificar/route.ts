import { NextResponse } from "next/server";
import { allowRequest, assistantApiUrl, clientIp, type IdentificacionOut } from "@/lib/asistente";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const TIPOS = new Set(["image/jpeg", "image/png", "application/pdf"]);

/**
 * ¿Con qué aseguradora estoy? (SPEC-071). Reenvía el recibo, la carátula o el extracto a POST
 * /aseguradoras/identificar: la API lo lee en memoria con OCR local (sin LLM) y solo devuelve el
 * nombre de la aseguradora del registro. Ni aquí ni en la API se guarda el documento.
 */
export async function POST(request: Request) {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ error: "El asistente no está conectado todavía." }, { status: 503 });
  if (!allowRequest(`identificar:${clientIp(request)}`)) {
    return NextResponse.json({ error: "Alcanzó el límite de esta demostración. Intente en unos minutos." }, { status: 429 });
  }
  const datos = await request.formData().catch(() => null);
  const archivo = datos?.get("archivo");
  if (!(archivo instanceof File)) return NextResponse.json({ error: "Adjunta el recibo o el documento." }, { status: 422 });
  if (!TIPOS.has(archivo.type)) return NextResponse.json({ error: "Sube una foto o pantallazo (JPG o PNG) o un PDF." }, { status: 422 });
  if (archivo.size === 0 || archivo.size > MAX_BYTES) {
    return NextResponse.json({ error: "El archivo debe pesar menos de 8 MB." }, { status: 422 });
  }
  const envio = new FormData();
  envio.append("archivo", archivo, archivo.name || "documento");
  try {
    const res = await fetch(`${api}/aseguradoras/identificar`, { method: "POST", body: envio, signal: AbortSignal.timeout(60_000) });
    const cuerpo = (await res.json().catch(() => null)) as (IdentificacionOut & { detail?: unknown }) | null;
    if (!res.ok || !cuerpo) {
      const detalle = typeof cuerpo?.detail === "string" ? cuerpo.detail : "No pude leer el documento.";
      return NextResponse.json({ error: detalle }, { status: res.status === 200 ? 502 : res.status });
    }
    return NextResponse.json(cuerpo);
  } catch {
    return NextResponse.json({ error: "La lectura tardó demasiado. Prueba con un pantallazo más liviano." }, { status: 504 });
  }
}
