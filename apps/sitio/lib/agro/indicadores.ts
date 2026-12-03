import { comision, subtotal } from "./calculos";
import { RUTAS } from "./datos";
import type { EstadoDemo } from "./tipos";

/** Mes de la semilla y de las ofertas nuevas (AAAA-MM). */
export const MES_DEMO = "2026-11";

function sumaAceptadas(estado: EstadoDemo, mes: string, f: (subtotalOferta: number) => number): number {
  let total = 0;
  for (const o of estado.ofertas) {
    if (o.estado !== "aceptada" || !o.fecha.startsWith(mes)) continue;
    const s = subtotal(o.cantidadKg, o.precioKg);
    if (s.ok) total += f(s.valor);
  }
  return total;
}

/** Ventas del mes: suma de cantidad × precio de las ofertas aceptadas, en pesos. */
export function ventasMes(estado: EstadoDemo, mes: string = MES_DEMO): number {
  return sumaAceptadas(estado, mes, (s) => s);
}

/** Comisiones del mes: la comisión (redondeada por oferta) sobre cada venta aceptada. */
export function comisiones(estado: EstadoDemo, mes: string = MES_DEMO): number {
  return sumaAceptadas(estado, mes, (s) => {
    const c = comision(s, estado.comisionPct);
    return c.ok ? c.valor : 0;
  });
}

export function fichasPendientes(estado: EstadoDemo): number {
  return estado.fichas.filter((f) => f.estado === "pendiente").length;
}

export function rutasActivas(): number {
  return RUTAS.filter((r) => r.activa).length;
}
