/**
 * Único lugar donde la demo agro hace cuentas de dinero (AGR-002, R9).
 *
 * Reglas:
 * - Todo va en pesos colombianos (COP) enteros. No hay centavos.
 * - Cantidades: solo kilos ENTEROS mayores que cero (sin decimales); así no hay ambigüedad de
 *   redondeo en el inventario. Se aceptan números o cadenas de dígitos (lo que entrega un input).
 * - Redondeo: `redondearPesos` aplica Math.round, o sea mitad hacia arriba al peso entero; se
 *   redondea una sola vez por concepto (subtotal, logística, comisión), nunca en cadena.
 * - Precios, costos y bases no pueden ser negativos ni no finitos; el total nunca es negativo.
 * - Las funciones son puras y devuelven un resultado discriminado, sin lanzar excepciones.
 */

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

export const COMISION_MAX_PCT = 30;
/** Tope de seguridad para evitar desbordes con entradas absurdas. */
export const CANTIDAD_MAX_KG = 1_000_000_000;
/** Tope del precio (y del costo de ruta) por kilo: 10 millones de COP. */
export const PRECIO_MAX_KG = 10_000_000;
const PESOS_MAX = Number.MAX_SAFE_INTEGER;

const ok = <T,>(valor: T): Resultado<T> => ({ ok: true, valor });
const fallo = <T = never,>(error: string): Resultado<T> => ({ ok: false, error });

/** Redondea al peso entero: mitad hacia arriba (Math.round). */
export function redondearPesos(valor: number): number {
  return Math.round(valor);
}

function aNumero(entrada: unknown): number | null {
  if (typeof entrada === "number") return entrada;
  if (typeof entrada === "string") {
    const t = entrada.trim();
    if (t === "") return null;
    if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return Number.NaN;
    return Number(t);
  }
  return null;
}

/** Valida una cantidad en kilos contra el disponible. Devuelve los kilos enteros. */
export function validarCantidad(cantidad: unknown, disponibleKg: number): Resultado<number> {
  const n = aNumero(cantidad);
  if (n === null) return fallo("Escribe la cantidad en kilos.");
  if (!Number.isFinite(n)) return fallo("La cantidad debe ser un número.");
  if (!Number.isInteger(n)) return fallo("La cantidad debe ser un número entero de kilos.");
  if (n < 0) return fallo("La cantidad no puede ser negativa.");
  if (n === 0) return fallo("La cantidad debe ser mayor que cero.");
  if (n > CANTIDAD_MAX_KG) return fallo("La cantidad es demasiado grande.");
  if (!Number.isFinite(disponibleKg) || disponibleKg < 0) return fallo("El disponible del producto no es válido.");
  if (n > disponibleKg) return fallo(`Solo hay ${disponibleKg} kg disponibles.`);
  return ok(n);
}

/** Valida un monto en pesos (precio por kilo, costo por kilo o base): finito y no negativo. */
export function validarPesos(valor: unknown, nombre = "El valor", tope = PESOS_MAX): Resultado<number> {
  if (typeof valor !== "number" || !Number.isFinite(valor)) return fallo(`${nombre} debe ser un número.`);
  if (valor < 0) return fallo(`${nombre} no puede ser negativo.`);
  if (valor > tope) return fallo(`${nombre} es demasiado grande.`);
  return ok(valor);
}

/** Porcentaje de comisión permitido: de 0 a 30 (puede tener decimales). */
export function validarPorcentaje(pct: unknown): Resultado<number> {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return fallo("El porcentaje debe ser un número.");
  if (pct < 0 || pct > COMISION_MAX_PCT) return fallo(`El porcentaje debe estar entre 0 y ${COMISION_MAX_PCT}.`);
  return ok(pct);
}

function cantidadPositiva(cantidad: unknown): Resultado<number> {
  // Sin tope de disponible: el llamador que lo necesite usa validarCantidad.
  return validarCantidad(cantidad, CANTIDAD_MAX_KG);
}

/** Subtotal = cantidad × precio por kilo, en pesos enteros. */
export function subtotal(cantidad: unknown, precioKg: unknown): Resultado<number> {
  const c = cantidadPositiva(cantidad);
  if (!c.ok) return c;
  const p = validarPesos(precioKg, "El precio por kilo", PRECIO_MAX_KG);
  if (!p.ok) return p;
  const resultado = redondearPesos(c.valor * p.valor);
  if (!Number.isSafeInteger(resultado)) return fallo("El subtotal es demasiado grande.");
  return ok(resultado);
}

/** Logística = cantidad × costo por kilo de la ruta, en pesos enteros. */
export function logistica(cantidad: unknown, costoKg: unknown): Resultado<number> {
  const c = cantidadPositiva(cantidad);
  if (!c.ok) return c;
  const k = validarPesos(costoKg, "El costo de la ruta por kilo", PRECIO_MAX_KG);
  if (!k.ok) return k;
  const resultado = redondearPesos(c.valor * k.valor);
  if (!Number.isSafeInteger(resultado)) return fallo("La logística es demasiado grande.");
  return ok(resultado);
}

/** Comisión = base × pct / 100, redondeada al peso. pct validado entre 0 y 30. */
export function comision(base: unknown, pct: unknown): Resultado<number> {
  const b = validarPesos(base, "La base de la comisión");
  if (!b.ok) return b;
  const p = validarPorcentaje(pct);
  if (!p.ok) return p;
  return ok(redondearPesos((b.valor * p.valor) / 100));
}

export interface EntradaTotal {
  cantidad: unknown;
  precioKg: unknown;
  costoKg: unknown;
  disponibleKg: number;
}

export interface Totales {
  subtotal: number;
  logistica: number;
  total: number;
}

/** Total estimado para el comprador: subtotal + logística (la comisión la cobra el operador al productor). */
export function totalEstimado(entrada: EntradaTotal): Resultado<Totales> {
  const c = validarCantidad(entrada.cantidad, entrada.disponibleKg);
  if (!c.ok) return c;
  const s = subtotal(c.valor, entrada.precioKg);
  if (!s.ok) return s;
  const l = logistica(c.valor, entrada.costoKg);
  if (!l.ok) return l;
  const total = s.valor + l.valor;
  if (!Number.isSafeInteger(total) || total < 0) return fallo("El total no es válido.");
  return ok({ subtotal: s.valor, logistica: l.valor, total });
}

/** Formato de pesos colombianos sin decimales y sin espacio: «$6.800». */
export function formatoCOP(valor: number): string {
  const n = Number.isFinite(valor) ? valor : 0;
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(n)
    .replace(/[\s ]+/g, "");
}
