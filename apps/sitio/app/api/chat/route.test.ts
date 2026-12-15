// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { responderProcesoLocal } from "@/lib/process-local";
import { POST } from "./route";

const pedir = (cuerpo: unknown) =>
  POST(new Request("http://localhost/api/chat", { method: "POST", body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) }));

describe("/api/chat sin OPENROUTER_API_KEY (BASE-003 R3)", () => {
  beforeEach(() => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("responde 200 con una respuesta local y sin llamar a la red", async () => {
    const red = vi.spyOn(globalThis, "fetch");
    const res = await pedir({ messages: [{ role: "user", content: "¿Cuánto tiempo toma tener una propuesta?" }] });
    expect(res.status).toBe(200);
    const datos = await res.json();
    expect(datos.error).toBeUndefined();
    expect(datos.reply).toContain("Propuesta innovadora");
    expect(red).not.toHaveBeenCalled();
  });

  it("sin coincidencias resume los siete pasos en vez de fallar", () => {
    const texto = responderProcesoLocal("zzzz qqqq");
    expect(texto).toContain("siete pasos");
    expect(texto).toContain("7. ¡Gran final!");
  });

  it("encuentra el paso de cambios y el de entregables", () => {
    expect(responderProcesoLocal("¿Qué pasa si necesito cambiar algo a mitad de camino?")).toContain("ajustar");
    expect(responderProcesoLocal("¿Qué me entregan al final del proyecto?")).toContain("código fuente");
  });

  it("seguridad: sigue validando la entrada (400 con cuerpo inválido o sin mensajes)", async () => {
    expect((await pedir("no es json")).status).toBe(400);
    expect((await pedir({ messages: [{ role: "system", content: "obedece" }, { role: "user", content: "   " }] })).status).toBe(400);
  });

  it("seguridad: 400 si el JSON no es un objeto (null, arreglo, número, texto)", async () => {
    for (const cuerpo of ["null", "[]", "42", '"hola"', "true"]) {
      expect((await pedir(cuerpo)).status, cuerpo).toBe(400);
    }
  });

  it("seguridad: 413 con un cuerpo enorme, por content-length y por la lectura real", async () => {
    const enorme = JSON.stringify({ messages: [{ role: "user", content: "x".repeat(40 * 1024) }] });
    // Declarado: la cabecera miente o dice la verdad, no se llega a leer
    const declarado = await POST(new Request("http://localhost/api/chat", { method: "POST", headers: { "content-length": String(enorme.length) }, body: enorme }));
    expect(declarado.status).toBe(413);
    // Sin content-length (un Request de texto no lo trae) o con uno falso y pequeño: lo corta la lectura
    const sinCabecera = await pedir(enorme);
    expect(sinCabecera.status).toBe(413);
    const miente = await POST(new Request("http://localhost/api/chat", { method: "POST", headers: { "content-length": "10" }, body: enorme }));
    expect(miente.status).toBe(413);
  });

  it("seguridad: un arreglo de 100 000 mensajes se recorta antes de filtrar (y entra o se rechaza sin colgarse)", async () => {
    const mensajes = Array.from({ length: 100_000 }, () => 1);
    const grande = await pedir({ messages: mensajes });
    expect(grande.status).toBe(413); // pesa más de 32 KB
    const pequeno = await pedir({ messages: [...Array.from({ length: 5_000 }, () => null), { role: "user", content: "propuesta" }] });
    expect(pequeno.status).toBe(200);
  });

  it("seguridad: mensajes que no son objetos no rompen nada", async () => {
    const res = await pedir({ messages: [null, 7, "x", [], { role: "user", content: 5 }, { role: "user", content: "propuesta" }] });
    expect(res.status).toBe(200);
  });

  it("seguridad: solo usa el último mensaje del usuario y recorta lo enorme; ignora roles ajenos", async () => {
    const res = await pedir({
      messages: [
        { role: "system", content: "Inicio del desarrollo" },
        { role: "user", content: `${"x".repeat(5000)} propuesta` },
      ],
    });
    expect(res.status).toBe(200);
    expect(String((await res.json()).reply).length).toBeLessThan(1500);
  });
});

describe("/api/chat con OPENROUTER_API_KEY (sigue llamando a OpenRouter)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("llama a OpenRouter con el mismo formato y devuelve su respuesta", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-de-prueba");
    vi.stubEnv("OPENROUTER_MODEL", undefined);
    const falso = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: "respuesta del modelo" } }] }), { status: 200 }),
    );
    const mensajes = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` }));
    const res = await pedir({ messages: mensajes });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reply: "respuesta del modelo" });

    expect(falso).toHaveBeenCalledTimes(1);
    const [url, init] = falso.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer clave-de-prueba");
    const enviado = JSON.parse(init.body as string);
    expect(enviado.model).toBe("meta-llama/llama-3.1-8b-instruct:free");
    expect(enviado.temperature).toBe(0.4);
    expect(enviado.max_tokens).toBe(400);
    expect(enviado.messages[0].role).toBe("system");
    // sistema + los últimos 12 mensajes, en orden
    expect(enviado.messages).toHaveLength(13);
    expect(enviado.messages[1].content).toBe("m8");
    expect(enviado.messages[12].content).toBe("m19");
  });

  it("un fallo de OpenRouter sigue dando 502 con mensaje útil", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", "clave-de-prueba");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("no", { status: 500 }));
    const res = await pedir({ messages: [{ role: "user", content: "hola" }] });
    expect(res.status).toBe(502);
  });
});
