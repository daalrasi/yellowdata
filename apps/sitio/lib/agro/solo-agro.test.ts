import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CABECERAS_BASICAS, DESTINO_RAIZ, SITIO_PRINCIPAL, construirCsp, decidirRuta, modoSoloAgro } from "./solo-agro";

const permitir = { tipo: "permitir" } as const;
const noEncontrado = { tipo: "no-encontrado" } as const;
const aSitio = (ruta: string) => ({ tipo: "redirigir", destino: `${SITIO_PRINCIPAL}${ruta}` });

describe("modoSoloAgro", () => {
  it("solo se activa con el valor exacto 1", () => {
    expect(modoSoloAgro("1")).toBe(true);
    for (const v of [undefined, "", "0", "true", "yes", " 1"]) expect(modoSoloAgro(v)).toBe(false);
  });
});

describe("decidirRuta · rutas permitidas", () => {
  it.each([
    "/sectores/agro",
    "/sectores/agro/",
    "/sectores/agro/plataforma",
    "/sectores/agro/plataforma/operador",
    "/sectores/agro/plataforma/producto/pro-001",
    "/_next/static/chunks/app.js",
    "/_next/image",
    "/favicon.ico",
  ])("sirve %s", (ruta) => {
    expect(decidirRuta(ruta)).toEqual(permitir);
  });

  it("acepta segmentos codificados legítimos dentro de agro", () => {
    expect(decidirRuta("/sectores/agro/plataforma/producto/a%20b")).toEqual(permitir);
  });
});

describe("decidirRuta · raíz", () => {
  it("/ redirige a la demo con una ruta relativa (sin host)", () => {
    expect(decidirRuta("/")).toEqual({ tipo: "redirigir", destino: DESTINO_RAIZ });
    expect(decidirRuta("/", "?next=https://evil.com")).toEqual({ tipo: "redirigir", destino: DESTINO_RAIZ });
    expect(DESTINO_RAIZ.startsWith("/") && !DESTINO_RAIZ.startsWith("//")).toBe(true);
  });
});

describe("decidirRuta · el resto del sitio redirige al sitio principal", () => {
  it.each(["/casos/asistente-seguros", "/privacidad", "/sectores", "/sectores/seguros", "/sectores/agroX", "/otra/ruta/larga"])(
    "%s → sitio principal con la misma ruta",
    (ruta) => {
      expect(decidirRuta(ruta)).toEqual(aSitio(ruta));
    },
  );

  it("conserva la consulta, pero el host sigue siendo el fijo", () => {
    expect(decidirRuta("/casos/x", "?a=1&b=2")).toEqual(aSitio("/casos/x?a=1&b=2"));
    expect(decidirRuta("/casos/x", "?host=https://evil.com")).toEqual(aSitio("/casos/x?host=https://evil.com"));
    expect(new URL("https://yellowdata.com.co/casos/x?host=https://evil.com").host).toBe("yellowdata.com.co");
  });

  it("no confunde prefijos con la sección agro", () => {
    expect(decidirRuta("/sectores/agro-falso")).toEqual(aSitio("/sectores/agro-falso"));
    expect(decidirRuta("/x/sectores/agro")).toEqual(aSitio("/x/sectores/agro"));
  });
});

describe("decidirRuta · /api nunca se sirve ni se redirige", () => {
  it.each(["/api", "/api/", "/api/chat", "/api/asistente/chat", "/API/chat", "/%61pi/chat", "/%41PI"])("%s → 404", (ruta) => {
    expect(decidirRuta(ruta)).toEqual(noEncontrado);
  });

  it("/apis o /apiX no son /api y siguen la regla general", () => {
    expect(decidirRuta("/apis")).toEqual(aSitio("/apis"));
  });
});

describe("decidirRuta · redirección abierta (SEC-005)", () => {
  const raiz = aSitio("/");

  it.each([
    "//evil.com",
    "//evil.com/casos",
    "/\\evil.com",
    "/%5Cevil.com",
    "/%2F%2Fevil.com",
    "/%2f%2fevil.com",
    "/casos//evil.com",
    "/casos/%2F%2Fevil.com",
    "/casos/..%2F..%2Fevil.com",
    "/sectores/agro/../../casos",
    "/sectores/agro/%2e%2e/casos",
    "/sectores/agro/%2E%2E%2F",
    "/casos/./x",
    "/casos/%00x",
    "/casos/%zz",
    "/casos/%0d%0aSet-Cookie:x=1",
  ])("la ruta ambigua %s va al sitio principal sin reenviarse", (ruta) => {
    const d = decidirRuta(ruta);
    expect(d).toEqual(raiz);
  });

  it("rutas con esquema se tratan como texto de la ruta y el host no cambia", () => {
    for (const ruta of ["/https://evil.com", "/http:/evil.com", "/javascript:alert(1)", "/casos/https:%2F%2Fevil.com"]) {
      const d = decidirRuta(ruta);
      expect(d.tipo).toBe("redirigir");
      if (d.tipo === "redirigir") expect(new URL(d.destino).origin).toBe(SITIO_PRINCIPAL);
    }
  });

  it("ninguna redirección sale del sitio principal ni del propio origen (relativa sin //)", () => {
    const entradas = ["/", "//a.com", "/\\a.com", "/%2F%2Fa.com", "/a/b", "/%e0%a4%a", "/x?y=//z", "/sectores", "/casos/a%20b"];
    for (const e of entradas) {
      const d = decidirRuta(e, e.includes("?") ? "?y=//z" : "");
      if (d.tipo !== "redirigir") continue;
      if (d.destino.startsWith("/")) {
        expect(d.destino.startsWith("//")).toBe(false);
      } else {
        expect(new URL(d.destino).origin).toBe(SITIO_PRINCIPAL);
        expect(d.destino.startsWith(`${SITIO_PRINCIPAL}/`)).toBe(true);
      }
    }
  });

  it("entradas que no empiezan con / no producen destinos externos", () => {
    expect(decidirRuta("evil.com")).toEqual(raiz);
    expect(decidirRuta("")).toEqual(raiz);
  });

  it("descarta consultas con saltos de línea", () => {
    expect(decidirRuta("/casos/x", "?a=1\r\nSet-Cookie: x")).toEqual(aSitio("/casos/x"));
  });
});

describe("construirCsp y cabeceras", () => {
  const csp = construirCsp("NONCE123");

  it("incluye las directivas exigidas (AGR-004 R6)", () => {
    for (const d of ["default-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"]) {
      expect(csp.split("; ")).toContain(d);
    }
  });

  it("script-src usa nonce, sin unsafe-inline ni unsafe-eval en producción", () => {
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script).toContain("'nonce-NONCE123'");
    expect(script).not.toContain("unsafe-inline");
    expect(script).not.toContain("unsafe-eval");
  });

  it("style-src no usa unsafe-inline; solo los atributos style lo usan", () => {
    const directivas = csp.split("; ");
    expect(directivas.find((d) => d.startsWith("style-src "))).not.toContain("unsafe-inline");
    expect(directivas).toContain("style-src-attr 'unsafe-inline'");
  });

  it("no autoriza orígenes externos", () => {
    expect(csp).not.toMatch(/https?:|\*/);
  });

  it("unsafe-eval solo en desarrollo", () => {
    expect(construirCsp("n", true)).toContain("'unsafe-eval'");
  });

  it("cabeceras básicas", () => {
    expect(CABECERAS_BASICAS["X-Content-Type-Options"]).toBe("nosniff");
    expect(CABECERAS_BASICAS["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(CABECERAS_BASICAS["Permissions-Policy"]).toContain("camera=()");
  });
});

describe("coherencia con deploy/agro/Caddyfile (sin cabeceras contradictorias)", () => {
  const caddyfile = readFileSync(join(process.cwd(), "..", "..", "deploy", "agro", "Caddyfile"), "utf8");

  it("Caddy envía las mismas cabeceras básicas que la app, con los mismos valores", () => {
    for (const [nombre, valor] of Object.entries(CABECERAS_BASICAS)) {
      expect(caddyfile, nombre).toContain(`${nombre} "${valor}"`);
    }
  });

  it("Caddy no toca la CSP (la app la genera con nonce) y es quien pone HSTS", () => {
    expect(caddyfile).not.toMatch(/^\s*Content-Security-Policy/im);
    expect(caddyfile).toMatch(/Strict-Transport-Security "max-age=\d+"/);
  });

  it("el origen solo acepta a Cloudflare: trusted_proxies, remote_ip y 403", () => {
    expect(caddyfile).toContain("import cloudflare-trusted.caddy");
    expect(caddyfile).toContain("import cloudflare-remoto.caddy");
    expect(caddyfile).toMatch(/handle @fuera_de_cloudflare \{\s*respond "[^"]+" 403/);
    expect(caddyfile).toContain("reverse_proxy agro:3000");
  });

  it("exige certificado de cliente de Cloudflare (Authenticated Origin Pulls, mTLS)", () => {
    expect(caddyfile).toMatch(/client_auth \{\s*mode require_and_verify\s*trust_pool file \/etc\/caddy\/cloudflare-origin-pull-ca\.pem/);
  });
});
