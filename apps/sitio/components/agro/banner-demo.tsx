"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useAgro } from "@/lib/agro/contexto";
import { cn } from "@/lib/utils";

/** Banner de la demo (no es sticky: dentro del sitio el Navbar ya es fijo y chocaría con él): avisa que todo es ficticio y permite reiniciar la demo (con confirmación). */
export function BannerDemo() {
  const { reiniciar } = useAgro();
  const [confirmando, setConfirmando] = useState(false);
  const boton =
    "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

  return (
    <div className="relative bg-hero-bg text-hero-fg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 px-4 py-0.5">
        <p className="text-xs font-medium">Demo con datos ficticios</p>
        {confirmando ? (
          <div className="flex items-center gap-1" role="group" aria-label="Confirmar reinicio">
            <span className="text-xs">¿Reiniciar la demo?</span>
            <button
              type="button"
              onClick={() => {
                reiniciar();
                setConfirmando(false);
              }}
              className={cn(boton, "bg-primary text-primary-foreground")}
            >
              Sí, reiniciar
            </button>
            <button type="button" onClick={() => setConfirmando(false)} className={cn(boton, "border border-hero-fg/30")}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmando(true)} className={cn(boton, "bg-primary text-primary-foreground")}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reiniciar demo
          </button>
        )}
      </div>
    </div>
  );
}
