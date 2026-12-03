import { PRODUCTORES, RUTAS } from "./datos";
import { esMarcaId } from "./marcas";
import {
  ESTADOS_FICHA,
  ESTADOS_OFERTA,
  ROLES,
  type EstadoDemo,
  type Ficha,
  type Oferta,
  type Producto,
} from "./tipos";
import {
  MAX_COMPRADOR,
  MAX_DEPARTAMENTO,
  MAX_DESCRIPCION,
  MAX_FICHAS,
  MAX_MENSAJE,
  MAX_NOMBRE,
  MAX_OFERTAS,
  MAX_PRESENTACION,
  esEnteroNoNegativo,
  esEnteroPositivo,
  esLinea,
  esTexto,
  sonCertificados,
} from "./validacion";
import { CANTIDAD_MAX_KG, COMISION_MAX_PCT, PRECIO_MAX_KG } from "./calculos";

export const CLAVE_ESTADO = "yellowdata.agro.v1";
/** Tamaño máximo del JSON que se acepta leer de localStorage (caracteres). */
export const MAX_BYTES_ESTADO = 200 * 1024;
const MAX_PRODUCTOS = 500;

const ID_PRODUCTO = /^pro-\d{3,6}$/;
const ID_OFERTA = /^ofe-\d{3,6}$/;
const ID_FICHA = /^fic-\d{3,6}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T[\d:.+Z-]{4,20}$/;

const idsProductores = new Set(PRODUCTORES.map((p) => p.id));
const idsRutas = new Set(RUTAS.map((r) => r.id));

function enumDe<T extends string>(lista: readonly T[], valor: unknown): valor is T {
  return typeof valor === "string" && (lista as readonly string[]).includes(valor);
}

function objeto(x: unknown): Record<string, unknown> | null {
  return typeof x === "object" && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}

function validarProducto(x: unknown): Producto | null {
  const d = objeto(x);
  if (!d) return null;
  if (typeof d.id !== "string" || !ID_PRODUCTO.test(d.id)) return null;
  if (typeof d.productorId !== "string" || !idsProductores.has(d.productorId)) return null;
  if (!esTexto(d.nombre, 1, MAX_NOMBRE) || !esTexto(d.descripcion, 0, MAX_DESCRIPCION)) return null;
  if (!esLinea(d.linea) || !esTexto(d.departamento, 1, MAX_DEPARTAMENTO)) return null;
  if (d.unidad !== "kg" || d.estado !== "aprobado") return null;
  if (!esEnteroNoNegativo(d.disponibleKg, CANTIDAD_MAX_KG) || !esEnteroNoNegativo(d.precioKg, PRECIO_MAX_KG)) return null;
  if (!sonCertificados(d.certificados) || !esTexto(d.presentacion, 1, MAX_PRESENTACION)) return null;
  return {
    id: d.id,
    productorId: d.productorId,
    nombre: d.nombre,
    linea: d.linea,
    descripcion: d.descripcion,
    departamento: d.departamento,
    unidad: "kg",
    disponibleKg: d.disponibleKg,
    precioKg: d.precioKg,
    certificados: [...d.certificados],
    presentacion: d.presentacion,
    estado: "aprobado",
  };
}

function validarOferta(x: unknown, productos: Map<string, Producto>): Oferta | null {
  const d = objeto(x);
  if (!d) return null;
  if (typeof d.id !== "string" || !ID_OFERTA.test(d.id)) return null;
  const producto = typeof d.productoId === "string" ? productos.get(d.productoId) : undefined;
  if (!producto || typeof d.productoId !== "string") return null;
  if (typeof d.rutaId !== "string" || !idsRutas.has(d.rutaId)) return null;
  // El precio de una oferta debe coincidir con el del producto (SEC-004): todo o nada.
  if (!esEnteroPositivo(d.cantidadKg, CANTIDAD_MAX_KG) || d.precioKg !== producto.precioKg) return null;
  if (!enumDe(ESTADOS_OFERTA, d.estado)) return null;
  if (typeof d.fecha !== "string" || !FECHA.test(d.fecha)) return null;
  if (!esTexto(d.comprador, 1, MAX_COMPRADOR)) return null;
  if (d.mensaje !== undefined && !esTexto(d.mensaje, 0, MAX_MENSAJE)) return null;
  const oferta: Oferta = {
    id: d.id,
    productoId: d.productoId,
    rutaId: d.rutaId,
    cantidadKg: d.cantidadKg,
    precioKg: d.precioKg,
    estado: d.estado,
    fecha: d.fecha,
    comprador: d.comprador,
  };
  if (typeof d.mensaje === "string") oferta.mensaje = d.mensaje;
  return oferta;
}

function validarFicha(x: unknown): Ficha | null {
  const d = objeto(x);
  if (!d) return null;
  if (typeof d.id !== "string" || !ID_FICHA.test(d.id)) return null;
  if (typeof d.productorId !== "string" || !idsProductores.has(d.productorId)) return null;
  if (!esTexto(d.nombre, 1, MAX_NOMBRE) || !esTexto(d.descripcion, 0, MAX_DESCRIPCION)) return null;
  if (!esLinea(d.linea) || !esTexto(d.departamento, 1, MAX_DEPARTAMENTO)) return null;
  if (!esEnteroPositivo(d.disponibleKg, CANTIDAD_MAX_KG) || !esEnteroPositivo(d.precioKg, PRECIO_MAX_KG)) return null;
  if (!sonCertificados(d.certificados) || !esTexto(d.presentacion, 1, MAX_PRESENTACION)) return null;
  if (!enumDe(ESTADOS_FICHA, d.estado)) return null;
  return {
    id: d.id,
    productorId: d.productorId,
    nombre: d.nombre,
    linea: d.linea,
    descripcion: d.descripcion,
    departamento: d.departamento,
    disponibleKg: d.disponibleKg,
    precioKg: d.precioKg,
    certificados: [...d.certificados],
    presentacion: d.presentacion,
    estado: d.estado,
  };
}

function lista<T>(x: unknown, max: number, validar: (e: unknown) => T | null): T[] | null {
  if (!Array.isArray(x) || x.length > max) return null;
  const salida: T[] = [];
  for (const e of x) {
    const v = validar(e);
    if (v === null) return null;
    salida.push(v);
  }
  return salida;
}

function idsUnicos(items: { id: string }[]): boolean {
  return new Set(items.map((i) => i.id)).size === items.length;
}

/**
 * Valida a mano (sin dependencias) un valor desconocido leído del navegador. Devuelve un estado
 * nuevo con solo los campos conocidos, o null si algo no cuadra: el llamador vuelve a la semilla.
 */
export function validarEstado(x: unknown): EstadoDemo | null {
  const d = objeto(x);
  if (!d || d.version !== 1) return null;
  const productos = lista(d.productos, MAX_PRODUCTOS, validarProducto);
  if (!productos || !idsUnicos(productos)) return null;
  const porId = new Map(productos.map((p) => [p.id, p]));
  const ofertas = lista(d.ofertas, MAX_OFERTAS, (e) => validarOferta(e, porId));
  if (!ofertas || !idsUnicos(ofertas)) return null;
  const fichas = lista(d.fichas, MAX_FICHAS, validarFicha);
  if (!fichas || !idsUnicos(fichas)) return null;
  if (typeof d.comisionPct !== "number" || !Number.isFinite(d.comisionPct)) return null;
  if (d.comisionPct < 0 || d.comisionPct > COMISION_MAX_PCT) return null;
  if (!esMarcaId(d.marcaId)) return null;
  if (!enumDe(ROLES, d.rol)) return null;
  return { version: 1, ofertas, fichas, productos, comisionPct: d.comisionPct, marcaId: d.marcaId, rol: d.rol };
}

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function almacenPorDefecto(): Almacen | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Lee y valida el estado guardado. Cualquier problema (sin storage, corrupto, enorme, inválido) da null. */
export function leerEstado(storage?: Almacen | null): EstadoDemo | null {
  try {
    const almacen = storage === undefined ? almacenPorDefecto() : storage;
    if (!almacen) return null;
    const crudo = almacen.getItem(CLAVE_ESTADO);
    if (typeof crudo !== "string" || crudo.length > MAX_BYTES_ESTADO) return null;
    return validarEstado(JSON.parse(crudo));
  } catch {
    return null;
  }
}

/** Guarda el estado. Devuelve false (sin lanzar) si no hay storage, está lleno o está bloqueado. */
export function guardarEstado(estado: EstadoDemo, storage?: Almacen | null): boolean {
  try {
    const almacen = storage === undefined ? almacenPorDefecto() : storage;
    if (!almacen) return false;
    const json = JSON.stringify(estado);
    if (json.length > MAX_BYTES_ESTADO) return false;
    almacen.setItem(CLAVE_ESTADO, json);
    return true;
  } catch {
    return false;
  }
}

/** Borra lo guardado (botón «Reiniciar demo»). */
export function borrarEstado(storage?: Almacen | null): void {
  try {
    (storage === undefined ? almacenPorDefecto() : storage)?.removeItem(CLAVE_ESTADO);
  } catch {
    /* sin storage: nada que borrar */
  }
}
