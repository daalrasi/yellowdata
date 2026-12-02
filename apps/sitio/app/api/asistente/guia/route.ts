import { NextResponse } from "next/server";
import { allowRequest, assistantApiUrl, clientIp, CODIGO_HEADER, codigoDe, type GuiaOut } from "@/lib/asistente";

export const dynamic = "force-dynamic";

/** Caché de 12 h por tipo, tema y número: una guía usa todo el corpus (muchos tokens). */
const HORAS_12 = 12 * 60 * 60 * 1000;
const g = globalThis as unknown as { __guias?: Map<string, { t: number; guia: GuiaOut }> };
const cache: Map<string, { t: number; guia: GuiaOut }> = (g.__guias ??= new Map());

/**
 * Guía de un tema con toda la base pública: POST /resumen o POST /faq de la API, con la página
 * oficial de donde sale cada dato. Solo los fallos de caché cuentan para el límite de uso.
 */
export async function POST(request: Request) {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ error: "El asistente no está conectado todavía." }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { tipo?: unknown; tema?: unknown; n?: unknown } | null;
  const tipo = body?.tipo === "faq" ? "faq" : "resumen";
  const tema = typeof body?.tema === "string" ? body.tema.trim().slice(0, 200) : "";
  const n = Math.min(10, Math.max(3, Number(body?.n) || 5));
  if (!tema) return NextResponse.json({ error: "Elija un tema." }, { status: 422 });
  const codigo = codigoDe(request);

  const clave = `${tipo}|${tema}|${tipo === "faq" ? n : ""}`;
  const guardada = cache.get(clave);
  if (guardada && Date.now() - guardada.t < HORAS_12) return NextResponse.json({ ...guardada.guia, cache: true });
  if (!allowRequest(clientIp(request))) {
    return NextResponse.json({ error: "Alcanzó el límite de esta demostración. Intente en unos minutos." }, { status: 429 });
  }
  try {
    const res = await fetch(`${api}/${tipo}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(codigo ? { [CODIGO_HEADER]: codigo } : {}) },
      body: JSON.stringify({ tema, n }),
      signal: AbortSignal.timeout(180_000),
    });
    const data = (await res.json().catch(() => null)) as (GuiaOut & { detail?: string; detalle?: string }) | null;
    if (!res.ok || !data?.texto) {
      const error = data?.detalle ?? data?.detail ?? "La API no pudo generar la guía.";
      return NextResponse.json({ error }, { status: res.ok ? 502 : res.status });
    }
    const guia = { texto: data.texto, fuentes: data.fuentes ?? [] };
    cache.set(clave, { t: Date.now(), guia });
    return NextResponse.json(guia);
  } catch {
    return NextResponse.json({ error: "La guía tardó demasiado. Intente de nuevo." }, { status: 504 });
  }
}
