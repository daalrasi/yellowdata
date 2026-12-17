import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";
import { CABECERAS_ESPERADAS } from "../scripts/verificar-paquete.mjs";
import { CABECERAS_BASICAS, CSP_MINIMA, cabecerasDeLaApp } from "./cabeceras-seguridad";

async function cabecerasDelConfig(agro: boolean) {
  vi.stubEnv("AGRO_ONLY", agro ? "1" : "");
  const reglas = await nextConfig.headers!();
  expect(reglas).toHaveLength(1);
  expect(reglas[0].source).toBe("/:path*");
  return Object.fromEntries(reglas[0].headers.map((h) => [h.key, h.value]));
}

afterEach(() => vi.unstubAllEnvs());

describe("cabeceras de seguridad (BASE-003 T12, SEC-005 R2)", () => {
  it("modo normal: básicas, X-Frame-Options, HSTS sin includeSubDomains ni preload y CSP mínima", async () => {
    const h = await cabecerasDelConfig(false);
    for (const [k, v] of Object.entries(CABECERAS_BASICAS)) expect(h[k]).toBe(v);
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Strict-Transport-Security"]).toBe("max-age=15552000");
    expect(h["Strict-Transport-Security"]).not.toMatch(/includeSubDomains|preload/i);
    expect(h["Content-Security-Policy"]).toBe(CSP_MINIMA);
    expect(CSP_MINIMA).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'");
  });

  it("la CSP mínima no restringe scripts ni estilos (no rompe lo que está en línea)", () => {
    expect(CSP_MINIMA).not.toMatch(/default-src|script-src|style-src/);
  });

  it("AGRO_ONLY no cambia: solo las básicas, sin HSTS (lo pone Caddy) ni CSP (la pone proxy.ts)", async () => {
    const h = await cabecerasDelConfig(true);
    expect(Object.keys(h).sort()).toEqual(Object.keys(CABECERAS_BASICAS).sort());
    expect(cabecerasDeLaApp(true).map((x) => x.key)).not.toContain("Strict-Transport-Security");
  });

  it("CABECERAS_ESPERADAS de verificar-paquete.mjs es igual a cabecerasDeLaApp(false)", () => {
    const deLaApp = Object.fromEntries(cabecerasDeLaApp(false).map(({ key, value }) => [key.toLowerCase(), value]));
    expect(
      CABECERAS_ESPERADAS,
      "Los valores de scripts/verificar-paquete.mjs (CABECERAS_ESPERADAS) y lib/cabeceras-seguridad.ts (cabecerasDeLaApp) deben cambiarse juntos",
    ).toEqual(deLaApp);
  });

  it("no publica x-powered-by en ningún modo", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
