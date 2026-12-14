import { Apple, Carrot, Milk, Package, Sprout, Waves, Wheat, type LucideIcon } from "lucide-react";
import { PRODUCTORES } from "./datos";
import type { Linea, Productor } from "./tipos";

/** Ruta base de la demo agro dentro de la sección del sector (AGR-003). Única fuente para todos los enlaces. */
export const RUTA_DEMO_AGRO = "/sectores/agro/plataforma";

/** Ícono y color tenue por línea de producto (sin fotos: la demo usa íconos propios). */
export const ESTILO_LINEA: Record<Linea, { icono: LucideIcon; fondo: string }> = {
  hortalizas: { icono: Carrot, fondo: "bg-emerald-100 text-emerald-800" },
  frutales: { icono: Apple, fondo: "bg-rose-100 text-rose-800" },
  procesados: { icono: Package, fondo: "bg-amber-100 text-amber-900" },
  lacteos: { icono: Milk, fondo: "bg-sky-100 text-sky-900" },
  granos: { icono: Wheat, fondo: "bg-stone-200 text-stone-800" },
};

/** Íconos permitidos para el logo de ejemplo de cada marca (nombre → componente). */
export const ICONOS_MARCA: Record<string, LucideIcon> = { Sprout, Wheat, Waves };

export function productorPorId(id: string): Productor | undefined {
  return PRODUCTORES.find((p) => p.id === id);
}

/** Texto en minúsculas y sin tildes, para búsquedas. */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** «$6.800/kg» */
export function precioPorKg(formato: string): string {
  return `${formato}/kg`;
}

export function formatoKg(n: number): string {
  return `${new Intl.NumberFormat("es-CO").format(n)} kg`;
}

export function formatoFecha(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" }).format(d);
}
