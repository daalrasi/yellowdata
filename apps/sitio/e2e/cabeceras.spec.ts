import { expect, test, type APIResponse } from "@playwright/test";

/**
 * BASE-003 T12 (SEC-005 R2): el sitio completo (sin AGRO_ONLY) envía las cabeceras de seguridad en todas
 * las respuestas y no publica `x-powered-by`.
 */
function revisar(res: APIResponse) {
  const h = res.headers();
  expect(h["x-content-type-options"]).toBe("nosniff");
  expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(h["permissions-policy"]).toContain("camera=()");
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["strict-transport-security"]).toBe("max-age=15552000");
  expect(h["content-security-policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'");
  expect(h["x-powered-by"]).toBeUndefined();
}

// Limitación conocida: las dos redirecciones de `redirects()` (/apps/agro*) las responde Next sin aplicar
// `headers()`, así que no llevan estas cabeceras (son 308 sin cuerpo hacia una ruta del mismo sitio).
test.describe("cabeceras de seguridad del sitio completo", () => {
  for (const ruta of ["/", "/casos/asistente-seguros"]) {
    test(`página ${ruta}`, async ({ request }) => {
      const res = await request.get(ruta);
      expect(res.status()).toBe(200);
      revisar(res);
    });
  }

  test("estático de /_next/static", async ({ request }) => {
    const html = await (await request.get("/")).text();
    const ruta = html.match(/\/_next\/static\/[^"'\\\s)]+\.(?:js|css)/)?.[0];
    expect(ruta, "la página debe referenciar un estático de Next").toBeTruthy();
    const res = await request.get(ruta!);
    expect(res.status()).toBe(200);
    revisar(res);
  });

  test("/_next/image", async ({ request }) => {
    const res = await request.get("/_next/image?url=%2Ffile.svg&w=64&q=75");
    // Con o sin imagen válida, la respuesta de Next lleva las cabeceras.
    revisar(res);
  });

  test("POST /api/chat", async ({ request }) => {
    const res = await request.post("/api/chat", { data: { messages: [{ role: "user", content: "hola" }] } });
    revisar(res);
  });

  test("ruta 404", async ({ request }) => {
    const res = await request.get("/esta-ruta-no-existe");
    expect(res.status()).toBe(404);
    revisar(res);
  });
});
