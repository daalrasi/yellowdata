import { describe, expect, it } from "vitest";
import { estadoInicial } from "./datos";
import { comisiones, fichasPendientes, ventasMes } from "./indicadores";
import { aplicarAccion, reductor } from "./reductor";

const FICHA = {
  nombre: "Cebolla larga",
  linea: "hortalizas",
  descripcion: "<script>alert(1)</script>",
  departamento: "Boyacá",
  disponibleKg: 300,
  precioKg: 2500,
  certificados: ["ICA"],
  presentacion: "Bulto de 25 kg",
};

function productoConStock() {
  const e = estadoInicial();
  // Un producto sin ofertas sembradas, para aislar los cálculos.
  const usados = new Set(e.ofertas.map((o) => o.productoId));
  const p = e.productos.find((x) => !usados.has(x.id) && x.disponibleKg >= 200)!;
  return { e, p };
}

describe("reductor de la demo", () => {
  it("aceptar una oferta descuenta inventario y suma a ventas y comisiones", () => {
    const { e, p } = productoConStock();
    const antesVentas = ventasMes(e);
    const antesCom = comisiones(e);
    const enviada = aplicarAccion(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad: "100" });
    expect(enviada.ok).toBe(true);
    if (!enviada.ok) return;
    const oferta = enviada.valor.ofertas.at(-1)!;
    expect(oferta.estado).toBe("pendiente");
    expect(ventasMes(enviada.valor)).toBe(antesVentas); // pendiente aún no vende

    const aceptada = reductor(enviada.valor, { tipo: "responderOferta", id: oferta.id, decision: "aceptar" });
    const producto = aceptada.productos.find((x) => x.id === p.id)!;
    expect(producto.disponibleKg).toBe(p.disponibleKg - 100);
    expect(ventasMes(aceptada)).toBe(antesVentas + 100 * p.precioKg);
    expect(comisiones(aceptada)).toBeGreaterThan(antesCom);
  });

  it("rechazar una oferta no toca el inventario", () => {
    const { e, p } = productoConStock();
    const r1 = reductor(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad: 50 });
    const id = r1.ofertas.at(-1)!.id;
    const r2 = reductor(r1, { tipo: "responderOferta", id, decision: "rechazar" });
    expect(r2.productos.find((x) => x.id === p.id)!.disponibleKg).toBe(p.disponibleKg);
    expect(r2.ofertas.at(-1)!.estado).toBe("rechazada");
  });

  it("rechaza ofertas con cantidad mayor al disponible, cero, negativa o no numérica", () => {
    const { e, p } = productoConStock();
    for (const cantidad of [p.disponibleKg + 1, 0, -4, "abc", Number.NaN, Number.POSITIVE_INFINITY]) {
      const r = aplicarAccion(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad });
      expect(r.ok).toBe(false);
      expect(reductor(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad })).toBe(e);
    }
  });

  it("toma el precio del producto, no de lo que mande la UI", () => {
    const { e, p } = productoConStock();
    const accion = { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad: 10, precioKg: 1 } as never;
    const r = aplicarAccion(e, accion);
    expect(r.ok && r.valor.ofertas.at(-1)!.precioKg).toBe(p.precioKg);
  });

  it("rechaza producto o ruta inexistente y ruta inactiva", () => {
    const { e, p } = productoConStock();
    expect(aplicarAccion(e, { tipo: "enviarOferta", productoId: "pro-999", rutaId: "rut-01", cantidad: 1 }).ok).toBe(false);
    expect(aplicarAccion(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-99", cantidad: 1 }).ok).toBe(false);
    expect(aplicarAccion(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-05", cantidad: 1 }).ok).toBe(false);
  });

  it("no acepta dos veces la misma oferta ni una que ya no cabe", () => {
    const { e, p } = productoConStock();
    const r1 = reductor(e, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad: p.disponibleKg });
    const r1b = reductor(r1, { tipo: "enviarOferta", productoId: p.id, rutaId: "rut-01", cantidad: 1 });
    const [a, b] = r1b.ofertas.slice(-2);
    const r2 = reductor(r1b, { tipo: "responderOferta", id: a.id, decision: "aceptar" });
    expect(aplicarAccion(r2, { tipo: "responderOferta", id: a.id, decision: "aceptar" }).ok).toBe(false);
    expect(aplicarAccion(r2, { tipo: "responderOferta", id: b.id, decision: "aceptar" }).ok).toBe(false);
    expect(r2.productos.find((x) => x.id === p.id)!.disponibleKg).toBe(0);
  });

  it("una ficha nueva queda pendiente y al aprobarla se vuelve producto del marketplace", () => {
    const e = estadoInicial();
    const r1 = aplicarAccion(e, { tipo: "crearFicha", datos: FICHA });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(fichasPendientes(r1.valor)).toBe(1);
    expect(r1.valor.productos).toHaveLength(e.productos.length);
    const ficha = r1.valor.fichas[0];
    expect(ficha.descripcion).toBe("<script>alert(1)</script>"); // se guarda como texto; React lo escapa

    const r2 = reductor(r1.valor, { tipo: "moderarFicha", id: ficha.id, decision: "aprobar" });
    expect(fichasPendientes(r2)).toBe(0);
    expect(r2.productos).toHaveLength(e.productos.length + 1);
    expect(r2.productos.at(-1)).toMatchObject({ nombre: "Cebolla larga", estado: "aprobado", disponibleKg: 300 });

    const r3 = reductor(r1.valor, { tipo: "moderarFicha", id: ficha.id, decision: "rechazar" });
    expect(r3.productos).toHaveLength(e.productos.length);
    expect(r3.fichas[0].estado).toBe("rechazada");
  });

  it("rechaza fichas inválidas", () => {
    const e = estadoInicial();
    const malas = [
      { ...FICHA, nombre: "" },
      { ...FICHA, nombre: "x".repeat(81) },
      { ...FICHA, descripcion: "x".repeat(501) },
      { ...FICHA, linea: "otra" },
      { ...FICHA, precioKg: -1 },
      { ...FICHA, precioKg: "100" },
      { ...FICHA, disponibleKg: 0 },
      { ...FICHA, disponibleKg: 1_000_000_001 },
      { ...FICHA, disponibleKg: Number.MAX_SAFE_INTEGER },
      { ...FICHA, precioKg: 10_000_001 },
      { ...FICHA, precioKg: Number.MAX_SAFE_INTEGER },
      { ...FICHA, certificados: ["FALSO"] },
      null,
    ];
    for (const datos of malas) expect(aplicarAccion(e, { tipo: "crearFicha", datos }).ok).toBe(false);
  });

  it("valida comisión, marca y rol, y reinicia a la semilla", () => {
    const e = estadoInicial();
    expect(reductor(e, { tipo: "setComision", pct: 12 }).comisionPct).toBe(12);
    expect(aplicarAccion(e, { tipo: "setComision", pct: 31 }).ok).toBe(false);
    expect(aplicarAccion(e, { tipo: "setComision", pct: "5" }).ok).toBe(false);
    expect(reductor(e, { tipo: "setMarca", marcaId: "red-llanera" }).marcaId).toBe("red-llanera");
    expect(aplicarAccion(e, { tipo: "setMarca", marcaId: "x" }).ok).toBe(false);
    expect(reductor(e, { tipo: "setRol", rol: "operador" }).rol).toBe("operador");
    expect(aplicarAccion(e, { tipo: "setRol", rol: "root" }).ok).toBe(false);
    const cambiado = reductor(e, { tipo: "setRol", rol: "productor" });
    expect(reductor(cambiado, { tipo: "reiniciar" })).toEqual(estadoInicial());
  });
});
