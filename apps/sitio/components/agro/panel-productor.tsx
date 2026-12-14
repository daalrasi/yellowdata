"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { formatoCOP } from "@/lib/agro/calculos";
import { useAgro } from "@/lib/agro/contexto";
import { PRODUCTORES } from "@/lib/agro/datos";
import { ESTILO_LINEA, formatoKg, precioPorKg } from "@/lib/agro/presentacion";
import { PRODUCTOR_DEMO_ID } from "@/lib/agro/reductor";
import { cn } from "@/lib/utils";
import { CAMPO, ESTILO_ESTADO, ETIQUETA, FOCO, PRECIO, TARJETA } from "./estilos";
import { FichaPasos } from "./ficha-pasos";
import { ListaOfertas } from "./tabla-ofertas";

type Pestana = "inventario" | "ofertas" | "ficha";
const PESTANAS: { id: Pestana; etiqueta: string }[] = [
  { id: "inventario", etiqueta: "Inventario" },
  { id: "ofertas", etiqueta: "Ofertas recibidas" },
  { id: "ficha", etiqueta: "Nueva ficha" },
];

/** Panel del productor (R5): inventario, ofertas recibidas y formulario de nueva ficha. */
export function PanelProductor() {
  const { estado } = useAgro();
  const [pestana, setPestana] = useState<Pestana>("ofertas");
  // La demo no tiene sesión: se puede mirar un productor o todos. Por defecto, todos.
  const [productorId, setProductorId] = useState("");

  const productos = useMemo(() => estado.productos.filter((p) => !productorId || p.productorId === productorId), [estado.productos, productorId]);
  const ofertas = useMemo(() => {
    const ids = new Set(productos.map((p) => p.id));
    const orden = { pendiente: 0, aceptada: 1, rechazada: 2 } as const;
    return estado.ofertas.filter((o) => ids.has(o.productoId)).sort((a, b) => orden[a.estado] - orden[b.estado] || b.id.localeCompare(a.id));
  }, [estado.ofertas, productos]);
  const pendientes = ofertas.filter((o) => o.estado === "pendiente").length;

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = PESTANAS.findIndex((p) => p.id === pestana);
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const sig = PESTANAS[(i + d + PESTANAS.length) % PESTANAS.length];
    setPestana(sig.id);
    document.getElementById(`tab-${sig.id}`)?.focus();
  };

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Panel del productor</h1>
        <p className="text-sm text-muted-foreground">Sin inicio de sesión: elige qué productor ficticio quieres mirar.</p>
      </div>

      <div className="max-w-sm">
        <label htmlFor="productor-vista" className={ETIQUETA}>Ver como</label>
        <select id="productor-vista" className={CAMPO} value={productorId} onChange={(e) => setProductorId(e.target.value)}>
          <option value="">Todos los productores</option>
          {PRODUCTORES.map((p) => (
            <option key={p.id} value={p.id}>{p.nombre}</option>
          ))}
        </select>
      </div>

      <div role="tablist" aria-label="Secciones del productor" onKeyDown={alTeclear} className="flex gap-1 overflow-x-auto border-b border-border">
        {PESTANAS.map((p) => {
          const activa = p.id === pestana;
          return (
            <button
              key={p.id}
              id={`tab-${p.id}`}
              role="tab"
              type="button"
              aria-selected={activa}
              aria-controls={`panel-${p.id}`}
              tabIndex={activa ? 0 : -1}
              onClick={() => setPestana(p.id)}
              className={cn("min-h-11 shrink-0 border-b-2 px-4 text-sm", activa ? "border-[color:var(--marca)] font-medium" : "border-transparent text-muted-foreground hover:text-foreground", FOCO)}
            >
              {p.etiqueta}
              {p.id === "ofertas" && pendientes > 0 ? ` (${pendientes})` : ""}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`panel-${pestana}`} aria-labelledby={`tab-${pestana}`}>
        {pestana === "inventario" && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {productos.map((p) => {
              const Icono = ESTILO_LINEA[p.linea].icono;
              return (
                <li key={p.id} className={cn(TARJETA, "flex min-w-0 items-center gap-3 p-3")}>
                  <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", ESTILO_LINEA[p.linea].fondo)}>
                    <Icono className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.nombre}</p>
                    <p data-cifra className={cn(PRECIO, "text-xs text-muted-foreground")}>
                      {formatoKg(p.disponibleKg)} · {precioPorKg(formatoCOP(p.precioKg))}
                    </p>
                  </div>
                </li>
              );
            })}
            {productos.length === 0 && <li className="text-sm text-muted-foreground">Este productor no tiene productos publicados.</li>}
          </ul>
        )}
        {pestana === "ofertas" && <ListaOfertas ofertas={ofertas} />}
        {pestana === "ficha" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <FichaPasos />
            <section aria-labelledby="mis-fichas" className="min-w-0 space-y-2">
              <h2 id="mis-fichas" className="text-base font-semibold">Fichas enviadas</h2>
              {estado.fichas.filter((f) => f.productorId === PRODUCTOR_DEMO_ID).length === 0 && (
                <p className="text-sm text-muted-foreground">Aún no has enviado fichas. Las fichas nuevas se asignan al productor demo.</p>
              )}
              <ul className="space-y-2">
                {estado.fichas.map((f) => (
                  <li key={f.id} className={cn(TARJETA, "flex items-center justify-between gap-2 p-3")}>
                    <span className="min-w-0 truncate text-sm font-medium">{f.nombre}</span>
                    <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", ESTILO_ESTADO[f.estado])}>
                      {f.estado === "pendiente" ? "Pendiente de moderación" : f.estado === "aprobada" ? "Aprobada" : "Rechazada"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
