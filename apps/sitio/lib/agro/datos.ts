import productoresJson from "@/data/sectores/agro/productores.json";
import productosJson from "@/data/sectores/agro/productos.json";
import rutasJson from "@/data/sectores/agro/rutas.json";
import ofertasJson from "@/data/sectores/agro/ofertas.json";
import type { EstadoDemo, Oferta, Producto, Productor, Ruta } from "./tipos";

/** Semilla tipada (generada por `npm run datos:agro`). No se modifica en runtime. */
export const PRODUCTORES = productoresJson as Productor[];
export const PRODUCTOS_SEMILLA = productosJson as Producto[];
export const RUTAS = rutasJson as Ruta[];
export const OFERTAS_SEMILLA = ofertasJson as Oferta[];

/** Comisión inicial del operador (porcentaje). */
export const COMISION_INICIAL = 5;

/** Estado de partida: copia de la semilla, para que reiniciar nunca arrastre mutaciones. */
export function estadoInicial(): EstadoDemo {
  return {
    version: 1,
    ofertas: OFERTAS_SEMILLA.map((o) => ({ ...o })),
    fichas: [],
    productos: PRODUCTOS_SEMILLA.map((p) => ({ ...p, certificados: [...p.certificados] })),
    comisionPct: COMISION_INICIAL,
    marcaId: "cosecha-andina",
    rol: "comprador",
  };
}
