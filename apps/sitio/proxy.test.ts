// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const pedir = (ruta: string, cabeceras: Record<string, string> = {}) =>
  proxy(new NextRequest(`http://localhost:3000${ruta}`, { headers: cabeceras }));

afterEach(() => vi.unstubAllEnvs());

describe("proxy sin AGRO_ONLY (el sitio de cPanel no cambia)", () => {
  it.each(["/", "/casos/asistente-seguros", "/api/chat", "/sectores/agro/plataforma"])("deja pasar %s sin tocarlo", (ruta) => {
    vi.stubEnv("AGRO_ONLY", "");
    const r = pedir(ruta);
    expect(r.headers.get("x-middleware-next")).toBe("1");
    expect(r.status).toBe(200);
    expect(r.headers.get("location")).toBeNull();
    expect(r.headers.get("content-security-policy")).toBeNull();
    expect(r.headers.get("x-content-type-options")).toBeNull();
  });

  it.each(["0", "true", "yes"])("AGRO_ONLY=%s tampoco activa el modo", (valor) => {
    vi.stubEnv("AGRO_ONLY", valor);
    const r = pedir("/casos/x");
    expect(r.headers.get("x-middleware-next")).toBe("1");
    expect(r.headers.get("content-security-policy")).toBeNull();
  });
});

describe("proxy con AGRO_ONLY=1", () => {
  it("la demo pasa con CSP, nonce y cabeceras", () => {
    vi.stubEnv("AGRO_ONLY", "1");
    const r = pedir("/sectores/agro/plataforma");
    expect(r.headers.get("x-middleware-next")).toBe("1");
    expect(r.headers.get("content-security-policy")).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("Sec-Fetch-Mode: cors (prefetch) recibe 204 sin Location, con Vary y no-store", () => {
    vi.stubEnv("AGRO_ONLY", "1");
    const r = pedir("/casos/asistente-seguros", { "Sec-Fetch-Mode": "cors" });
    expect(r.status).toBe(204);
    expect(r.headers.get("location")).toBeNull();
    expect(r.headers.get("vary")).toContain("Sec-Fetch-Mode");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("Sec-Fetch-Mode: navigate recibe 308 al sitio principal, con Vary y no-store", () => {
    vi.stubEnv("AGRO_ONLY", "1");
    const r = pedir("/casos/asistente-seguros?x=1", { "Sec-Fetch-Mode": "navigate" });
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe("https://yellowdata.com.co/casos/asistente-seguros?x=1");
    expect(r.headers.get("vary")).toContain("Sec-Fetch-Mode");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("sin Sec-Fetch-Mode (curl, rastreadores) recibe 308", () => {
    vi.stubEnv("AGRO_ONLY", "1");
    expect(pedir("/privacidad").status).toBe(308);
  });

  it("/api da 404 aunque sea una petición de script y nunca redirige", () => {
    vi.stubEnv("AGRO_ONLY", "1");
    for (const modo of [undefined, "cors", "navigate"]) {
      const r = pedir("/api/chat", modo ? { "Sec-Fetch-Mode": modo } : {});
      expect(r.status).toBe(404);
      expect(r.headers.get("location")).toBeNull();
    }
  });

  it("un destino hostil no sale del sitio principal (SEC-005)", () => {
    vi.stubEnv("AGRO_ONLY", "1");
    const r = pedir("/casos/%2F%2Fevil.com", { "Sec-Fetch-Mode": "navigate" });
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe("https://yellowdata.com.co/");
  });
});
