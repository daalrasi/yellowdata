"use client";

import { useId, useState } from "react";
import { Check, X } from "lucide-react";
import { COMISION_MAX_PCT, formatoCOP } from "@/lib/agro/calculos";
import { useAgro } from "@/lib/agro/contexto";
import { RUTAS } from "@/lib/agro/datos";
import { comisiones, fichasPendientes, rutasActivas, ventasMes } from "@/lib/agro/indicadores";
import { formatoKg, precioPorKg } from "@/lib/agro/presentacion";
import { ETIQUETA_LINEA } from "@/lib/agro/tipos";
import { cn } from "@/lib/utils";
import { AYUDA, BTN_MARCA, BTN_PELIGRO, CAMPO, ERROR, ESTILO_ESTADO, ETIQUETA, PRECIO, TARJETA } from "./estilos";
import { Indicadores } from "./indicadores";
import { LlamadoDemo } from "./llamado-demo";

function ControlComision() {
  const { estado, setComision } = useAgro();
  const id = useId();
  const [texto, setTexto] = useState(String(estado.comisionPct));
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const aplicar = () => {
    const t = texto.trim().replace(",", ".");
    const n = /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
    const r = setComision(n);
    setOk(r.ok);
    setError(r.ok ? null : r.error);
  };

  return (
    <form
      className={cn(TARJETA, "space-y-2 p-4")}
      onSubmit={(e) => {
        e.preventDefault();
        aplicar();
      }}
      noValidate
    >
      <label htmlFor={`${id}-pct`} className={ETIQUETA}>Comisión del operador (%)</label>
      <div className="flex gap-2">
        <input
          id={`${id}-pct`}
          type="number"
          inputMode="decimal"
          min={0}
          max={COMISION_MAX_PCT}
          step={0.5}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setOk(false);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-ayuda`}
          className={cn(CAMPO, PRECIO, "max-w-32")}
        />
        <button type="submit" className={BTN_MARCA}>Aplicar</button>
      </div>
      <p id={`${id}-ayuda`} className={AYUDA}>Entre 0 y {COMISION_MAX_PCT}. Se cobra sobre cada venta aceptada.</p>
      <div aria-live="polite">
        {error && <p className={ERROR}>{error}</p>}
        {ok && <p className="mt-1.5 text-sm text-emerald-800">Comisión actualizada.</p>}
      </div>
    </form>
  );
}

/** Panel del operador (R6): indicadores, comisión, moderación de fichas y rutas. */
export function PanelOperador() {
  const { estado, moderarFicha } = useAgro();
  const pendientes = estado.fichas.filter((f) => f.estado === "pendiente");
  const moderadas = estado.fichas.filter((f) => f.estado !== "pendiente");

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Panel del operador</h1>
        <p className="text-sm text-muted-foreground">Ventas, comisiones y moderación, con datos ficticios.</p>
      </div>

      <Indicadores
        ventas={ventasMes(estado)}
        comisiones={comisiones(estado)}
        comisionPct={estado.comisionPct}
        fichasPendientes={fichasPendientes(estado)}
        rutasActivas={rutasActivas()}
      />

      <ControlComision key={estado.comisionPct} />

      <section aria-labelledby="moderacion" className="space-y-3">
        <h2 id="moderacion" className="text-base font-semibold">Moderación de fichas</h2>
        {pendientes.length === 0 && <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">No hay fichas pendientes. Crea una desde el panel del productor.</p>}
        <ul className="grid gap-3 lg:grid-cols-2">
          {pendientes.map((f) => (
            <li key={f.id} className={cn(TARJETA, "min-w-0 space-y-2 p-4")}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-base font-semibold">{f.nombre}</h3>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", ESTILO_ESTADO.pendiente)}>Pendiente</span>
              </div>
              <p className="break-words text-sm">{f.descripcion}</p>
              <p data-cifra className={cn(PRECIO, "text-xs text-muted-foreground")}>
                {ETIQUETA_LINEA[f.linea]} · {f.departamento} · {formatoKg(f.disponibleKg)} · {precioPorKg(formatoCOP(f.precioKg))}
              </p>
              <div className="flex gap-2 pt-1">
                <button type="button" className={cn(BTN_MARCA, "flex-1")} onClick={() => moderarFicha(f.id, "aprobar")} aria-label={`Aprobar ficha ${f.nombre}`}>
                  <Check className="h-4 w-4" aria-hidden="true" />Aprobar
                </button>
                <button type="button" className={cn(BTN_PELIGRO, "flex-1")} onClick={() => moderarFicha(f.id, "rechazar")} aria-label={`Rechazar ficha ${f.nombre}`}>
                  <X className="h-4 w-4" aria-hidden="true" />Rechazar
                </button>
              </div>
            </li>
          ))}
        </ul>
        {moderadas.length > 0 && (
          <ul className="space-y-2" aria-label="Fichas ya moderadas">
            {moderadas.map((f) => (
              <li key={f.id} className={cn(TARJETA, "flex items-center justify-between gap-2 p-3 text-sm")}>
                <span className="min-w-0 truncate">{f.nombre}</span>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize", ESTILO_ESTADO[f.estado])}>{f.estado}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="rutas" className="space-y-3">
        <h2 id="rutas" className="text-base font-semibold">Rutas</h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {RUTAS.map((r) => (
            <li key={r.id} className={cn(TARJETA, "min-w-0 space-y-1 p-4")}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 text-sm font-semibold">{r.origen.municipio} → {r.destino}</h3>
                <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", r.activa ? ESTILO_ESTADO.aceptada : "bg-secondary text-muted-foreground")}>
                  {r.activa ? "Activa" : "Inactiva"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{r.origen.departamento}</p>
              <p data-cifra className={cn(PRECIO, "text-sm")}>
                {precioPorKg(formatoCOP(r.costoKg))} · {formatoKg(r.capacidadKg)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <LlamadoDemo />
    </div>
  );
}
