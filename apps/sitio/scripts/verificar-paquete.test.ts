// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { probarArranque, revisarBinarios, revisarEnlaces, revisarEstructura, revisarSecretos, verificarPaquete } from "./verificar-paquete.mjs";

const script = join(import.meta.dirname, "verificar-paquete.mjs");
const base = mkdtempSync(join(tmpdir(), "verif-paquete-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

let n = 0;
/** Paquete mínimo válido; `ajustes` lo modifica antes de usarlo. */
function paquete(ajustes?: (dir: string) => void, pkg: Record<string, unknown> = {}) {
  const dir = join(base, `p${n++}`);
  mkdirSync(join(dir, ".next"), { recursive: true });
  writeFileSync(join(dir, "server.js"), "// servidor\n");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", private: true, scripts: { start: "node server.js" }, ...pkg }));
  ajustes?.(dir);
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

  it("falla si el package.json deja dependencias por instalar", () => {
    const dir = paquete(undefined, { dependencies: { next: "16.5.0" } });
    expect(revisarEstructura(dir).join("\n")).toContain("dependencies debe estar vacío");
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
    const ajenos = [".git/config", ".github/workflows/x.yml", ".gitignore", "openspec/x.md", "motor/x.py", ".data/x.json", "cpanel/server.js", "salida/x.zip", "sitio.test.ts", ".npmrc", "copia.zip", "respaldo.tar.gz", "data/x.json"];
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
