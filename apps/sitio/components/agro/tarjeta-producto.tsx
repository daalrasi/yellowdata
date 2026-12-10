import Link from "next/link";
import { MapPin } from "lucide-react";
import { formatoCOP } from "@/lib/agro/calculos";
import { ESTILO_LINEA, formatoKg, precioPorKg, productorPorId, RUTA_DEMO_AGRO } from "@/lib/agro/presentacion";
import type { Producto } from "@/lib/agro/tipos";
import { cn } from "@/lib/utils";
import { FOCO, PRECIO, TARJETA } from "./estilos";

/** Tarjeta de producto del marketplace: toda la tarjeta es un enlace al detalle. */
export function TarjetaProducto({ producto }: { producto: Producto }) {
  const estilo = ESTILO_LINEA[producto.linea];
  const Icono = estilo.icono;
  const productor = productorPorId(producto.productorId);
  const agotado = producto.disponibleKg <= 0;
  return (
    <Link
      href={`${RUTA_DEMO_AGRO}/producto/${producto.id}`}
      className={cn(TARJETA, "flex min-w-0 flex-col gap-3 p-4 transition-colors hover:border-[color:var(--marca)]", FOCO)}
    >
      <div className="flex items-start gap-3">
        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", estilo.fondo)}>
          <Icono className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold leading-tight">{producto.nombre}</h3>
          <p className="truncate text-sm text-muted-foreground">{productor?.nombre ?? "Productor"}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{producto.departamento}</span>
          </p>
        </div>
      </div>
      <div className="flex items-end justify-between gap-2">
        <p data-cifra className={cn(PRECIO, "text-lg font-medium")}>{precioPorKg(formatoCOP(producto.precioKg))}</p>
        <p className={cn("text-sm", agotado ? "font-medium text-red-800" : "text-muted-foreground")}>
          {agotado ? "Agotado" : `${formatoKg(producto.disponibleKg)} disponibles`}
        </p>
      </div>
      {producto.certificados.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Certificados (ficticios)">
          {producto.certificados.map((c) => (
            <li key={c} className="rounded-full bg-[var(--marca-suave)] px-2.5 py-0.5 text-xs font-medium">
              {c}
            </li>
          ))}
        </ul>
      )}
    </Link>
  );
}
