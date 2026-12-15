import { NextResponse } from "next/server";
import { responderProcesoLocal } from "@/lib/process-local";
import { buildProcessSystemPrompt } from "@/lib/process-steps";

// Uses OpenRouter (https://openrouter.ai) so we can call a $0-cost model —
// several providers publish ":free" variants there. Swap OPENROUTER_MODEL in
// your env if the default one gets deprecated or rate-limited.
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "meta-llama/llama-3.1-8b-instruct:free";
const MAX_HISTORY_MESSAGES = 12;

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// Tope del cuerpo: 12 mensajes de 2000 caracteres caben de sobra. Se revisa por `content-length` y, como esa
// cabecera puede faltar o mentir, también leyendo el cuerpo de verdad (se corta al pasar el tope).
const MAX_BODY_BYTES = 32 * 1024;

/** Lee el cuerpo como texto sin pasar de `max` bytes; devuelve null si lo pasa. */
async function leerCuerpoLimitado(request: Request, max: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    partes.push(value);
  }
  return Buffer.concat(partes).toString("utf8");
}

export async function POST(request: Request) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  const demasiado = () => NextResponse.json({ error: "La solicitud es demasiado grande." }, { status: 413 });

  const declarado = Number(request.headers.get("content-length"));
  if (Number.isFinite(declarado) && declarado > MAX_BODY_BYTES) return demasiado();
  const texto = await leerCuerpoLimitado(request, MAX_BODY_BYTES);
  if (texto === null) return demasiado();

  let body: { messages?: unknown };
  try {
    const dato: unknown = JSON.parse(texto);
    // Debe ser un objeto: `null`, un arreglo o un número no tienen `messages`.
    if (dato === null || typeof dato !== "object" || Array.isArray(dato)) throw new Error("no es un objeto");
    body = dato as { messages?: unknown };
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  // Se recorta antes de filtrar: un arreglo enorme no se recorre entero.
  const incoming: unknown[] = Array.isArray(body.messages) ? body.messages.slice(-MAX_HISTORY_MESSAGES) : [];
  const trimmed = incoming
    .filter(
      (m): m is ChatMessage =>
        typeof m === "object" &&
        m !== null &&
        ((m as ChatMessage).role === "user" || (m as ChatMessage).role === "assistant") &&
        typeof (m as ChatMessage).content === "string" &&
        (m as ChatMessage).content.trim().length > 0,
    )
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  if (trimmed.length === 0) {
    return NextResponse.json({ error: "Escribe una pregunta primero." }, { status: 400 });
  }

  // BASE-003 R3: sin clave no hay error visible; responde el modo local (sin LLM y sin costo).
  if (!apiKey) {
    const ultima = [...trimmed].reverse().find((m) => m.role === "user");
    return NextResponse.json({ reply: responderProcesoLocal(ultima?.content ?? "") });
  }

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        // OpenRouter asks for these two headers to identify free-tier traffic.
        "HTTP-Referer": process.env.SITE_URL ?? "https://yellowdata.com",
        "X-Title": "Yellow Data - Asistente de proceso",
      },
      body: JSON.stringify({
        model: process.env.OPENROUTER_MODEL ?? DEFAULT_MODEL,
        messages: [{ role: "system", content: buildProcessSystemPrompt() }, ...trimmed],
        temperature: 0.4,
        max_tokens: 400,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("OpenRouter error:", response.status, detail);
      return NextResponse.json(
        { error: "El asistente no pudo responder en este momento. Intenta de nuevo en unos segundos." },
        { status: 502 },
      );
    }

    const data = await response.json();
    const reply: string | undefined = data?.choices?.[0]?.message?.content;

    if (!reply) {
      return NextResponse.json(
        { error: "El asistente no devolvió una respuesta válida." },
        { status: 502 },
      );
    }

    return NextResponse.json({ reply });
  } catch (err) {
    console.error("Chat route error:", err);
    return NextResponse.json(
      { error: "Ocurrió un error de conexión con el asistente." },
      { status: 500 },
    );
  }
}
