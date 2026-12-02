import { NextResponse } from "next/server";
import { assistantApiUrl } from "@/lib/asistente";

export const dynamic = "force-dynamic";

/** Temas de la base pública (GET /temas de la API), para las guías. */
export async function GET() {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json([], { status: 503 });
  try {
    const res = await fetch(`${api}/temas`, { signal: AbortSignal.timeout(10_000) });
    const temas = (await res.json().catch(() => [])) as unknown;
    return NextResponse.json(Array.isArray(temas) ? temas.filter((t) => typeof t === "string") : []);
  } catch {
    return NextResponse.json([], { status: 502 });
  }
}
