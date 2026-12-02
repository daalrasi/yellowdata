import { NextResponse } from "next/server";
import { assistantApiUrl, rpc, type AseguradoraInfo } from "@/lib/asistente";

export const dynamic = "force-dynamic";

/** Caché de 1 h: el registro solo cambia cuando el equipo corre `make mercado`. */
const HORA = 60 * 60 * 1000;
const g = globalThis as unknown as { __aseguradoras?: { t: number; lista: AseguradoraInfo[] } };

/**
 * Aseguradoras del registro (RPC mercado.aseguradoras, SPEC-069/070). Las que tienen información
 * pública capturada van primero; las demás se muestran igual, para llevar a su sitio oficial.
 */
export async function GET() {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json([], { status: 503 });
  if (g.__aseguradoras && Date.now() - g.__aseguradoras.t < HORA) return NextResponse.json(g.__aseguradoras.lista);
  try {
    const filas = await rpc<AseguradoraInfo[]>(api, "mercado.aseguradoras", {}, 15_000);
    const lista = filas
      .filter((a) => a.sitio)
      .map(({ id, nombre, sitio, activo, documentos }) => ({ id, nombre, sitio, activo, documentos }))
      .sort((a, b) => Number(b.documentos > 0) - Number(a.documentos > 0) || a.nombre.localeCompare(b.nombre, "es"));
    g.__aseguradoras = { t: Date.now(), lista };
    return NextResponse.json(lista);
  } catch {
    return NextResponse.json([], { status: 502 });
  }
}
