import { NextResponse } from "next/server";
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

export async function POST(request: Request) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "El asistente no está configurado todavía. Falta la variable de entorno OPENROUTER_API_KEY en el servidor.",
      },
      { status: 503 },
    );
  }

  let body: { messages?: ChatMessage[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }

  const incoming = Array.isArray(body.messages) ? body.messages : [];
  const trimmed = incoming
    .filter(
      (m): m is ChatMessage =>
        m &&
        (m.role === "user" || m.role === "assistant") &&
        typeof m.content === "string" &&
        m.content.trim().length > 0,
    )
    .slice(-MAX_HISTORY_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

  if (trimmed.length === 0) {
    return NextResponse.json({ error: "Escribe una pregunta primero." }, { status: 400 });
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
