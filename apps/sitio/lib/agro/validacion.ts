import { CANTIDAD_MAX_KG, PRECIO_MAX_KG } from "./calculos";
import { CERTIFICADOS, LINEAS, type Certificado, type Linea } from "./tipos";

/** Límites de longitud de los textos que escribe el visitante (SEC-005). */
export const MAX_NOMBRE = 80;
export const MAX_DESCRIPCION = 500;
export const MAX_DEPARTAMENTO = 60;
export const MAX_PRESENTACION = 80;
export const MAX_MENSAJE = 280;
export const MAX_COMPRADOR = 60;
export const MAX_FICHAS = 50;
export const MAX_OFERTAS = 500;

export function esTexto(valor: unknown, min: number, max: number): valor is string {
  return typeof valor === "string" && valor.trim().length >= min && valor.length <= max;
}

export function esEnteroPositivo(valor: unknown, max = Number.MAX_SAFE_INTEGER): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0 && valor <= max;
}

export function esEnteroNoNegativo(valor: unknown, max = Number.MAX_SAFE_INTEGER): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor >= 0 && valor <= max;
}

export function esLinea(valor: unknown): valor is Linea {
  return typeof valor === "string" && (LINEAS as readonly string[]).includes(valor);
}

export function sonCertificados(valor: unknown): valor is Certificado[] {
  return (
    Array.isArray(valor) &&
    valor.length <= CERTIFICADOS.length &&
    new Set(valor).size === valor.length &&
    valor.every((c) => typeof c === "string" && (CERTIFICADOS as readonly string[]).includes(c))
  );
}

export interface DatosFicha {
  nombre: string;
  linea: Linea;
  descripcion: string;
  departamento: string;
  disponibleKg: number;
  precioKg: number;
  certificados: Certificado[];
  presentacion: string;
}

/** Valida y normaliza (recorta espacios) los datos de una ficha nueva. Devuelve el error o los datos. */
export function validarDatosFicha(x: unknown): { ok: true; valor: DatosFicha } | { ok: false; error: string } {
  if (typeof x !== "object" || x === null) return { ok: false, error: "Faltan los datos de la ficha." };
  const d = x as Record<string, unknown>;
  if (!esTexto(d.nombre, 2, MAX_NOMBRE)) return { ok: false, error: `El nombre debe tener entre 2 y ${MAX_NOMBRE} caracteres.` };
  if (!esLinea(d.linea)) return { ok: false, error: "Elige una línea de producto válida." };
  if (!esTexto(d.descripcion, 1, MAX_DESCRIPCION)) {
    return { ok: false, error: `La descripción es obligatoria y admite hasta ${MAX_DESCRIPCION} caracteres.` };
  }
  if (!esTexto(d.departamento, 2, MAX_DEPARTAMENTO)) return { ok: false, error: "Indica el departamento de origen." };
  if (!esEnteroPositivo(d.disponibleKg, CANTIDAD_MAX_KG)) {
    return { ok: false, error: `La cantidad disponible debe ser un entero entre 1 y ${CANTIDAD_MAX_KG}.` };
  }
  if (!esEnteroPositivo(d.precioKg, PRECIO_MAX_KG)) {
    return { ok: false, error: `El precio por kilo debe ser un entero entre 1 y ${PRECIO_MAX_KG}.` };
  }
  if (!sonCertificados(d.certificados)) return { ok: false, error: "Los certificados no son válidos." };
  if (!esTexto(d.presentacion, 1, MAX_PRESENTACION)) return { ok: false, error: "Indica la presentación del producto." };
  return {
    ok: true,
    valor: {
      nombre: d.nombre.trim(),
      linea: d.linea,
      descripcion: d.descripcion.trim(),
      departamento: d.departamento.trim(),
      disponibleKg: d.disponibleKg,
      precioKg: d.precioKg,
      certificados: [...d.certificados],
      presentacion: d.presentacion.trim(),
    },
  };
}
