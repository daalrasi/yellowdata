import { NextResponse } from "next/server";
import { CODIGO_HEADER, codigoDe, type AccesoEstado } from "@/lib/asistente";

import { apiEnVivo } from "@/lib/en-vivo";

export const dynamic = "force-dynamic";

/**
 * ¿Sirve el código de acceso? (SPEC-072). Consulta GET /acceso/estado sin gastar mensajes: la página
 * lo usa al escribir el código y para mostrar cuántos mensajes quedan.
 */
export async function GET(request: Request) {
  // En modo local no se gasta nada: no se pide código.
  const api = await apiEnVivo();
  if (!api) return NextResponse.json({ obligatorio: false, valido: true } satisfies AccesoEstado);
  const codigo = codigoDe(request);
  try {
    const res = await fetch(`${api}/acceso/estado`, {
      headers: codigo ? { [CODIGO_HEADER]: codigo } : {},
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (res.status === 404) return NextResponse.json({ obligatorio: false, valido: true } satisfies AccesoEstado);
    return NextResponse.json((await res.json()) as AccesoEstado);
  } catch {
    return NextResponse.json({ error: "No pude verificar el código." }, { status: 502 });
  }
}
