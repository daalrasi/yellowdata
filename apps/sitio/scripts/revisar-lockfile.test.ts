import { spawnSync } from "node:child_process";
import { mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { binariosFaltantes, revisarArchivo } from "./revisar-lockfile.mjs";

// jsdom reemplaza URL, por eso se usa dirname en vez de new URL(import.meta.url).
const fixture = (n: string) => join(import.meta.dirname, "fixtures-lockfile", n);
const script = join(import.meta.dirname, "revisar-lockfile.mjs");

describe("revisar-lockfile (ERR-002)", () => {
  it("acepta un lock con todos los binarios (código 0)", () => {
    const r = revisarArchivo(fixture("lock-completo.json"));
    expect(r.codigo).toBe(0);
  });

  it("falla con un lock incompleto y lista cada binario que falta (código 1)", () => {
    const r = revisarArchivo(fixture("lock-incompleto.json"));
    expect(r.codigo).toBe(1);
    const texto = r.mensajes.join("\n");
    for (const falta of [
      "@rolldown/binding-linux-x64-gnu",
      "@rolldown/binding-win32-x64-msvc",
      "@next/swc-linux-x64-gnu",
      "lightningcss-linux-x64-gnu",
      "@tailwindcss/oxide-linux-x64-gnu",
    ]) expect(texto).toContain(falta);
    expect(texto).not.toContain("@rolldown/binding-darwin-arm64");
  });

  it("ignora dependencias opcionales que no son binarios por plataforma (fsevents)", () => {
    const lock = { packages: { "node_modules/vite": { optionalDependencies: { fsevents: "2.3.3" } } } };
    expect(binariosFaltantes(lock)).toEqual([]);
  });

  it("devuelve código 2 si el lock no existe o no es JSON", () => {
    expect(revisarArchivo(fixture("no-existe.json")).codigo).toBe(2);
  });

  it("como comando sale con el código de salida correcto", () => {
    expect(spawnSync("node", [script, fixture("lock-completo.json")]).status).toBe(0);
    const mal = spawnSync("node", [script, fixture("lock-incompleto.json")]);
    expect(mal.status).toBe(1);
    expect(mal.stderr.toString()).toContain("FALTAN");
  });

  describe("falla en cerrado con locks malformados (SEC-003)", () => {
    const dir = mkdtempSync(join(tmpdir(), "lock-"));
    const escribir = (nombre: string, contenido: string) => {
      const ruta = join(dir, nombre);
      writeFileSync(ruta, contenido);
      return ruta;
    };
    const casos: Array<[string, string]> = [
      ["objeto vacío", "{}"],
      ["packages vacío", '{"packages":{}}'],
      ["null", "null"],
      ["lockfileVersion 1 sin packages", '{"lockfileVersion":1,"dependencies":{}}'],
      ["packages sin raíz", '{"packages":{"node_modules/a":{}}}'],
      ["packages sin node_modules", '{"packages":{"":{}}}'],
      ["packages es un arreglo", '{"packages":[]}'],
    ];
    for (const [nombre, json] of casos) {
      it(`código 2 con ${nombre}`, () => {
        const r = revisarArchivo(escribir(`${nombre.replace(/\W/g, "_")}.json`, json));
        expect(r.codigo).toBe(2);
        expect(r.mensajes.join(" ")).toContain("Lock inválido");
      });
    }

    it("rechaza un lock que supera el tope de tamaño (código 2)", () => {
      const r = revisarArchivo(fixture("lock-completo.json"), 100);
      expect(r.codigo).toBe(2);
      expect(r.mensajes.join(" ")).toContain("tope");
    });

    it("funciona como comando a través de un symlink", () => {
      const enlace = join(dir, "enlace-revisar.mjs");
      symlinkSync(script, enlace);
      const mal = spawnSync("node", [enlace, fixture("lock-incompleto.json")]);
      expect(mal.status).toBe(1);
      expect(spawnSync("node", [enlace, fixture("lock-completo.json")]).status).toBe(0);
    });
  });
});
