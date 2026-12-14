import { beforeEach, describe, expect, it } from "vitest";
import { estadoInicial } from "./datos";
import { CLAVE_ESTADO, MAX_BYTES_ESTADO, guardarEstado, leerEstado, validarEstado } from "./estado-guardado";

function almacenFalso(inicial: Record<string, string> = {}) {
  const datos = { ...inicial };
  return {
    datos,
    getItem: (k: string) => (k in datos ? datos[k] : null),
    setItem: (k: string, v: string) => {
      datos[k] = v;
    },
    removeItem: (k: string) => {
      delete datos[k];
    },
  };
}

const fichaValida = () => ({
  id: "fic-001",
  productorId: "prd-001",
  nombre: "Cebolla",
  linea: "hortalizas",
  descripcion: "ok",
  departamento: "Boyacá",
  disponibleKg: 10,
  precioKg: 1000,
  certificados: [],
  presentacion: "Bulto",
  estado: "pendiente",
});

const clon = () => JSON.parse(JSON.stringify(estadoInicial()));

describe("validarEstado (AC4)", () => {
  it("acepta el estado inicial", () => {
    expect(validarEstado(clon())).toEqual(estadoInicial());
  });

  it.each([
    ["null", null],
    ["texto", "hola"],
    ["arreglo", []],
    ["versión distinta", { ...clon(), version: 2 }],
    ["ofertas no es arreglo", { ...clon(), ofertas: "x" }],
    ["rol inválido", { ...clon(), rol: "admin" }],
    ["marca inválida", { ...clon(), marcaId: "otra" }],
    ["comisión fuera de rango", { ...clon(), comisionPct: 99 }],
    ["comisión negativa", { ...clon(), comisionPct: -1 }],
    ["comisión NaN", { ...clon(), comisionPct: Number.NaN }],
    ["comisión como texto", { ...clon(), comisionPct: "5" }],
  ])("rechaza %s", (_n, valor) => {
    expect(validarEstado(valor)).toBeNull();
  });

  it("rechaza campos internos incorrectos", () => {
    const mutaciones: Array<(e: ReturnType<typeof clon>) => void> = [
      (e) => (e.ofertas[0].estado = "hackeada"),
      (e) => (e.ofertas[0].cantidadKg = -3),
      (e) => (e.ofertas[0].cantidadKg = "10"),
      (e) => (e.ofertas[0].precioKg = Number.MAX_VALUE),
      (e) => (e.ofertas[0].productoId = "pro-999"),
      (e) => (e.ofertas[0].rutaId = "rut-99"),
      (e) => (e.ofertas[0].id = "<script>"),
      (e) => (e.ofertas[0].comprador = "x".repeat(10_000)),
      (e) => (e.productos[0].nombre = "x".repeat(81)),
      (e) => (e.productos[0].descripcion = "x".repeat(501)),
      (e) => (e.productos[0].linea = "otra"),
      (e) => (e.productos[0].certificados = ["FALSO"]),
      (e) => (e.productos[0].disponibleKg = -1),
      (e) => (e.productos[0].precioKg = 1.5),
      (e) => (e.productos[0].productorId = "prd-999"),
      (e) => (e.productos[1].id = e.productos[0].id),
      (e) => e.fichas.push({ id: "fic-001", estado: "rara" }),
      // SEC-004: topes
      (e) => (e.productos[0].disponibleKg = 1_000_000_001),
      (e) => (e.productos[0].precioKg = 10_000_001),
      (e) => (e.productos[0].precioKg = Number.MAX_SAFE_INTEGER),
      (e) => (e.ofertas[0].cantidadKg = 1_000_000_001),
      (e) => e.fichas.push({ ...fichaValida(), disponibleKg: 1_000_000_001 }),
      (e) => e.fichas.push({ ...fichaValida(), precioKg: 10_000_001 }),
      // SEC-004: coherencia de ofertas con el producto y la ruta
      (e) => (e.ofertas[0].precioKg = e.ofertas[0].precioKg + 1),
      (e) => (e.ofertas[0].precioKg = 1),
      (e) => (e.ofertas[0].productoId = "pro-999"),
      (e) => (e.ofertas[0].rutaId = "rut-99"),
    ];
    for (const mutar of mutaciones) {
      const e = clon();
      mutar(e);
      expect(validarEstado(e)).toBeNull();
    }
  });

  it("descarta campos desconocidos", () => {
    const e = { ...clon(), extra: "<img onerror=alert(1)>" };
    const r = validarEstado(e);
    expect(r).not.toBeNull();
    expect(r).not.toHaveProperty("extra");
  });
});

describe("contaminación de prototipo (SEC-005)", () => {
  const casos = [
    ["__proto__", '{"__proto__":{"rol":"admin"}}'],
    ["constructor", '{"constructor":{"prototype":{"x":1}}}'],
    ["__proto__ dentro de un estado válido", JSON.stringify({ ...clon(), rol: "operador" }).replace("{", '{"__proto__":{"rol":"admin","x":1},')],
  ];
  it.each(casos)("JSON con %s no altera Object.prototype", (_n, json) => {
    const almacen = almacenFalso({ [CLAVE_ESTADO]: json });
    const r = leerEstado(almacen);
    expect(({} as Record<string, unknown>).rol).toBeUndefined();
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty("rol");
    if (r !== null) {
      expect(Object.keys(r).sort()).toEqual(["comisionPct", "fichas", "marcaId", "ofertas", "productos", "rol", "version"]);
      expect(r.rol).not.toBe("admin");
    }
  });
});

describe("leerEstado / guardarEstado (AC4)", () => {
  let almacen: ReturnType<typeof almacenFalso>;
  beforeEach(() => {
    almacen = almacenFalso();
  });

  it("recupera un estado válido guardado", () => {
    const e = { ...estadoInicial(), rol: "operador" as const, comisionPct: 12 };
    expect(guardarEstado(e, almacen)).toBe(true);
    expect(leerEstado(almacen)).toEqual(e);
  });

  it("sin nada guardado devuelve null", () => {
    expect(leerEstado(almacen)).toBeNull();
  });

  it("JSON corrupto devuelve null", () => {
    almacen.datos[CLAVE_ESTADO] = "{no es json";
    expect(leerEstado(almacen)).toBeNull();
  });

  it("tipos incorrectos o textos gigantes devuelven null", () => {
    almacen.datos[CLAVE_ESTADO] = JSON.stringify({ version: 1, ofertas: 5 });
    expect(leerEstado(almacen)).toBeNull();
    const e = clon();
    e.productos[0].nombre = "x".repeat(MAX_BYTES_ESTADO);
    almacen.datos[CLAVE_ESTADO] = JSON.stringify(e);
    expect(leerEstado(almacen)).toBeNull();
  });

  it("no guarda un estado que supera el límite de tamaño", () => {
    const e = estadoInicial();
    e.productos[0].descripcion = "x".repeat(MAX_BYTES_ESTADO);
    expect(guardarEstado(e, almacen)).toBe(false);
  });

  it("un storage que lanza al leer o al escribir no rompe", () => {
    const roto = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new DOMException("lleno", "QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(leerEstado(roto)).toBeNull();
    expect(guardarEstado(estadoInicial(), roto)).toBe(false);
  });

  it("sin storage disponible no rompe", () => {
    expect(leerEstado(null)).toBeNull();
    expect(guardarEstado(estadoInicial(), null)).toBe(false);
  });
});
