"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { useAgro } from "@/lib/agro/contexto";
import { MARCAS } from "@/lib/agro/marcas";
import { ICONOS_MARCA } from "@/lib/agro/presentacion";
import { cn } from "@/lib/utils";
import { BTN_BORDE, FOCO } from "./estilos";

/** Botón con ícono Palette que abre la lista de marcas de muestra (R7). Escape cierra. */
export function SelectorMarca() {
  const { estado, setMarca } = useAgro();
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    const alClicFuera = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("keydown", alTeclear);
    document.addEventListener("mousedown", alClicFuera);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      document.removeEventListener("mousedown", alClicFuera);
    };
  }, [abierto]);

  return (
    <div ref={raiz} className="relative">
      <button
        ref={boton}
        type="button"
        className={cn(BTN_BORDE, "px-3")}
        aria-expanded={abierto}
        aria-controls="lista-marcas"
        onClick={() => setAbierto((a) => !a)}
      >
        <Palette className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Marca</span>
        <span className="sr-only sm:hidden">Cambiar marca</span>
      </button>
      {abierto && (
        <div
          id="lista-marcas"
          role="group"
          aria-label="Marcas de muestra"
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-border bg-card p-2"
        >
          <p className="px-2 pb-1 pt-1 text-xs text-muted-foreground">Marca blanca de muestra</p>
          {MARCAS.map((m) => {
            const Icono = ICONOS_MARCA[m.icono];
            const activa = m.id === estado.marcaId;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={activa}
                onClick={() => {
                  setMarca(m.id);
                  setAbierto(false);
                  boton.current?.focus();
                }}
                className={cn("flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm hover:bg-secondary", FOCO)}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: m.color }}
                >
                  {Icono && <Icono className="h-4 w-4" aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.nombre}</span>
                  <span className="block text-xs text-muted-foreground">{m.descripcion}</span>
                </span>
                {activa && <Check className="h-4 w-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
