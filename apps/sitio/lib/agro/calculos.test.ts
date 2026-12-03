import { describe, expect, it } from "vitest";
import {
  CANTIDAD_MAX_KG,
  PRECIO_MAX_KG,
  comision,
  formatoCOP,
  logistica,
  redondearPesos,
  subtotal,
  totalEstimado,
  validarCantidad,
  validarPorcentaje,
} from "./calculos";

describe("validarCantidad (AC2)", () => {
  it("acepta enteros válidos, también como texto de un input", () => {
    expect(validarCantidad(10, 100)).toEqual({ ok: true, valor: 10 });
    expect(validarCantidad("25", 100)).toEqual({ ok: true, valor: 25 });
    expect(validarCantidad(100, 100)).toEqual({ ok: true, valor: 100 });
  });

  it.each([
    ["cero", 0],
    ["cero como texto", "0"],
    ["negativo", -5],
    ["texto no numérico", "abc"],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
    ["decimal", 2.5],
    ["vacío", ""],
    ["null", null],
    ["undefined", undefined],
    ["objeto", {}],
    ["notación científica", "1e3"],
    ["mayor al disponible", 101],
  ])("rechaza %s", (_nombre, entrada) => {
    const r = validarCantidad(entrada, 100);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
  });
});

describe("subtotal, logística y comisión", () => {
  it("calculan en pesos enteros", () => {
    expect(subtotal(100, 6800)).toEqual({ ok: true, valor: 680000 });
    expect(logistica(100, 350)).toEqual({ ok: true, valor: 35000 });
    expect(comision(680000, 5)).toEqual({ ok: true, valor: 34000 });
  });

  it("redondea mitad hacia arriba al peso", () => {
    expect(redondearPesos(0.5)).toBe(1);
    expect(redondearPesos(2.4)).toBe(2);
    expect(comision(1010, 5)).toEqual({ ok: true, valor: 51 }); // 50,5 → 51
    expect(comision(990, 2.5)).toEqual({ ok: true, valor: 25 }); // 24,75 → 25
  });

  it("valida el porcentaje entre 0 y 30", () => {
    expect(validarPorcentaje(0).ok).toBe(true);
    expect(validarPorcentaje(30).ok).toBe(true);
    for (const malo of [-1, 30.01, Number.NaN, Number.POSITIVE_INFINITY, "5", null]) {
      expect(validarPorcentaje(malo).ok).toBe(false);
      expect(comision(1000, malo).ok).toBe(false);
    }
  });

  it("rechaza precios, costos y bases negativos o no numéricos", () => {
    expect(subtotal(10, -1).ok).toBe(false);
    expect(subtotal(10, Number.NaN).ok).toBe(false);
    expect(subtotal(10, "100").ok).toBe(false);
    expect(logistica(10, -50).ok).toBe(false);
    expect(comision(-100, 5).ok).toBe(false);
    expect(subtotal(0, 100).ok).toBe(false);
  });
});

describe("topes (SEC-004)", () => {
  it("rechaza precios y costos por encima de PRECIO_MAX_KG", () => {
    expect(subtotal(1, PRECIO_MAX_KG).ok).toBe(true);
    expect(subtotal(1, PRECIO_MAX_KG + 1).ok).toBe(false);
    expect(logistica(1, PRECIO_MAX_KG + 1).ok).toBe(false);
  });

  it("rechaza cantidades por encima de CANTIDAD_MAX_KG y resultados que no son enteros seguros", () => {
    expect(validarCantidad(CANTIDAD_MAX_KG + 1, Number.MAX_SAFE_INTEGER).ok).toBe(false);
    expect(Number.isSafeInteger(CANTIDAD_MAX_KG * PRECIO_MAX_KG)).toBe(false); // 1e16
    expect(subtotal(CANTIDAD_MAX_KG, PRECIO_MAX_KG).ok).toBe(false);
    expect(logistica(CANTIDAD_MAX_KG, PRECIO_MAX_KG).ok).toBe(false);
  });
});

describe("totalEstimado", () => {
  it("suma subtotal y logística", () => {
    const r = totalEstimado({ cantidad: 200, precioKg: 4150, costoKg: 300, disponibleKg: 500 });
    expect(r).toEqual({ ok: true, valor: { subtotal: 830000, logistica: 60000, total: 890000 } });
  });

  it("acepta precio y logística en cero (total cero, nunca negativo)", () => {
    const r = totalEstimado({ cantidad: 5, precioKg: 0, costoKg: 0, disponibleKg: 10 });
    expect(r).toEqual({ ok: true, valor: { subtotal: 0, logistica: 0, total: 0 } });
  });

  it("rechaza cantidades inválidas, precio negativo y logística negativa", () => {
    const base = { precioKg: 1000, costoKg: 100, disponibleKg: 50 };
    for (const cantidad of [0, -1, "abc", Number.NaN, Number.POSITIVE_INFINITY, 51]) {
      expect(totalEstimado({ ...base, cantidad }).ok).toBe(false);
    }
    expect(totalEstimado({ ...base, cantidad: 10, precioKg: -1 }).ok).toBe(false);
    expect(totalEstimado({ ...base, cantidad: 10, costoKg: -1 }).ok).toBe(false);
  });

  it("nunca devuelve un total negativo", () => {
    for (const precioKg of [-5, 0, 5]) {
      const r = totalEstimado({ cantidad: 3, precioKg, costoKg: 10, disponibleKg: 10 });
      if (r.ok) expect(r.valor.total).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("formatoCOP", () => {
  it("usa punto de miles, sin decimales y sin espacio", () => {
    expect(formatoCOP(6800)).toBe("$6.800");
    expect(formatoCOP(1234567)).toBe("$1.234.567");
    expect(formatoCOP(0)).toBe("$0");
    expect(formatoCOP(Number.NaN)).toBe("$0");
  });
});
