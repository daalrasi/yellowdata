"use client";

import { useMemo, useState } from "react";
import { SearchX } from "lucide-react";
import { useAgro } from "@/lib/agro/contexto";
import { normalizar, productorPorId } from "@/lib/agro/presentacion";
import { cn } from "@/lib/utils";
import { BTN_BORDE } from "./estilos";
import { Filtros, FILTRO_VACIO, type ValoresFiltro } from "./filtros";
import { LlamadoDemo } from "./llamado-demo";
import { TarjetaProducto } from "./tarjeta-producto";

/** Vista del comprador (R3): búsqueda, filtros y tarjetas de producto. */
export function Marketplace() {
  const { estado } = useAgro();
  const [filtro, setFiltro] = useState<ValoresFiltro>(FILTRO_VACIO);

  const departamentos = useMemo(() => Array.from(new Set(estado.productos.map((p) => p.departamento))).sort((a, b) => a.localeCompare(b, "es")), [estado.productos]);

  const resultados = useMemo(() => {
    const q = normalizar(filtro.texto);
    return estado.productos.filter((p) => {
      if (filtro.linea !== "todas" && p.linea !== filtro.linea) return false;
      if (filtro.departamento && p.departamento !== filtro.departamento) return false;
      if (filtro.soloDisponibles && p.disponibleKg <= 0) return false;
      if (!q) return true;
      const pajar = normalizar(`${p.nombre} ${p.descripcion} ${p.departamento} ${productorPorId(p.productorId)?.nombre ?? ""}`);
      return pajar.includes(q);
    });
  }, [estado.productos, filtro]);

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Marketplace</h1>
        <p className="text-sm text-muted-foreground">Productos del campo colombiano de productores ficticios. Elige uno para simular una compra.</p>
      </div>
      <Filtros valores={filtro} onCambio={setFiltro} departamentos={departamentos} total={resultados.length} />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {resultados.length} {resultados.length === 1 ? "producto" : "productos"}
      </p>
      {resultados.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {resultados.map((p) => (
            <li key={p.id} className="min-w-0">
              <TarjetaProducto producto={p} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-10 text-center">
          <SearchX className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">No encontramos productos con esos filtros</p>
          <p className="text-sm text-muted-foreground">Prueba con otra palabra o quita algún filtro.</p>
          <button type="button" className={cn(BTN_BORDE)} onClick={() => setFiltro(FILTRO_VACIO)}>
            Limpiar filtros
          </button>
        </div>
      )}
      <LlamadoDemo />
    </div>
  );
}
