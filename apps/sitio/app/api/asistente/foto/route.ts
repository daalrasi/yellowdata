import { NextResponse } from "next/server";
import { tecnologia } from "@/lib/agent-events";
import { allowRequest, assistantApiUrl, clientIp, CODIGO_HEADER, codigoDe } from "@/lib/asistente";

export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;
const TIPOS = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Foto → ¿qué hago? Reenvía la imagen a POST /fotos de la API: YOLO26L corre en el servidor del
 * asistente, difumina a las personas y sugiere el seguro; el recomendador es local. Sin código de
 * acceso no hay Claude ni tokens (interpretar=false, responder=false). Con código, Claude entiende la
 * escena y el asistente responde, y gasta los mensajes de ese código. La foto no se guarda ni aquí
 * ni en la API.
 */
export async function POST(request: Request) {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ error: "El asistente no está conectado todavía." }, { status: 503 });
  if (!allowRequest(clientIp(request))) {
    return NextResponse.json({ error: "Alcanzó el límite de esta demostración. Intente en unos minutos." }, { status: 429 });
  }
  const datos = await request.formData().catch(() => null);
  const archivo = datos?.get("archivo");
  if (!(archivo instanceof File)) return NextResponse.json({ error: "Adjunte una foto." }, { status: 422 });
  if (!TIPOS.has(archivo.type)) return NextResponse.json({ error: "La foto debe ser JPG, PNG o WebP." }, { status: 422 });
  if (archivo.size === 0 || archivo.size > MAX_BYTES) {
    return NextResponse.json({ error: "La foto debe pesar entre 1 byte y 8 MB." }, { status: 422 });
  }
  const envio = new FormData();
  envio.append("archivo", archivo, archivo.name || "foto.jpg");
  const codigo = codigoDe(request);
  const enviar = (conIA: boolean) =>
    fetch(`${api}/fotos?interpretar=${conIA}&responder=false&devolver_imagen=true`, {
      method: "POST",
      body: envio,
      headers: conIA && codigo ? { [CODIGO_HEADER]: codigo } : {},
      signal: AbortSignal.timeout(120_000),
    });
  try {
    let res = await enviar(!!codigo);
    // Código rechazado o sin mensajes: la foto igual se analiza gratis, solo con YOLO.
    if (codigo && [401, 402, 403, 429].includes(res.status)) res = await enviar(false);
    const cuerpo = await res.json().catch(() => null);
    if (!res.ok) {
      // La API del curso responde con `detalle`; FastAPI por defecto, con `detail`.
      const texto = cuerpo?.detalle ?? cuerpo?.detail;
      const detalle =
        res.status === 503
          ? "La lectura de fotos con IA no está disponible en este ambiente. Puede subir un recibo o carátula para identificar su aseguradora."
          : typeof texto === "string"
            ? texto
            : "La API no pudo analizar la foto.";
      return NextResponse.json({ error: detalle }, { status: res.status });
    }
    const objetos = Array.isArray(cuerpo?.detecciones) ? cuerpo.detecciones.length : 0;
    await tecnologia(
      "yolo26l", "detección de objetos",
      `${objetos} objetos · ${Math.round(Number(cuerpo?.tiempo_inferencia_ms) || 0)} ms · ${cuerpo?.personas_difuminadas ?? 0} personas difuminadas`,
    );
    if (cuerpo?.escena) await tecnologia("claude-vision", "lectura de la escena", `confianza ${cuerpo.escena.confianza ?? "?"}`);
    return NextResponse.json(cuerpo);
  } catch {
    return NextResponse.json({ error: "El análisis tardó demasiado. Intente con una foto más liviana." }, { status: 504 });
  }
}
