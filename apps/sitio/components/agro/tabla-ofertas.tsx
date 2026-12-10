"use client";

import { Check, X } from "lucide-react";
import { formatoCOP, subtotal } from "@/lib/agro/calculos";
import { useAgro } from "@/lib/agro/contexto";
import { formatoFecha, formatoKg, precioPorKg } from "@/lib/agro/presentacion";
import type { Oferta } from "@/lib/agro/tipos";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { BTN_MARCA, BTN_PELIGRO, ERROR, ESTILO_ESTADO, PRECIO, TARJETA } from "./estilos";

/** Ofertas como tarjetas (en celular no hay tabla ancha). El productor acepta o rechaza las pendientes. */
export function ListaOfertas({ ofertas }: { ofertas: Oferta[] }) {
  const { estado, responderOferta } = useAgro();
  const [error, setError] = useState<{ id: string; texto: string } | null>(null);

  if (ofertas.length === 0) {
    return <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">No hay ofertas para mostrar.</p>;
  }

  const responder = (id: string, decision: "aceptar" | "rechazar") => {
    const r = responderOferta(id, decision);
    setError(r.ok ? null : { id, texto: r.error });
  };

  return (
    <ul className="grid gap-3 lg:grid-cols-2">
      {ofertas.map((o) => {
        const producto = estado.productos.find((p) => p.id === o.productoId);
        const total = subtotal(o.cantidadKg, o.precioKg);
        return (
          <li key={o.id} className={cn(TARJETA, "min-w-0 space-y-2 p-4")}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-semibold">{producto?.nombre ?? "Producto"}</h3>
                <p className="truncate text-sm text-muted-foreground">
                  {o.comprador} · {formatoFecha(o.fecha)}
                </p>
              </div>
              <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize", ESTILO_ESTADO[o.estado])}>{o.estado}</span>
            </div>
            <p data-cifra className={cn(PRECIO, "text-sm")}>
              {formatoKg(o.cantidadKg)} × {precioPorKg(formatoCOP(o.precioKg))} = <span className="font-medium">{total.ok ? formatoCOP(total.valor) : "—"}</span>
            </p>
            {o.mensaje && <p className="break-words rounded-lg bg-secondary px-3 py-2 text-sm">{o.mensaje}</p>}
            {o.estado === "pendiente" && (
              <div className="flex gap-2 pt-1">
                <button type="button" className={cn(BTN_MARCA, "flex-1")} onClick={() => responder(o.id, "aceptar")} aria-label={`Aceptar oferta de ${producto?.nombre ?? "producto"}`}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Aceptar
                </button>
                <button type="button" className={cn(BTN_PELIGRO, "flex-1")} onClick={() => responder(o.id, "rechazar")} aria-label={`Rechazar oferta de ${producto?.nombre ?? "producto"}`}>
                  <X className="h-4 w-4" aria-hidden="true" />
                  Rechazar
                </button>
              </div>
            )}
            <div aria-live="polite">{error?.id === o.id && <p className={ERROR}>{error.texto}</p>}</div>
          </li>
        );
      })}
    </ul>
  );
}
