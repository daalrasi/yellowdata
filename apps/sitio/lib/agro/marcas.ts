import type { MarcaId } from "./tipos";

export interface Marca {
  id: MarcaId;
  nombre: string;
  /** Color principal (fondos de botones y encabezados con texto blanco encima). */
  color: string;
  /** Fondo tenue derivado del color principal. */
  colorSuave: string;
  /** Nombre de un ícono de lucide-react (logo de ejemplo). */
  icono: string;
  /** Texto de ejemplo para el selector. */
  descripcion: string;
}

/**
 * Tres marcas de muestra, ficticias (R7). El texto blanco sobre `color` debe cumplir AA (≥ 4,5:1);
 * se verifica en `marcas.test.ts`. La terracota quedó en L 0,56 (no 0,58) para tener margen sobre 4,5:1.
 */
export const MARCAS: readonly Marca[] = [
  {
    id: "cosecha-andina",
    nombre: "Cosecha Andina",
    color: "oklch(0.52 0.12 150)",
    colorSuave: "oklch(0.96 0.03 150)",
    icono: "Sprout",
    descripcion: "Verde de montaña",
  },
  {
    id: "red-llanera",
    nombre: "Red Llanera",
    color: "oklch(0.56 0.14 45)",
    colorSuave: "oklch(0.96 0.03 45)",
    icono: "Wheat",
    descripcion: "Terracota de sabana",
  },
  {
    id: "mercado-pacifico",
    nombre: "Mercado del Pacífico",
    color: "oklch(0.5 0.09 220)",
    colorSuave: "oklch(0.96 0.025 220)",
    icono: "Waves",
    descripcion: "Azul petróleo",
  },
];

export function marcaPorId(id: string): Marca | undefined {
  return MARCAS.find((m) => m.id === id);
}

export function esMarcaId(valor: unknown): valor is MarcaId {
  return typeof valor === "string" && MARCAS.some((m) => m.id === valor);
}
