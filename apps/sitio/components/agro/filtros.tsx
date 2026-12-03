"use client";

import { useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { ETIQUETA_LINEA, LINEAS, type Linea } from "@/lib/agro/tipos";
import { cn } from "@/lib/utils";
import { Dialogo } from "./dialogo";
import { BTN_BORDE, BTN_MARCA, CAMPO, ETIQUETA, FOCO } from "./estilos";

export interface ValoresFiltro {
  texto: string;
  linea: Linea | "todas";
  departamento: string;
  soloDisponibles: boolean;
}

export const FILTRO_VACIO: ValoresFiltro = { texto: "", linea: "todas", departamento: "", soloDisponibles: false };

interface Props {
  valores: ValoresFiltro;
  onCambio: (v: ValoresFiltro) => void;
  departamentos: string[];
  total: number;
}

export function Filtros({ valores, onCambio, departamentos, total }: Props) {
  const [hoja, setHoja] = useState(false);
  const activos = (valores.departamento ? 1 : 0) + (valores.soloDisponibles ? 1 : 0);
  const pastilla = (activa: boolean) =>
    cn(
      "inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm",
      activa ? "border-[color:var(--marca)] bg-[var(--marca)] font-medium text-white" : "border-border bg-card text-foreground hover:bg-secondary",
      FOCO,
    );

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="busqueda" className="sr-only">
            Buscar productos
          </label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            id="busqueda"
            type="search"
            value={valores.texto}
            maxLength={80}
            placeholder="Buscar producto, productor o lugar"
            onChange={(e) => onCambio({ ...valores, texto: e.target.value })}
            className={cn(CAMPO, "pl-9")}
          />
        </div>
        <button type="button" onClick={() => setHoja(true)} className={cn(BTN_BORDE, "shrink-0")}>
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filtros{activos > 0 ? ` (${activos})` : ""}
        </button>
      </div>

      {/* Fila propia con scroll horizontal: la página nunca se desborda. */}
      <div className="min-w-0 overflow-x-auto" role="group" aria-label="Línea de producto">
        <div className="flex w-max gap-2 pb-1">
          <button type="button" aria-pressed={valores.linea === "todas"} className={pastilla(valores.linea === "todas")} onClick={() => onCambio({ ...valores, linea: "todas" })}>
            Todas
          </button>
          {LINEAS.map((l) => (
            <button key={l} type="button" aria-pressed={valores.linea === l} className={pastilla(valores.linea === l)} onClick={() => onCambio({ ...valores, linea: l })}>
              {ETIQUETA_LINEA[l]}
            </button>
          ))}
        </div>
      </div>

      <Dialogo abierto={hoja} onCerrar={() => setHoja(false)} titulo="Filtros">
        <div className="space-y-4">
          <div>
            <label htmlFor="filtro-departamento" className={ETIQUETA}>
              Departamento
            </label>
            <select
              id="filtro-departamento"
              value={valores.departamento}
              onChange={(e) => onCambio({ ...valores, departamento: e.target.value })}
              className={CAMPO}
            >
              <option value="">Todos</option>
              {departamentos.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={valores.soloDisponibles}
              onChange={(e) => onCambio({ ...valores, soloDisponibles: e.target.checked })}
              className="h-5 w-5 accent-[var(--marca)]"
            />
            Solo productos disponibles
          </label>
          <div className="flex gap-2">
            <button type="button" className={cn(BTN_BORDE, "flex-1")} onClick={() => onCambio({ ...valores, departamento: "", soloDisponibles: false })}>
              Limpiar
            </button>
            <button type="button" className={cn(BTN_MARCA, "flex-1")} onClick={() => setHoja(false)}>
              Ver {total} {total === 1 ? "resultado" : "resultados"}
            </button>
          </div>
        </div>
      </Dialogo>
    </div>
  );
}
