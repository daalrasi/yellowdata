import { NextResponse } from "next/server";
import { allowRequest, assistantApiUrl, clientIp, CODIGO_HEADER, codigoDe } from "@/lib/asistente";

export const dynamic = "force-dynamic";

/**
 * Sugerencias de la IA: «lo que más preguntan» sobre una sección, generado por el LLM de la API
 * (POST /faq) a partir de la base pública. Cada sección se genera una vez y queda en caché
 * 12 horas en este proceso: no se gastan tokens en cada turno.
 */

const TEMAS: Record<string, string> = {
  canales_y_servicio: "Canales de atención y servicio al cliente",
  movilidad: "Seguros de movilidad (SOAT y vehículos)",
  hogar_y_mascotas: "Seguros de hogar, arrendamiento y mascotas",
  vida_y_ahorro: "Seguros de vida, accidentes y ahorro",
  salud: "Seguros de salud",
  arl: "ARL Seguros Bolívar",
  seguros_davivienda: "Seguros para clientes Davivienda",
  general: "Seguros Bolívar en general (quiénes son y qué ofrecen a personas)",
};

const VIGENCIA_MS = 12 * 60 * 60 * 1000;
const g = globalThis as unknown as { __sugerencias?: Map<string, { ts: number; preguntas: string[] }> };
const cache = (g.__sugerencias ??= new Map());

export async function GET(request: Request) {
  const seccion = new URL(request.url).searchParams.get("seccion") ?? "general";
  const tema = TEMAS[seccion] ?? TEMAS.general;
  const guardado = cache.get(tema);
  if (guardado && Date.now() - guardado.ts < VIGENCIA_MS) {
    return NextResponse.json({ seccion, preguntas: guardado.preguntas, cache: true });
  }

  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ seccion, preguntas: [] });
  if (!allowRequest(clientIp(request))) return NextResponse.json({ seccion, preguntas: [] }, { status: 429 });
  const codigo = codigoDe(request);

  try {
    const res = await fetch(`${api}/faq`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(codigo ? { [CODIGO_HEADER]: codigo } : {}) },
      body: JSON.stringify({ tema, n: 4 }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return NextResponse.json({ seccion, preguntas: [] });
    const body = (await res.json()) as { texto?: string };
    const preguntas = [...(body.texto ?? "").matchAll(/\*\*P:\s*(.+?)\*\*/g)]
      .map((m) => m[1].trim())
      .filter((p) => p.length > 8 && p.length < 140)
      .slice(0, 4);
    if (preguntas.length) cache.set(tema, { ts: Date.now(), preguntas });
    return NextResponse.json({ seccion, preguntas, cache: false });
  } catch {
    return NextResponse.json({ seccion, preguntas: [] });
  }
}
