import { expect, test, type Page } from "@playwright/test";

/**
 * AGR-004 (T8): la app compilada y ejecutada con AGRO_ONLY=1, como en el Droplet pero sin Caddy.
 * Cubre AC1 (demo con banner), AC3 (CSP y cabeceras de la app) y AC4 (sin peticiones externas),
 * y que la CSP estricta no rompe la hidratación, el localStorage ni el cambio de rol.
 */
const ORIGEN = "http://localhost:3461";
const SITIO_PRINCIPAL = "https://yellowdata.com.co";
const DEMO = "/sectores/agro/plataforma";
const NOTA = "Nota e2e agro-solo";

/** Registra violaciones de CSP (evento del navegador y mensajes de consola) y errores de página. */
async function vigilar(page: Page) {
  const violaciones: string[] = [];
  const errores: string[] = [];
  const peticiones: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`CSPVIOLATION ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on("console", (m) => {
    const t = m.text();
    if (/CSPVIOLATION|Content Security Policy|Refused to/i.test(t)) violaciones.push(t);
    if (m.type() === "error") errores.push(t);
  });
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("request", (r) => peticiones.push(r.url()));
  return { violaciones, errores, peticiones };
}

test.describe("rutas del modo AGRO_ONLY", () => {
  test("la demo carga con el banner y los datos ficticios (AC1)", async ({ page }) => {
    const r = await page.goto(DEMO);
    expect(r?.status()).toBe(200);
    await expect(page.getByText("Demo con datos ficticios")).toBeVisible();
    await expect(page.getByRole("link", { name: /Aguacate Hass/ }).first()).toBeVisible();
  });

  test("la página del sector también se sirve", async ({ request }) => {
    expect((await request.get("/sectores/agro", { maxRedirects: 0 })).status()).toBe(200);
  });

  test("/ redirige con 308 a la demo, sin usar el host de la petición", async ({ request }) => {
    const r = await request.get("/", { maxRedirects: 0, headers: { Host: "evil.example" } });
    expect(r.status()).toBe(308);
    expect(r.headers()["location"]).toBe(DEMO);
  });

  test("/casos/... redirige con 308 a yellowdata.com.co sin seguir la redirección", async ({ request }) => {
    const r = await request.get("/casos/asistente-seguros?x=1", { maxRedirects: 0 });
    expect(r.status()).toBe(308);
    expect(r.headers()["location"]).toBe(`${SITIO_PRINCIPAL}/casos/asistente-seguros?x=1`);
  });

  test("el host de la petición nunca llega al destino", async ({ request }) => {
    const r = await request.get("/casos/x", { maxRedirects: 0, headers: { Host: "evil.example", "X-Forwarded-Host": "evil.example" } });
    expect(r.headers()["location"]).toBe(`${SITIO_PRINCIPAL}/casos/x`);
  });

  test("Sec-Fetch-Mode: cors (prefetch de un <Link>) recibe 204 sin Location, con Vary y no-store", async ({ request }) => {
    const r = await request.get("/casos/asistente-seguros", { maxRedirects: 0, headers: { "Sec-Fetch-Mode": "cors" } });
    expect(r.status()).toBe(204);
    expect(r.headers()["location"]).toBeUndefined();
    expect(r.headers()["vary"]).toContain("Sec-Fetch-Mode");
    expect(r.headers()["cache-control"]).toBe("no-store");
  });

  test("Sec-Fetch-Mode: navigate recibe 308 al sitio principal, con Vary y no-store", async ({ request }) => {
    const r = await request.get("/casos/asistente-seguros", { maxRedirects: 0, headers: { "Sec-Fetch-Mode": "navigate" } });
    expect(r.status()).toBe(308);
    expect(r.headers()["location"]).toBe(`${SITIO_PRINCIPAL}/casos/asistente-seguros`);
    expect(r.headers()["vary"]).toContain("Sec-Fetch-Mode");
    expect(r.headers()["cache-control"]).toBe("no-store");
  });

  for (const ruta of ["/api/chat", "/api/asistente/chat", "/api/agent-events", "/api/proyecto", "/api", "/%61pi/chat"]) {
    test(`${ruta} da 404 (no redirige)`, async ({ request }) => {
      for (const metodo of ["get", "post"] as const) {
        const r = await request[metodo](ruta, { maxRedirects: 0 });
        expect(r.status(), `${metodo} ${ruta}`).toBe(404);
        expect(r.headers()["location"]).toBeUndefined();
      }
    });
  }

  // Seguridad (SEC-005): ninguna ruta hostil produce una redirección fuera del sitio principal.
  for (const ruta of ["//evil.com", "/\\evil.com", "/%2F%2Fevil.com", "/casos/%2F%2Fevil.com", "/https://evil.com", "/..%2F..%2Fevil.com"]) {
    test(`sin redirección abierta con ${ruta}`, async ({ request }) => {
      const r = await request.get(ruta, { maxRedirects: 0 });
      const location = r.headers()["location"];
      if (r.status() >= 300 && r.status() < 400) {
        expect(location, ruta).toBeTruthy();
        const destino = new URL(location, ORIGEN);
        expect([ORIGEN, SITIO_PRINCIPAL], `${ruta} -> ${location}`).toContain(destino.origin);
      } else {
        expect(location).toBeUndefined();
      }
    });
  }
});

test.describe("cabeceras de seguridad (AC3)", () => {
  for (const ruta of [DEMO, "/sectores/agro", `${DEMO}/operador`]) {
    test(`${ruta} lleva la CSP con nonce y las demás cabeceras`, async ({ request }) => {
      const r = await request.get(ruta);
      const h = r.headers();
      const csp = h["content-security-policy"];
      expect(csp).toBeTruthy();
      const directivas = csp.split("; ");
      for (const d of ["default-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"]) {
        expect(directivas).toContain(d);
      }
      const script = directivas.find((d) => d.startsWith("script-src"))!;
      expect(script).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
      expect(script).not.toContain("unsafe-inline");
      expect(script).not.toContain("unsafe-eval");
      expect(csp).not.toMatch(/https?:\/\//);
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"]).toContain("camera=()");
      // HSTS lo pone Caddy (en HTTP plano no tiene efecto): la app no lo duplica.
      expect(h["strict-transport-security"]).toBeUndefined();
    });
  }

  test("el nonce cambia en cada petición", async ({ request }) => {
    const nonce = async () => ((await request.get(DEMO)).headers()["content-security-policy"].match(/'nonce-([^']+)'/) ?? [])[1];
    const [a, b] = [await nonce(), await nonce()];
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
  });

  test("las respuestas 404 y las redirecciones también llevan nosniff", async ({ request }) => {
    expect((await request.get("/api/x")).headers()["x-content-type-options"]).toBe("nosniff");
    expect((await request.get("/casos/x", { maxRedirects: 0 })).headers()["x-content-type-options"]).toBe("nosniff");
  });

  test("los archivos estáticos de Next llevan nosniff", async ({ page, request }) => {
    await page.goto(DEMO);
    const css = await page.locator('link[rel="stylesheet"]').first().getAttribute("href");
    expect(css).toBeTruthy();
    const r = await request.get(css!);
    expect(r.status()).toBe(200);
    expect(r.headers()["x-content-type-options"]).toBe("nosniff");
  });
});

test.describe("la demo funciona con la CSP (AC4)", () => {
  test("sin violaciones de CSP, sin errores y sin peticiones externas en todas las vistas", async ({ page }) => {
    const v = await vigilar(page);
    for (const ruta of ["/sectores/agro", DEMO, `${DEMO}/productor`, `${DEMO}/operador`, `${DEMO}/producto/pro-001`]) {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
    }
    expect(v.violaciones).toEqual([]);
    expect(v.errores).toEqual([]);
    const externas = v.peticiones.filter((u) => {
      if (u.startsWith("data:") || u.startsWith("blob:")) return false;
      const url = new URL(u);
      return url.origin !== ORIGEN || url.pathname.startsWith("/api");
    });
    expect(externas, `peticiones no permitidas:\n${externas.join("\n")}`).toEqual([]);
    expect(v.peticiones.length).toBeGreaterThan(0);
  });

  test("hidrata, cambia de rol y guarda en localStorage", async ({ page }) => {
    const v = await vigilar(page);
    await page.goto(DEMO);
    await page.waitForLoadState("networkidle");

    // Hidratación: una interacción de React (el filtro de búsqueda) responde.
    await page.getByLabel("Buscar productos").fill("aguacate");
    await expect(page.getByRole("link", { name: /Aguacate Hass/ }).first()).toBeVisible();

    // Guardado: enviar una oferta escribe en localStorage y sobrevive a una recarga.
    await page.getByRole("link", { name: /Aguacate Hass/ }).first().click();
    await page.getByLabel("Cantidad (kg)").fill("50");
    await page.getByLabel("Ruta de entrega").selectOption({ index: 1 });
    await page.getByLabel(/Nota para el productor/).fill(NOTA);
    await page.getByRole("button", { name: "Enviar oferta" }).click();
    await expect(page.getByText("Oferta enviada · pendiente")).toBeVisible();
    const claves = await page.evaluate(() => Object.keys(localStorage));
    expect(claves.length).toBeGreaterThan(0);

    // Cambio de rol: el productor ve la oferta enviada por el comprador.
    await page.getByRole("link", { name: "Productor", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Panel del productor" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: NOTA })).toHaveCount(1);
    await page.reload();
    await expect(page.getByRole("listitem").filter({ hasText: NOTA })).toHaveCount(1);

    await page.getByRole("link", { name: "Operador", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Panel del operador" })).toBeVisible();

    expect(v.violaciones).toEqual([]);
    expect(v.errores).toEqual([]);
  });

  test("a 375 px no hay violaciones de CSP ni scroll horizontal", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const v = await vigilar(page);
    await page.goto(DEMO);
    await page.waitForLoadState("networkidle");
    const [ancho, visible] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(ancho).toBeLessThanOrEqual(visible);
    expect(v.violaciones).toEqual([]);
  });

  test("los enlaces del Navbar hacia el sitio principal no se prefetchean fuera del origen y el clic llega a yellowdata.com.co", async ({ page }) => {
    const v = await vigilar(page);
    // No se depende de la red: se corta cualquier salida al sitio principal y se mira el intento.
    await page.route(`${SITIO_PRINCIPAL}/**`, (ruta) => ruta.abort());
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(DEMO);
    await page.waitForLoadState("networkidle");
    expect(v.peticiones.filter((u) => u.startsWith(SITIO_PRINCIPAL))).toEqual([]);
    expect(v.violaciones).toEqual([]);
    const intento = page.waitForRequest(`${SITIO_PRINCIPAL}/casos/asistente-seguros`);
    await page.getByRole("navigation").getByRole("link", { name: "Casos" }).first().click();
    await intento;
  });
});
