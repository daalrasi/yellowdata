/** Tipos del dominio de la demo agro (AGR-002). Todo es ficticio y vive solo en el navegador. */

export const LINEAS = ["hortalizas", "frutales", "procesados", "lacteos", "granos"] as const;
export type Linea = (typeof LINEAS)[number];

/** Etiquetas para mostrar (los ids de línea van sin tildes). */
export const ETIQUETA_LINEA: Record<Linea, string> = {
  hortalizas: "Hortalizas",
  frutales: "Frutales",
  procesados: "Procesados",
  lacteos: "Lácteos",
  granos: "Granos",
};

export const CERTIFICADOS = ["ICA", "INVIMA", "Sanitario"] as const;
/** Solo el tipo de certificado; la demo nunca guarda números reales. */
export type Certificado = (typeof CERTIFICADOS)[number];

export type TipoProductor = "finca" | "asociacion";

export interface Productor {
  id: string;
  tipo: TipoProductor;
  nombre: string;
  departamento: string;
  municipio: string;
}

export interface Producto {
  id: string;
  productorId: string;
  nombre: string;
  linea: Linea;
  descripcion: string;
  departamento: string;
  unidad: "kg";
  /** Inventario en kilos enteros. */
  disponibleKg: number;
  /** Pesos colombianos enteros por kilo. */
  precioKg: number;
  certificados: Certificado[];
  presentacion: string;
  estado: "aprobado";
}

export interface Ruta {
  id: string;
  origen: { municipio: string; departamento: string };
  destino: string;
  /** Pesos colombianos enteros por kilo. */
  costoKg: number;
  capacidadKg: number;
  activa: boolean;
}

export const ESTADOS_OFERTA = ["pendiente", "aceptada", "rechazada"] as const;
export type EstadoOferta = (typeof ESTADOS_OFERTA)[number];

export interface Oferta {
  id: string;
  productoId: string;
  rutaId: string;
  cantidadKg: number;
  /** Tomado siempre del producto en el momento de ofertar, nunca del formulario. */
  precioKg: number;
  estado: EstadoOferta;
  /** ISO 8601. */
  fecha: string;
  /** Etiqueta genérica, p. ej. «Comprador demo 03». */
  comprador: string;
  mensaje?: string;
}

export const ESTADOS_FICHA = ["pendiente", "aprobada", "rechazada"] as const;
export type EstadoFicha = (typeof ESTADOS_FICHA)[number];

/** Ficha nueva de un productor, pendiente de moderación por el operador. */
export interface Ficha {
  id: string;
  productorId: string;
  nombre: string;
  linea: Linea;
  descripcion: string;
  departamento: string;
  disponibleKg: number;
  precioKg: number;
  certificados: Certificado[];
  presentacion: string;
  estado: EstadoFicha;
}

export const ROLES = ["comprador", "productor", "operador"] as const;
export type Rol = (typeof ROLES)[number];

export type MarcaId = "cosecha-andina" | "red-llanera" | "mercado-pacifico";

export interface EstadoDemo {
  version: 1;
  ofertas: Oferta[];
  fichas: Ficha[];
  /** Inventario modificable (semilla + fichas aprobadas, menos lo vendido). */
  productos: Producto[];
  /** Porcentaje de comisión del operador, 0 a 30. */
  comisionPct: number;
  marcaId: MarcaId;
  rol: Rol;
}
