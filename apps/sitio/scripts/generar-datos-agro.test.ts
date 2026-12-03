import { describe, expect, it } from "vitest";
import { generarDatos, serializar } from "./generar-datos-agro.mjs";

const NOMBRES_DE_PILA = [
  "juan", "jose", "maria", "carlos", "luis", "pedro", "ana", "rosa", "jorge", "miguel", "pablo", "andres",
  "daniel", "luz", "carmen", "jesus", "antonio", "manuel", "santiago", "sofia", "camila", "laura", "diego",
  "fernando", "ricardo", "alberto", "gloria", "marta", "elena", "aurora", "rocio", "esperanza",
];
const APELLIDOS = ["garcia", "rodriguez", "martinez", "lopez", "gonzalez", "perez", "gomez", "sanchez", "ramirez", "torres"];

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

describe("generador de datos agro", () => {
  it("es determinista: dos corridas dan el mismo resultado", () => {
    expect(serializar(generarDatos())).toBe(serializar(generarDatos()));
  });

  it("produce las cantidades esperadas", () => {
    const d = generarDatos();
    expect(d.productores).toHaveLength(30);
    expect(d.productos).toHaveLength(60);
    expect(d.rutas).toHaveLength(10);
    expect(d.ofertas).toHaveLength(20);
    expect(new Set(d.productos.map((p: { linea: string }) => p.linea)).size).toBe(5);
  });

  it("ningún nombre de productor contiene nombres de pila ni apellidos comunes", () => {
    for (const p of generarDatos().productores as Array<{ nombre: string }>) {
      const palabras = sinTildes(p.nombre).split(/\s+/);
      for (const palabra of palabras) {
        expect(NOMBRES_DE_PILA, p.nombre).not.toContain(palabra);
        expect(APELLIDOS, p.nombre).not.toContain(palabra);
      }
    }
  });

  it("es coherente: ofertas dentro del disponible y rutas con origen en departamentos con productores", () => {
    const d = generarDatos();
    const deptos = new Set(d.productores.map((p: { departamento: string }) => p.departamento));
    for (const r of d.rutas) expect(deptos.has(r.origen.departamento)).toBe(true);
    const porId = new Map(d.productos.map((p: { id: string; disponibleKg: number }) => [p.id, p]));
    const sumas = new Map<string, number>();
    for (const o of d.ofertas) {
      sumas.set(o.productoId, (sumas.get(o.productoId) ?? 0) + o.cantidadKg);
      expect(sumas.get(o.productoId)!).toBeLessThanOrEqual((porId.get(o.productoId) as { disponibleKg: number }).disponibleKg);
    }
  });

  it("no incluye números de certificado ni datos personales: solo el tipo", () => {
    for (const p of generarDatos().productos as Array<{ certificados: string[] }>) {
      for (const c of p.certificados) expect(["ICA", "INVIMA", "Sanitario"]).toContain(c);
    }
  });
});
