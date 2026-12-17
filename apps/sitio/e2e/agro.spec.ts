import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ORIGEN = "http://localhost:3460";
const NOTA = "Nota e2e de prueba";
const SECTOR = "/sectores/agro";
const DEMO = "/sectores/agro/plataforma";

const aNumero = (t: string | null) => Number((t ?? "").replace(/[^\d]/g, ""));

async function indicador(page: Page, etiqueta: RegExp): Promise<number> {
  const dd = page.locator("dt", { hasText: etiqueta }).locator("xpath=following-sibling::dd");
  return aNumero(await dd.textContent());
}

/** Presiona Tab hasta que el elemento enfocado cumpla la condición (se evalúa en el navegador). */
async function tabHasta(page: Page, cond: string, max = 80) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    const ok = await page.evaluate(`(() => { const el = document.activeElement; return !!el && (${cond}); })()`);
    if (ok) return;
  }
  throw new Error(`No se llegó con Tab a: ${cond}`);
}

test("AC1 + AC5: recorrido comprador → productor → operador sin errores ni peticiones externas", async ({ page }) => {
  const errores: string[] = [];
  const peticiones: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errores.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  page.on("request", (r) => peticiones.push(r.url()));

  // Comprador: busca, abre el detalle y envía una oferta.
  await page.goto("/sectores/agro/plataforma");
  await page.getByLabel("Buscar productos").fill("aguacate");
  await page.getByRole("link", { name: /Aguacate Hass/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Aguacate Hass" })).toBeVisible();
  await page.getByLabel("Cantidad (kg)").fill("50");
  const rutas = page.getByLabel("Ruta de entrega");
  await rutas.selectOption({ index: 1 });
  await page.getByLabel(/Nota para el productor/).fill(NOTA);
  await expect(page.getByTestId("total-estimado")).not.toHaveText("—");
  await page.getByRole("button", { name: "Enviar oferta" }).click();
  await expect(page.getByText("Oferta enviada · pendiente")).toBeVisible();

  // Operador: valores antes de aceptar.
  await page.getByRole("link", { name: "Operador" }).click();
  await expect(page.getByRole("heading", { name: "Panel del operador" })).toBeVisible();
  const ventasAntes = await indicador(page, /Ventas del mes/);
  const comisionAntes = await indicador(page, /Comisiones/);

  // Productor: acepta la oferta enviada (la que lleva la nota).
  await page.getByRole("link", { name: "Productor" }).click();
  await expect(page.getByRole("heading", { name: "Panel del productor" })).toBeVisible();
  const tarjeta = page.getByRole("listitem").filter({ hasText: NOTA });
  await expect(tarjeta).toHaveCount(1);
  await tarjeta.getByRole("button", { name: /Aceptar/ }).click();
  await expect(tarjeta.getByText("aceptada")).toBeVisible();

  // Operador: ventas y comisiones subieron.
  await page.getByRole("link", { name: "Operador" }).click();
  expect(await indicador(page, /Ventas del mes/)).toBeGreaterThan(ventasAntes);
  expect(await indicador(page, /Comisiones/)).toBeGreaterThan(comisionAntes);

  // AC5: solo el mismo origen y nada hacia /api.
  const externas = peticiones.filter((u) => {
    if (u.startsWith("data:") || u.startsWith("blob:")) return false;
    const url = new URL(u);
    return url.origin !== ORIGEN || url.pathname.startsWith("/api");
  });
  expect(externas, `peticiones no permitidas:\n${externas.join("\n")}`).toEqual([]);
  expect(peticiones.length).toBeGreaterThan(0);
  // AC1: sin errores de consola ni de página.
  expect(errores).toEqual([]);
});

test.describe("AC6 a 375 px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  const sinDesborde = async (page: Page) => {
    const [ancho, visible] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(ancho).toBeLessThanOrEqual(visible);
  };

  for (const ruta of [SECTOR, DEMO, `${DEMO}/productor`, `${DEMO}/operador`, `${DEMO}/producto/pro-001`]) {
    test(`sin scroll horizontal en ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      await sinDesborde(page);
    });
  }

  test("las cifras de los indicadores del operador se ven completas", async ({ page }) => {
    await page.goto("/sectores/agro/plataforma/operador");
    await page.waitForLoadState("networkidle");
    const medidas = await page.$$eval("[data-indicador]", (els) =>
      els.map((el) => ({ texto: el.textContent, scroll: el.scrollWidth, cliente: el.clientWidth })),
    );
    expect(medidas.length).toBe(4);
    for (const m of medidas) expect(m.scroll, `cifra cortada: ${m.texto}`).toBeLessThanOrEqual(m.cliente);
  });

  // ERR-004 (L-004): montos y cifras nunca se recortan. Los elementos son de bloque, así que
  // scrollWidth > clientWidth delata cualquier recorte (truncate, overflow-hidden, columnas angostas).
  for (const ruta of [DEMO, `${DEMO}/producto/pro-001`, `${DEMO}/productor`, `${DEMO}/operador`]) {
    test(`ninguna cifra (data-indicador / data-cifra) se corta en ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      const medidas = await page.$$eval("[data-indicador], [data-cifra]", (els) =>
        els.map((el) => ({ texto: el.textContent, scroll: el.scrollWidth, cliente: el.clientWidth })),
      );
      expect(medidas.length, "la vista debe tener cifras marcadas").toBeGreaterThan(0);
      for (const m of medidas) {
        expect(m.cliente, `cifra sin ancho medible: ${m.texto}`).toBeGreaterThan(0);
        expect(m.scroll, `cifra cortada: ${m.texto}`).toBeLessThanOrEqual(m.cliente);
      }
    });
  }

  test("sin scroll horizontal con la hoja de filtros abierta y en la ficha de 4 pasos", async ({ page }) => {
    await page.goto("/sectores/agro/plataforma");
    await page.getByRole("button", { name: /Filtros/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await sinDesborde(page);
    await page.keyboard.press("Escape");

    await page.goto("/sectores/agro/plataforma/productor");
    await page.getByRole("tab", { name: "Nueva ficha" }).click();
    await sinDesborde(page);
  });
});

for (const ancho of [375, 1280]) {
  test.describe(`AC6 teclado a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 812 } });

    test("tarjeta con Enter, oferta solo con teclado", async ({ page }) => {
      await page.goto("/sectores/agro/plataforma");
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'A' && el.getAttribute('href')?.startsWith('/sectores/agro/plataforma/producto/')`);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/sectores\/agro\/plataforma\/producto\/pro-\d+/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      await tabHasta(page, `el.tagName === 'INPUT' && /cantidad/i.test(el.labels?.[0]?.textContent ?? '')`);
      await page.keyboard.type("20");
      await tabHasta(page, `el.tagName === 'BUTTON' && /Enviar oferta/.test(el.textContent ?? '')`);
      await page.keyboard.press("Enter");
      await expect(page.getByText("Oferta enviada · pendiente")).toBeVisible();
    });

    test("la hoja de filtros se abre y cierra con teclado y Escape devuelve el foco", async ({ page }) => {
      await page.goto("/sectores/agro/plataforma");
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'BUTTON' && /Filtros/.test(el.textContent ?? '')`);
      await page.keyboard.press("Enter");
      const dialogo = page.getByRole("dialog", { name: "Filtros" });
      await expect(dialogo).toBeVisible();
      expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
      // El foco queda atrapado: varias tabulaciones no salen del diálogo.
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialogo).toBeHidden();
      await expect(page.getByRole("button", { name: /Filtros/ })).toBeFocused();
    });

    test("cambia de rol con teclado", async ({ page }) => {
      await page.goto("/sectores/agro/plataforma");
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'A' && el.textContent?.trim() === 'Productor'`);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/sectores\/agro\/plataforma\/productor$/);
      await expect(page.getByRole("link", { name: "Productor" })).toHaveAttribute("aria-current", "page");
    });
  });
}

test.describe("Accesibilidad (axe)", () => {
  for (const ruta of [SECTOR, DEMO, `${DEMO}/producto/pro-001`, `${DEMO}/productor`, `${DEMO}/operador`]) {
    test(`sin violaciones serias o críticas en ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      // El logotipo de marca está exento del contraste mínimo (WCAG 1.4.3, logotipos).
      const r = await new AxeBuilder({ page }).exclude("[data-logotipo]").withTags(["wcag2a", "wcag2aa"]).analyze();
      const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
});

// AGR-003: la demo vive dentro de la sección del sector, con la navegación del sitio.
const RUTAS_SECCION = [SECTOR, DEMO, `${DEMO}/productor`, `${DEMO}/operador`, `${DEMO}/producto/pro-001`];

test.describe("AGR-003 · sección del sector", () => {
  // Es la misma prueba que pide ERR-005 T3 (Navbar presente en cada pantalla de la sección).
  for (const ruta of RUTAS_SECCION) {
    test(`ERR-005 T3 / AC1: Navbar y Footer del sitio presentes en ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await expect(page.getByRole("link", { name: "Yellow Data - inicio" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Secciones del sector" })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
    });
  }

  // AGR-004: sin AGRO_ONLY el sitio de cPanel no cambia (el modo agro no se filtra al sitio completo).
  test("sin AGRO_ONLY: sin CSP agro, / no redirige y las demás rutas no salen del sitio", async ({ request }) => {
    const raiz = await request.get("/", { maxRedirects: 0 });
    expect(raiz.status()).toBe(200);
    expect(raiz.headers()["location"]).toBeUndefined();
    // Sin AGRO_ONLY solo hay la CSP mínima (BASE-003 T12): sin nonce ni script-src de la CSP agro.
    const csp = raiz.headers()["content-security-policy"] ?? "";
    expect(csp).not.toMatch(/nonce-|script-src|default-src/);
    const casos = await request.get("/casos/asistente-seguros", { maxRedirects: 0 });
    expect(casos.status()).toBe(200);
    expect(casos.headers()["content-security-policy"] ?? "").not.toMatch(/nonce-|script-src|default-src/);
  });

  test("las pestañas marcan la página actual", async ({ page }) => {
    await page.goto(SECTOR);
    await expect(page.getByRole("link", { name: "El sector" })).toHaveAttribute("aria-current", "page");
    await page.goto(`${DEMO}/operador`);
    await expect(page.getByRole("link", { name: "Plataforma Agro (demo)" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Sectores" }).first()).toHaveAttribute("aria-current", "page");
  });

  test("AC2: /apps/agro y /apps/agro/operador responden 308 a las rutas nuevas", async ({ request }) => {
    for (const [origen, destino] of [
      ["/apps/agro", DEMO],
      ["/apps/agro/operador", `${DEMO}/operador`],
    ]) {
      const r = await request.get(origen, { maxRedirects: 0 });
      expect(r.status(), origen).toBe(308);
      expect(new URL(r.headers()["location"], ORIGEN).pathname).toBe(destino);
    }
  });

  test("AC6: la redirección no acepta destinos externos", async ({ request }) => {
    const rutas = [
      "/apps/agro?next=https://ejemplo.com",
      "/apps/agro/https:%2F%2Fejemplo.com",
      "/apps/agro/%2F%2Fejemplo.com",
      "/apps/agro/\\ejemplo.com",
      "/apps/agro//ejemplo.com",
    ];
    for (const ruta of rutas) {
      // Next normaliza primero la doble barra (`//` -> `/`) con su propio 308 y recién después aplica
      // nuestra regla: se sigue la cadena a mano (máx. 3 saltos) y cada salto debe ser 308 y del mismo sitio.
      let actual = ruta;
      let llegoADemo = false;
      for (let salto = 0; salto < 3 && !llegoADemo; salto++) {
        const r = await request.get(actual, { maxRedirects: 0 });
        expect(r.status(), `${actual} (salto ${salto + 1}) debe redirigir con 308`).toBe(308);
        const location = r.headers()["location"];
        expect(location, actual).toBeTruthy();
        expect(location.startsWith("//"), `Location protocolo-relativo: ${location}`).toBe(false);
        expect(new URL(location, ORIGEN).origin, `Location fuera del sitio: ${location}`).toBe(ORIGEN);
        llegoADemo = location.startsWith(DEMO);
        actual = location;
      }
      expect(llegoADemo, `${ruta} no terminó en ${DEMO}: ${actual}`).toBe(true);
    }
  });

  // AC5: ni la página del sector ni las vistas de la demo hablan con dominios externos ni con /api.
  for (const ruta of [SECTOR, `${DEMO}/productor`, `${DEMO}/operador`]) {
    test(`AC5: ${ruta} no hace peticiones externas ni a /api`, async ({ page }) => {
      const peticiones: string[] = [];
      page.on("request", (r) => peticiones.push(r.url()));
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      const externas = peticiones.filter((u) => {
        if (u.startsWith("data:") || u.startsWith("blob:")) return false;
        const url = new URL(u);
        return url.origin !== ORIGEN || url.pathname.startsWith("/api");
      });
      expect(externas, `peticiones no permitidas:\n${externas.join("\n")}`).toEqual([]);
      expect(peticiones.length).toBeGreaterThan(0);
    });
  }

  test("AC4: las pestañas se recorren y activan con teclado", async ({ page }) => {
    await page.goto(SECTOR);
    await page.waitForLoadState("networkidle");
    await tabHasta(page, `el.tagName === 'A' && el.textContent?.trim() === 'Plataforma Agro (demo)'`);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${DEMO}$`));
    // El foco sigue en la pestaña activada (el layout persiste): Shift+Tab vuelve a la anterior.
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${SECTOR}$`));
  });

  test.describe("a 375 px", () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test("AC4: el menú del Navbar y la barra de roles se usan con teclado", async ({ page }) => {
      await page.goto(DEMO);
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'BUTTON' && /Abrir menú/.test(el.getAttribute('aria-label') ?? '')`);
      await page.keyboard.press("Enter");
      await expect(page.getByRole("button", { name: "Cerrar menú" })).toHaveAttribute("aria-expanded", "true");
      await tabHasta(page, `el.tagName === 'A' && el.textContent?.trim() === 'Sectores'`);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${SECTOR}$`));

      await page.goto(DEMO);
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'A' && !!el.closest('nav[aria-label="Cambiar de rol"]') && el.textContent?.trim() === 'Operador'`);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${DEMO}/operador$`));
    });

    test("AC3: con el menú abierto no hay scroll horizontal ni la barra de roles tapa el pie", async ({ page }) => {
      await page.goto(DEMO);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Abrir menú" }).click();
      const [ancho, visible] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      expect(ancho).toBeLessThanOrEqual(visible);
      await page.getByRole("button", { name: "Cerrar menú" }).click();
      await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const pie = await page.getByRole("contentinfo").boundingBox();
      const barra = await page.getByRole("navigation", { name: "Cambiar de rol" }).boundingBox();
      expect(pie && barra && pie.y + pie.height <= barra.y + 1, "la barra de roles tapa el final del pie").toBe(true);
    });
  });
});
