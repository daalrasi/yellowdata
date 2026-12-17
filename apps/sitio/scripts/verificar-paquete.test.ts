// @vitest-environment node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { dependenciasDePrimerNivel, generarManifiesto, leerArbol, resolvedEsperado, resolverDependencia } from "./arbol-paquete.mjs";
import { CABECERAS_ESPERADAS, probarArranque, probarInstalacion, revisarBinarios, revisarEnlaces, revisarEstructura, revisarSecretos, verificarPaquete } from "./verificar-paquete.mjs";

const script = join(import.meta.dirname, "verificar-paquete.mjs");
const base = mkdtempSync(join(tmpdir(), "verif-paquete-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

let n = 0;
const INTEGRITY = `sha512-${"A".repeat(86)}==`;
/**
 * Hace que package.json (dependencies) y package-lock.json describan exactamente node_modules, como el
 * armado real: a los paquetes sin package.json les pone version 1.0.0.
 */
function sincronizar(dir: string, pkgExtra: Record<string, unknown> = {}) {
  const nm = join(dir, "node_modules");
  if (existsSync(nm)) {
    for (const e of readdirSync(nm, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith(".")) continue;
      const nombres = e.name.startsWith("@") ? readdirSync(join(nm, e.name)).map((s) => `${e.name}/${s}`) : [e.name];
      for (const nombre of nombres) {
        const p = join(nm, nombre, "package.json");
        if (!existsSync(p)) writeFileSync(p, JSON.stringify({ name: nombre, version: "1.0.0" }));
      }
    }
  }
  const { paquetes } = leerArbol(dir);
  const dependencies = dependenciasDePrimerNivel(paquetes);
  const pkg = { name: "x", version: "0.1.0", private: true, scripts: { start: "node server.js" }, dependencies, ...pkgExtra };
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg));
  writeFileSync(join(dir, ".npmrc"), "ignore-scripts=true\n");
  const packages: Record<string, unknown> = { "": { name: "x", version: "0.1.0", dependencies } };
  for (const [clave, { version }] of paquetes) {
    const nombre = clave.slice(clave.lastIndexOf("node_modules/") + "node_modules/".length);
    const entrada: Record<string, unknown> = { version, resolved: resolvedEsperado(nombre, version), integrity: INTEGRITY };
    const declaradas = JSON.parse(readFileSync(join(dir, clave, "package.json"), "utf8")).dependencies ?? {};
    const presentes = Object.fromEntries(Object.entries(declaradas).filter(([dep]) => resolverDependencia(clave, dep, paquetes) !== null));
    if (Object.keys(presentes).length > 0) entrada.dependencies = presentes;
    packages[clave] = entrada;
  }
  writeFileSync(join(dir, "package-lock.json"), JSON.stringify({ name: "x", version: "0.1.0", lockfileVersion: 3, requires: true, packages }));
}

/** Paquete mínimo válido (con package.json y lock coherentes con su node_modules); `ajustes` lo modifica antes. */
function paquete(ajustes?: (dir: string) => void, pkg: Record<string, unknown> = {}) {
  const dir = join(base, `p${n++}`);
  mkdirSync(join(dir, ".next"), { recursive: true });
  writeFileSync(join(dir, "server.js"), "// servidor\n");
  ajustes?.(dir);
  sincronizar(dir, pkg);
  return dir;
}
const escribir = (dir: string, ruta: string, texto: string) => {
  mkdirSync(join(dir, ruta, ".."), { recursive: true });
  writeFileSync(join(dir, ruta), texto);
};
const todo = (dir: string) => [...revisarEstructura(dir), ...revisarSecretos(dir), ...revisarBinarios(dir)];

describe("verificar-paquete (BASE-003 T7)", () => {
  it("acepta un paquete válido con binarios de Linux x64", () => {
    const dir = paquete((d) => {
      escribir(d, "node_modules/@img/sharp-linux-x64/lib/sharp-linux-x64.node", "bin");
      escribir(d, "node_modules/@img/sharp-libvips-linux-x64/lib/libvips.so.42", "bin");
      escribir(d, "node_modules/@next/swc-linux-x64-gnu/next-swc.linux-x64-gnu.node", "bin");
      // sharp instala también la variante musl y la wasm32 (sin plataforma): no son de otra máquina
      escribir(d, "node_modules/@img/sharp-linuxmusl-x64/lib/sharp-linuxmusl-x64-0.35.6.node", "bin");
      escribir(d, "node_modules/@img/sharp-wasm32/lib/x.wasm", "bin");
    });
    expect(todo(dir)).toEqual([]);
  });

  it("falla si falta server.js", () => {
    const dir = paquete();
    rmSync(join(dir, "server.js"));
    expect(revisarEstructura(dir).join("\n")).toContain("falta server.js");
  });

  it("falla si start no es `node server.js` o hay scripts de build o postinstall", () => {
    const mal = paquete(undefined, { scripts: { start: "next start", build: "next build", postinstall: "x" } });
    const texto = revisarEstructura(mal).join("\n");
    expect(texto).toContain('scripts.start debe ser "node server.js"');
    expect(texto).toContain("scripts.build no debe existir");
    expect(texto).toContain("scripts.postinstall no debe existir");
  });

  describe("dependencies y package-lock.json coherentes con node_modules (503 en Hostinger)", () => {
    const conNext = (d: string) => {
      escribir(d, "node_modules/next/package.json", JSON.stringify({ name: "next", version: "16.5.0" }));
      escribir(d, "node_modules/@swc/helpers/package.json", JSON.stringify({ name: "@swc/helpers", version: "0.5.24" }));
      escribir(d, "node_modules/sharp/node_modules/semver/package.json", JSON.stringify({ name: "semver", version: "7.8.6" }));
      escribir(d, "node_modules/sharp/package.json", JSON.stringify({ name: "sharp", version: "0.35.6", dependencies: { semver: "^7.8.6" } }));
    };

    it("acepta dependencies exactas (con ámbito y anidados) y un lock del mismo árbol", () => {
      const dir = paquete(conNext);
      expect(revisarEstructura(dir)).toEqual([]);
      const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      expect(pkg.dependencies).toEqual({ "@swc/helpers": "0.5.24", next: "16.5.0", sharp: "0.35.6" });
    });

    it("el package.json viejo, sin dependencias, falla: npm install borraría next", () => {
      const dir = paquete(conNext);
      writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", private: true, scripts: { start: "node server.js" } }));
      const texto = revisarEstructura(dir).join("\n");
      expect(texto).toContain('dependencies no declara "next" (16.5.0)');
      expect(texto).toContain('"@swc/helpers"');
    });

    it("falla con una versión distinta, una dependencia que no está instalada o sin lock", () => {
      const v = paquete(conNext, { dependencies: { next: "^16.5.0", "@swc/helpers": "0.5.24", sharp: "0.35.6" } });
      expect(revisarEstructura(v).join("\n")).toContain('"next" es "^16.5.0" y node_modules trae la versión exacta 16.5.0');
      const extra = paquete(conNext, { dependencies: { next: "16.5.0", "@swc/helpers": "0.5.24", sharp: "0.35.6", postcss: "8.5.23" } });
      expect(revisarEstructura(extra).join("\n")).toContain('declara "postcss", que no está en node_modules');
      const sinLock = paquete(conNext);
      rmSync(join(sinLock, "package-lock.json"));
      expect(revisarEstructura(sinLock).join("\n")).toContain("falta package-lock.json");
    });

    it("falla con un lock que no es el mismo árbol (faltante, de otra versión, sobrante o con dependencias)", () => {
      const dir = paquete(conNext);
      const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
      delete lock.packages["node_modules/@swc/helpers"];
      lock.packages["node_modules/next"].version = "16.4.0";
      lock.packages["node_modules/postcss"] = { version: "8.5.23", resolved: "x", integrity: "y" };
      lock.packages["node_modules/sharp"].dependencies = { "@img/colour": "^1.1.0" };
      writeFileSync(join(dir, "package-lock.json"), JSON.stringify(lock));
      const texto = revisarEstructura(dir).join("\n");
      expect(texto).toContain("falta node_modules/@swc/helpers");
      expect(texto).toContain("node_modules/next es 16.4.0 y node_modules trae 16.5.0");
      expect(texto).toContain("node_modules/postcss no está en node_modules");
      expect(texto).toContain('node_modules/sharp declara dependencies "@img/colour", que no está instalado');
    });

    it("reproduce el fallo real: con el package.json viejo (sin dependencias) npm install borra next", () => {
      const dir = paquete(conNext);
      writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", private: true, scripts: { start: "node server.js" } }));
      rmSync(join(dir, "package-lock.json"));
      const errores = probarInstalacion(dir);
      expect(errores.join("\n")).toContain("npm install cambió node_modules");
      expect(errores.join("\n")).toContain("tras `npm install` ya no existe node_modules/next");
    });

    it("con dependencies y lock coherentes, npm install --offline no cambia nada", () => {
      const dir = paquete(conNext);
      expect(probarInstalacion(dir)).toEqual([]);
      expect(existsSync(join(dir, "node_modules", "next", "package.json"))).toBe(true);
    });
  });

  it("seguridad: falla con un .env sembrado, aunque esté dentro de una subcarpeta", () => {
    for (const ruta of [".env", ".env.local", ".env.production", "node_modules/x/.env", ".next/server/.env.staging"]) {
      const dir = paquete((d) => escribir(d, ruta, "OPENROUTER_API_KEY=\n"));
      expect(revisarEstructura(dir).join("\n"), ruta).toContain(`${ruta}: archivo de entorno`);
    }
  });

  it("seguridad: falla con llaves privadas y credenciales", () => {
    const dir = paquete((d) => {
      escribir(d, "id_rsa", "x");
      escribir(d, "certs/servidor.pem", "x");
    });
    const texto = revisarEstructura(dir).join("\n");
    expect(texto).toContain("id_rsa: llave SSH");
    expect(texto).toContain("servidor.pem");
  });

  it("seguridad: detecta texto con forma de secreto (valores sintéticos armados al vuelo)", () => {
    const sintetica = {
      "OpenRouter": `const k = "sk-or-v1-${"a1".repeat(20)}";`,
      "GitHub": `t = "ghp_${"B2".repeat(18)}"`,
      "AWS": `AKIA${"Q7".repeat(8)}`,
      "PEM": `-----BEGIN PRIVATE KEY-----\n${"MIIE".repeat(20)}\n-----END PRIVATE KEY-----`,
    };
    for (const [nombre, texto] of Object.entries(sintetica)) {
      const dir = paquete((d) => escribir(d, ".next/server/chunk.js", texto));
      expect(revisarSecretos(dir).join("\n"), nombre).toContain("chunk.js: tiene forma de");
    }
  });

  it("seguridad: detecta una llave PEM cifrada y una serializada en JSON", () => {
    const cuerpo = "MIIFHDBOBgkqhkiG9w0BBQ0wQTApBgkqhkiG9w0BBQwwHAQI".repeat(2);
    const casos = {
      cifrada: `-----BEGIN ENCRYPTED PRIVATE KEY-----\n${cuerpo}\n-----END ENCRYPTED PRIVATE KEY-----`,
      "en JSON": JSON.stringify({ key: `-----BEGIN PRIVATE KEY-----\n${cuerpo}\n-----END PRIVATE KEY-----\n` }),
      "con \\r\\n escrito": `"-----BEGIN RSA PRIVATE KEY-----\\r\\n${cuerpo}"`,
    };
    for (const [nombre, texto] of Object.entries(casos)) {
      const dir = paquete((d) => escribir(d, ".next/server/llave.js", texto));
      expect(revisarSecretos(dir).join("\n"), nombre).toContain("llave privada PEM");
    }
  });

  it("seguridad: lista cerrada en la raíz; rechaza lo que no produce el armado", () => {
    const ajenos = [".git/config", ".github/workflows/x.yml", ".gitignore", "openspec/x.md", "motor/x.py", ".data/x.json", "cpanel/server.js", "salida/x.zip", "sitio.test.ts", "node_modules/x/.npmrc", "copia.zip", "respaldo.tar.gz", "data/x.json"];
    for (const ruta of ajenos) {
      const dir = paquete((d) => escribir(d, ruta, "x"));
      expect(revisarEstructura(dir).length, ruta).toBeGreaterThan(0);
    }
    // dentro de .next o public también: pruebas y comprimidos
    expect(revisarEstructura(paquete((d) => escribir(d, "public/datos.zip", "x"))).join("\n")).toContain("public/datos.zip: archivo comprimido");
    expect(revisarEstructura(paquete((d) => escribir(d, ".next/server/a.test.js", "x"))).join("\n")).toContain("archivo de pruebas");
    // node_modules trae sus propios .gitignore y pruebas: no cuentan
    expect(revisarEstructura(paquete((d) => escribir(d, "node_modules/x/.gitignore", "x"))).filter((e) => e.includes(".gitignore"))).toEqual([]);
  });

  it("seguridad: rechaza enlaces absolutos, rotos o que salen del paquete; acepta los relativos internos", () => {
    const afuera = join(base, `afuera${n}.txt`);
    writeFileSync(afuera, "x");
    const enlace = (d: string, nombre: string, destino: string) => {
      mkdirSync(join(d, "public"), { recursive: true });
      symlinkSync(destino, join(d, "public", nombre));
    };
    const casos: Record<string, [string, string]> = {
      "enlace-abs": ["/etc/hostname", "absoluto"],
      "enlace-sale": [`../../${afuera.split("/").slice(-1)[0]}`, "sale del paquete"],
      "enlace-roto": ["no-existe.txt", "roto"],
    };
    for (const [nombre, [destino, motivo]] of Object.entries(casos)) {
      const dir = paquete((d) => enlace(d, nombre, destino));
      const texto = revisarEnlaces(dir).join("\n");
      expect(texto, nombre).toContain(`public/${nombre}: enlace simbólico`);
      expect(texto, nombre).toContain(motivo);
      expect(revisarEstructura(dir).join("\n"), nombre).toContain(`public/${nombre}`);
    }
    const ok = paquete((d) => {
      escribir(d, "node_modules/a/index.js", "// a");
      enlace(d, "a.js", "../node_modules/a/index.js");
    });
    expect(revisarEnlaces(ok)).toEqual([]);
  });

  it("la copia temporal del arranque conserva los enlaces relativos internos", async () => {
    const dir = paquete((d) => {
      escribir(d, "node_modules/a/index.js", "module.exports = 1;");
      mkdirSync(join(d, "public"), { recursive: true });
      symlinkSync("../node_modules/a/index.js", join(d, "public", "a.js"));
      escribir(
        d,
        "server.js",
        `require("./public/a.js"); require("node:http").createServer((q, s) => { s.statusCode = 404; s.end("{}"); }).listen(Number(process.env.PORT), process.env.HOSTNAME);`,
      );
    });
    const { errores } = await verificarPaquete(dir);
    expect(errores.join("\n")).not.toContain("terminó");
    expect(errores.join("\n")).toContain("GET / dio 404");
  });

  it("no marca como secreto un texto corriente ni una variable sin valor", () => {
    const dir = paquete((d) => escribir(d, ".next/server/app.js", 'process.env.OPENROUTER_API_KEY; const sk = "sk-corto"; // ghp_ no'));
    expect(revisarSecretos(dir)).toEqual([]);
  });

  it("falla con binarios de macOS, Windows o musl (paquete armado fuera de Linux x64)", () => {
    for (const ruta of [
      "node_modules/@img/sharp-darwin-arm64/lib/sharp-darwin-arm64.node",
      "node_modules/@img/sharp-linux-arm64/lib/x.txt",
      "node_modules/@img/sharp-libvips-darwin-arm64/lib/x.txt",
      "node_modules/@next/swc-win32-x64-msvc/next-swc.win32-x64-msvc.node",
      "node_modules/lib/otro.dylib",
    ]) {
      const dir = paquete((d) => escribir(d, ruta, "bin"));
      const errores = revisarBinarios(dir);
      expect(errores.length, ruta).toBeGreaterThan(0);
      expect(errores.join("\n"), ruta).toContain("Linux x64");
    }
  });

  it("verificarPaquete: código 2 si no existe la carpeta y 1 con mensajes si falla", async () => {
    expect((await verificarPaquete(join(base, "no-existe"))).codigo).toBe(2);
    const dir = paquete((d) => escribir(d, ".env", "X=1\n"));
    const r = await verificarPaquete(dir, { arranque: false });
    expect(r.codigo).toBe(1);
    expect(r.errores.join("\n")).toContain(".env: archivo de entorno");
  });

  it("como comando: 0 con un paquete válido (sin arranque), 1 con un .env", () => {
    expect(spawnSync("node", [script, paquete(), "--sin-arranque"]).status).toBe(0);
    const mal = spawnSync("node", [script, paquete((d) => escribir(d, ".env", "X=1\n")), "--sin-arranque"]);
    expect(mal.status).toBe(1);
    expect(mal.stderr.toString()).toContain("NO está listo para subir");
  });

  it("arranque: un server.js que termina da un mensaje claro con su salida", async () => {
    const dir = paquete((d) => escribir(d, "server.js", 'console.error("falla de prueba"); process.exit(3);'));
    const errores = await probarArranque(dir, ["node", "server.js"], { esperaMs: 5_000 });
    expect(errores.join("\n")).toContain("el servidor terminó (3)");
    expect(errores.join("\n")).toContain("falla de prueba");
  });

  // Cada prueba arranca uno o varios servidores reales: con la máquina cargada pasan de los 5 s por defecto.
  describe("arranque: cabeceras de seguridad en /, 404 y estático (BASE-003 T12)", { timeout: 90_000 }, () => {
    const BUENAS: Record<string, string> = { ...CABECERAS_ESPERADAS };
    const ESTATICO = "chunks/app.js";
    // Servidor falso: `/` y el estático dan 200, lo demás 404; cada ruta lleva las cabeceras de `porRuta`.
    const conCabeceras = (porRuta: Record<string, Record<string, string>>, conEstatico = true) =>
      paquete((d) => {
        if (conEstatico) escribir(d, `.next/static/${ESTATICO}`, "//js");
        escribir(
          d,
          "server.js",
          `const h = ${JSON.stringify(porRuta)};
require("node:http").createServer((q, s) => {
  const ruta = q.url.split("?")[0];
  const ok = ruta === "/" || ruta === "/casos/asistente-seguros" || ruta === "/_next/static/${ESTATICO}";
  s.writeHead(ok ? 200 : 404, h[ruta] ?? h["*"] ?? {});
  s.end("{}");
}).listen(Number(process.env.PORT), process.env.HOSTNAME);`,
        );
      });
    const problemas = async (porRuta: Record<string, Record<string, string>>, conEstatico = true) =>
      (await probarArranque(conCabeceras(porRuta, conEstatico), ["node", "server.js"], { esperaMs: 10_000 })).filter((e) => e.includes("SEC-005 R2"));
    const sin = (nombre: string) => Object.fromEntries(Object.entries(BUENAS).filter(([k]) => k !== nombre));

    it("con todas las cabeceras en /, el 404 y el estático no reporta nada", async () => {
      expect(await problemas({ "*": BUENAS })).toEqual([]);
    });

    it("falla si falta cualquiera de las cabeceras en /", async () => {
      for (const quitar of Object.keys(BUENAS)) {
        const texto = (await problemas({ "*": BUENAS, "/": sin(quitar) })).join("\n");
        expect(texto, `sin ${quitar}`).toContain(`GET /: la cabecera ${quitar}`);
      }
    });

    it("falla si la CSP pierde base-uri (se compara completa)", async () => {
      const csp = BUENAS["content-security-policy"].replace("base-uri 'self'; ", "");
      expect((await problemas({ "*": { ...BUENAS, "content-security-policy": csp } })).join("\n")).toContain("la cabecera content-security-policy");
    });

    it("falla si al 404 le faltan cabeceras", async () => {
      const texto = (await problemas({ "*": BUENAS, "/ruta-inexistente": sin("x-frame-options") })).join("\n");
      expect(texto).toContain("GET /ruta-inexistente: la cabecera x-frame-options");
    });

    it("falla si al estático le faltan cabeceras o x-powered-by aparece en él", async () => {
      const ruta = `/_next/static/${ESTATICO}`;
      expect((await problemas({ "*": BUENAS, [ruta]: sin("strict-transport-security") })).join("\n")).toContain(`GET ${ruta}: la cabecera strict-transport-security`);
      expect((await problemas({ "*": BUENAS, [ruta]: { ...BUENAS, "x-powered-by": "Next.js" } })).join("\n")).toContain(`GET ${ruta}: publica x-powered-by`);
    });

    it("falla si publica x-powered-by en /", async () => {
      expect((await problemas({ "*": BUENAS, "/": { ...BUENAS, "x-powered-by": "Next.js" } })).join("\n")).toContain("x-powered-by");
    });

    it("falla si el paquete no trae ningún .js en .next/static", async () => {
      expect((await problemas({ "*": BUENAS }, false)).join("\n")).toContain("no hay ningún .js en .next/static");
    });
  });

  it("arranque: sin variables del proyecto, y reporta rutas que no dan 200", async () => {
    // Servidor falso: devuelve 404 y vuelca el entorno que recibió para comprobar que está casi vacío.
    const dir = paquete((d) =>
      escribir(
        d,
        "server.js",
        `require("node:http").createServer((q, s) => { s.statusCode = 404; s.end(JSON.stringify({ env: Object.keys(process.env).sort() })); }).listen(Number(process.env.PORT), process.env.HOSTNAME);`,
      ),
    );
    const errores = await probarArranque(dir, ["node", "server.js"], { esperaMs: 10_000 });
    const texto = errores.join("\n");
    expect(texto).toContain("GET / dio 404");
    expect(texto).toContain("GET /casos/asistente-seguros dio 404");
    expect(texto).toContain("POST /api/asistente/chat dio 404");
    expect(texto).toContain("POST /api/chat sin OPENROUTER_API_KEY");
  });
});

describe("verificar-paquete: origen del lock, scripts, nombres, enlaces, manifiesto y secretos grandes", () => {
  const conPaquetes = (d: string) => {
    escribir(d, "node_modules/next/package.json", JSON.stringify({ name: "next", version: "16.5.0" }));
    escribir(d, "node_modules/@swc/helpers/package.json", JSON.stringify({ name: "@swc/helpers", version: "0.5.24" }));
    escribir(d, "node_modules/sharp/package.json", JSON.stringify({ name: "sharp", version: "0.35.6", dependencies: { semver: "^7.8.6" } }));
    escribir(d, "node_modules/sharp/node_modules/semver/package.json", JSON.stringify({ name: "semver", version: "7.8.6" }));
  };
  const lockDe = (dir: string) => JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
  const guardarLock = (dir: string, lock: unknown) => writeFileSync(join(dir, "package-lock.json"), JSON.stringify(lock));
  const textoDe = (dir: string, opciones?: { lockProyecto?: unknown }) => revisarEstructura(dir, opciones).join("\n");

  it("el paquete sano pasa, incluido contra el lock del proyecto", () => {
    const dir = paquete(conPaquetes);
    const proyecto = lockDe(dir);
    expect(textoDe(dir, { lockProyecto: proyecto })).toBe("");
  });

  it("seguridad: resolved fuera del registro público o con otro nombre o versión", () => {
    for (const resolved of [
      "https://evil.example/next/-/next-16.5.0.tgz",
      "http://registry.npmjs.org/next/-/next-16.5.0.tgz",
      "git+https://github.com/x/next.git",
      "https://registry.npmjs.org/otro/-/otro-16.5.0.tgz",
      "https://registry.npmjs.org/next/-/next-16.4.0.tgz",
      "file:../next",
    ]) {
      const dir = paquete(conPaquetes);
      const lock = lockDe(dir);
      lock.packages["node_modules/next"].resolved = resolved;
      guardarLock(dir, lock);
      expect(textoDe(dir), resolved).toContain("node_modules/next: resolved");
    }
  });

  it("seguridad: integrity inválida (otro algoritmo, corta, sin relleno)", () => {
    for (const integrity of ["sha1-AAAAAAAAAAAAAAAAAAAAAAAAAAA=", "sha512-AAAA", `sha512-${"A".repeat(86)}`, `sha512-${"A".repeat(85)}!==`, ""]) {
      const dir = paquete(conPaquetes);
      const lock = lockDe(dir);
      lock.packages["node_modules/next"].integrity = integrity;
      guardarLock(dir, lock);
      expect(textoDe(dir), integrity).toContain("node_modules/next: integrity inválida");
    }
  });

  it("seguridad: campos prohibidos en el lock (link, inBundle, bundleDependencies, hasInstallScript, otros)", () => {
    for (const [campo, valor] of [["link", true], ["inBundle", true], ["bundleDependencies", ["x"]], ["hasInstallScript", true], ["bin", { next: "x" }], ["os", ["linux"]]] as const) {
      const dir = paquete(conPaquetes);
      const lock = lockDe(dir);
      lock.packages["node_modules/next"][campo] = valor;
      guardarLock(dir, lock);
      expect(textoDe(dir), campo).toContain(`campo "${campo}" no permitido`);
    }
    const dir = paquete(conPaquetes);
    const lock = lockDe(dir);
    lock.extra = 1;
    lock.packages[""].scripts = {};
    guardarLock(dir, lock);
    expect(textoDe(dir)).toContain('campo "extra" no permitido');
    expect(textoDe(dir)).toContain('la raíz tiene el campo "scripts"');
  });

  it("seguridad: rangos de dependencia que salen del registro o que la versión no satisface", () => {
    for (const rango of ["git+https://github.com/x/y.git", "github:x/y", "file:../x", "http://x/y.tgz", "npm:otro@1.0.0", "link:../x", "workspace:*", "x/y"]) {
      const dir = paquete(conPaquetes);
      const lock = lockDe(dir);
      lock.packages["node_modules/sharp"].dependencies.semver = rango;
      guardarLock(dir, lock);
      expect(textoDe(dir), rango).toContain('node_modules/sharp dependencies "semver"');
    }
    const dir = paquete(conPaquetes);
    const lock = lockDe(dir);
    lock.packages["node_modules/sharp"].dependencies.semver = "^8.0.0";
    guardarLock(dir, lock);
    expect(textoDe(dir)).toContain("no satisface");
  });

  it("seguridad: resolved e integrity deben ser idénticos a los del lock del proyecto", () => {
    const dir = paquete(conPaquetes);
    const proyecto = lockDe(dir);
    proyecto.packages["node_modules/next"].integrity = `sha512-${"B".repeat(86)}==`;
    expect(textoDe(dir, { lockProyecto: proyecto })).toContain("node_modules/next@16.5.0 no coincide con package-lock.json del proyecto");
    const sin = lockDe(dir);
    delete sin.packages["node_modules/next"];
    expect(textoDe(dir, { lockProyecto: sin })).toContain("no coincide con package-lock.json del proyecto");
  });

  it("seguridad: el lock del proyecto con entradas ambiguas (mismo nombre@versión, distinto resolved) se rechaza", () => {
    const dir = paquete(conPaquetes);
    const proyecto = lockDe(dir);
    proyecto.packages["node_modules/otro/node_modules/next"] = { version: "16.5.0", resolved: "https://registry.npmjs.org/next/-/next-16.5.0.tgz?x=1", integrity: INTEGRITY };
    expect(textoDe(dir, { lockProyecto: proyecto })).toContain("next@16.5.0 tiene entradas ambiguas");
  });

  it("seguridad: scripts de instalación o compilación nativa en cualquier profundidad", () => {
    const casos: Array<[string, (d: string) => void]> = [
      ["install", (d) => escribir(d, "node_modules/x/package.json", JSON.stringify({ name: "x", version: "1.0.0", scripts: { install: "node a.js" } }))],
      ["postinstall", (d) => escribir(d, "node_modules/x/package.json", JSON.stringify({ name: "x", version: "1.0.0", scripts: { postinstall: "node a.js" } }))],
      ["preinstall anidado", (d) => {
        escribir(d, "node_modules/x/package.json", JSON.stringify({ name: "x", version: "1.0.0" }));
        escribir(d, "node_modules/x/node_modules/y/package.json", JSON.stringify({ name: "y", version: "1.0.0", scripts: { preinstall: "x" } }));
      }],
      ["binding.gyp", (d) => {
        escribir(d, "node_modules/x/package.json", JSON.stringify({ name: "x", version: "1.0.0" }));
        escribir(d, "node_modules/x/binding.gyp", "{}");
      }],
      ["gypfile", (d) => escribir(d, "node_modules/x/package.json", JSON.stringify({ name: "x", version: "1.0.0", gypfile: true }))],
    ];
    for (const [nombre, preparar] of casos) {
      const dir = paquete(preparar);
      expect(textoDe(dir), nombre).toContain("script de instalación o compilación nativa");
    }
    // un script que no es de instalación (p. ej. test) no cuenta
    expect(textoDe(paquete((d) => escribir(d, "node_modules/x/package.json", JSON.stringify({ name: "x", version: "1.0.0", scripts: { test: "x" } }))))).toBe("");
  });

  it("seguridad: .npmrc con otro contenido, ausente o fuera de la raíz", () => {
    for (const contenido of ["ignore-scripts=false\n", "registry=https://evil.example/\n", "ignore-scripts=true\nregistry=https://evil.example/\n", ""]) {
      const dir = paquete();
      writeFileSync(join(dir, ".npmrc"), contenido);
      expect(textoDe(dir), contenido).toContain(".npmrc: su contenido debe ser exactamente");
    }
    const sin = paquete();
    rmSync(join(sin, ".npmrc"));
    expect(textoDe(sin)).toContain("falta .npmrc");
    expect(textoDe(paquete((d) => escribir(d, "public/.npmrc", "ignore-scripts=true")))).toContain("public/.npmrc: archivo .npmrc que no es el de la raíz");
  });

  it("seguridad: el nombre del package.json debe coincidir con la carpeta", () => {
    const dir = paquete(conPaquetes);
    escribir(dir, "node_modules/next/package.json", JSON.stringify({ name: "otro-paquete", version: "16.5.0" }));
    expect(textoDe(dir)).toContain('node_modules/next: su package.json dice "otro-paquete"');
  });

  it("seguridad: enlaces simbólicos, carpetas con punto y lock oculto dentro de node_modules", () => {
    const conEnlace = paquete((d) => {
      conPaquetes(d);
      symlinkSync("../next", join(d, "node_modules", "sharp", "node_modules", "enlace"));
    });
    expect(textoDe(conEnlace)).toContain("node_modules/sharp/node_modules/enlace: enlace simbólico dentro de node_modules");
    for (const ruta of ["node_modules/.cache/x.txt", "node_modules/next/.oculta/x.txt", "node_modules/@swc/.oculta/x.txt"]) {
      if (ruta.includes("next/.oculta")) continue; // dentro de un paquete (no hijo directo de node_modules) no se vigila
      const dir = paquete((d) => {
        conPaquetes(d);
        escribir(d, ruta, "x");
      });
      expect(textoDe(dir), ruta).toContain("carpeta con punto dentro de node_modules");
    }
    const oculto = paquete((d) => {
      conPaquetes(d);
      escribir(d, "node_modules/.package-lock.json", "{}");
    });
    expect(textoDe(oculto)).toContain("lock oculto de npm");
    // .bin sí se admite
    expect(textoDe(paquete((d) => { conPaquetes(d); escribir(d, "node_modules/.bin/next", "#!/bin/sh"); }))).toBe("");
  });

  it("seguridad: el manifiesto detecta un archivo alterado, agregado o borrado", async () => {
    const dir = paquete(conPaquetes);
    const manifiesto = join(base, `manifiesto-${n}.txt`);
    writeFileSync(manifiesto, generarManifiesto(dir));
    expect((await verificarPaquete(dir, { arranque: false, manifiesto })).errores).toEqual([]);
    escribir(dir, "server.js", "// alterado\n");
    escribir(dir, "public/nuevo.txt", "x");
    rmSync(join(dir, "node_modules", "next", "package.json"));
    const texto = (await verificarPaquete(dir, { arranque: false, manifiesto })).errores.join("\n");
    expect(texto).toContain("server.js: su sha256 no coincide con el manifiesto");
    expect(texto).toContain("public/nuevo.txt: no figura en el manifiesto");
    expect(texto).toContain("node_modules/next/package.json: figura en el manifiesto y no está en el paquete");
    // y como comando
    const mal = spawnSync("node", [script, dir, "--sin-arranque", "--manifiesto", manifiesto]);
    expect(mal.status).toBe(1);
    expect(mal.stderr.toString()).toContain("su sha256 no coincide");
  });

  it("seguridad: encuentra un secreto pasados los 8 MB y uno que cruza el corte entre bloques", () => {
    const BLOQUE = 4 * 1024 * 1024;
    const secreto = `sk-or-v1-${"a1".repeat(20)}`;
    const despues = paquete((d) => escribir(d, ".next/server/grande.js", `${"x".repeat(9 * 1024 * 1024)}\nconst k = "${secreto}";`));
    expect(revisarSecretos(despues).join("\n")).toContain("grande.js: tiene forma de llave de OpenRouter");
    // el secreto empieza 10 bytes antes del corte: solo lo ve el solape
    const cruza = paquete((d) => escribir(d, ".next/server/corte.js", `${"x".repeat(BLOQUE - 10)}${secreto}${"x".repeat(1000)}`));
    expect(revisarSecretos(cruza).join("\n")).toContain("corte.js: tiene forma de llave de OpenRouter");
    // y un archivo grande sin secretos pasa
    const limpio = paquete((d) => escribir(d, ".next/server/limpio.js", "x".repeat(9 * 1024 * 1024)));
    expect(revisarSecretos(limpio)).toEqual([]);
  });
});
