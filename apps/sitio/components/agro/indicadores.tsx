import { Percent, ClipboardList, Route, Wallet } from "lucide-react";
import { formatoCOP } from "@/lib/agro/calculos";
import { cn } from "@/lib/utils";
import { PRECIO, TARJETA } from "./estilos";

interface Props {
  ventas: number;
  comisiones: number;
  comisionPct: number;
  fichasPendientes: number;
  rutasActivas: number;
}

/** Indicadores del operador en tarjetas 2×2 (R6). Los valores llegan ya calculados por lib/agro/indicadores. */
export function Indicadores({ ventas, comisiones, comisionPct, fichasPendientes, rutasActivas }: Props) {
  const items = [
    { etiqueta: "Ventas del mes", valor: formatoCOP(ventas), icono: Wallet, mono: true, ancho: true },
    { etiqueta: `Comisiones (${comisionPct} %)`, valor: formatoCOP(comisiones), icono: Percent, mono: true, ancho: true },
    { etiqueta: "Fichas pendientes", valor: String(fichasPendientes), icono: ClipboardList, mono: true, ancho: false },
    { etiqueta: "Rutas activas", valor: String(rutasActivas), icono: Route, mono: true, ancho: false },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3">
      {items.map(({ etiqueta, valor, icono: Icono, mono, ancho }) => (
        // Las cifras de dinero ocupan todo el ancho en celular para que se vean completas.
        <div key={etiqueta} className={cn(TARJETA, "min-w-0 p-4", ancho && "col-span-2 sm:col-span-1")}>
          <dt className="flex items-center gap-2 text-xs text-muted-foreground">
            <Icono className="h-4 w-4 shrink-0 text-[color:var(--marca)]" aria-hidden="true" />
            <span className="min-w-0">{etiqueta}</span>
          </dt>
          <dd data-indicador className={cn("mt-2 text-xl font-medium", mono && PRECIO)}>{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
