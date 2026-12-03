import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const ORIGEN = "http://localhost:3460";
const NOTA = "Nota e2e de prueba";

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
  await page.goto("/apps/agro");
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

  for (const ruta of ["/apps/agro", "/apps/agro/productor", "/apps/agro/operador", "/apps/agro/producto/pro-001"]) {
    test(`sin scroll horizontal en ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      await sinDesborde(page);
    });
  }

  test("las cifras de los indicadores del operador se ven completas", async ({ page }) => {
    await page.goto("/apps/agro/operador");
    await page.waitForLoadState("networkidle");
    const medidas = await page.$$eval("[data-indicador]", (els) =>
      els.map((el) => ({ texto: el.textContent, scroll: el.scrollWidth, cliente: el.clientWidth })),
    );
    expect(medidas.length).toBe(4);
    for (const m of medidas) expect(m.scroll, `cifra cortada: ${m.texto}`).toBeLessThanOrEqual(m.cliente);
  });

  test("sin scroll horizontal con la hoja de filtros abierta y en la ficha de 4 pasos", async ({ page }) => {
    await page.goto("/apps/agro");
    await page.getByRole("button", { name: /Filtros/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await sinDesborde(page);
    await page.keyboard.press("Escape");

    await page.goto("/apps/agro/productor");
    await page.getByRole("tab", { name: "Nueva ficha" }).click();
    await sinDesborde(page);
  });
});

for (const ancho of [375, 1280]) {
  test.describe(`AC6 teclado a ${ancho} px`, () => {
    test.use({ viewport: { width: ancho, height: 812 } });

    test("tarjeta con Enter, oferta solo con teclado", async ({ page }) => {
      await page.goto("/apps/agro");
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'A' && el.getAttribute('href')?.startsWith('/apps/agro/producto/')`);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/apps\/agro\/producto\/pro-\d+/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      await tabHasta(page, `el.tagName === 'INPUT' && /cantidad/i.test(el.labels?.[0]?.textContent ?? '')`);
      await page.keyboard.type("20");
      await tabHasta(page, `el.tagName === 'BUTTON' && /Enviar oferta/.test(el.textContent ?? '')`);
      await page.keyboard.press("Enter");
      await expect(page.getByText("Oferta enviada · pendiente")).toBeVisible();
    });

    test("la hoja de filtros se abre y cierra con teclado y Escape devuelve el foco", async ({ page }) => {
      await page.goto("/apps/agro");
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
      await page.goto("/apps/agro");
      await page.waitForLoadState("networkidle");
      await tabHasta(page, `el.tagName === 'A' && el.textContent?.trim() === 'Productor'`);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/apps\/agro\/productor$/);
      await expect(page.getByRole("link", { name: "Productor" })).toHaveAttribute("aria-current", "page");
    });
  });
}

test.describe("Accesibilidad (axe)", () => {
  for (const ruta of ["/apps/agro", "/apps/agro/producto/pro-001", "/apps/agro/productor", "/apps/agro/operador"]) {
    test(`sin violaciones serias o críticas en ${ruta}`, async ({ page }) => {
      await page.goto(ruta);
      await page.waitForLoadState("networkidle");
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const graves = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
});
