"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { BTN_BORDE } from "./estilos";

const FOCALIZABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  children: ReactNode;
  className?: string;
}

/** Hoja inferior accesible: role=dialog, aria-modal, foco atrapado, Escape cierra y el foco regresa al origen. */
export function Dialogo({ abierto, onCerrar, titulo, children, className }: Props) {
  const raiz = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  const idTitulo = useId();

  useEffect(() => {
    cerrar.current = onCerrar;
  });

  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const contenedor = raiz.current;
    const lista = () => Array.from(contenedor?.querySelectorAll<HTMLElement>(FOCALIZABLES) ?? []);
    lista()[0]?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cerrar.current();
        return;
      }
      if (e.key !== "Tab") return;
      const f = lista();
      if (f.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = f[0];
      const ultimo = f[f.length - 1];
      const activo = document.activeElement;
      if (e.shiftKey && (activo === primero || !contenedor?.contains(activo))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (activo === ultimo || !contenedor?.contains(activo))) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      document.body.style.overflow = overflow;
      previo?.focus();
    };
  }, [abierto]);

  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-foreground/40" onClick={onCerrar} aria-hidden="true" />
      <div
        ref={raiz}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        className={cn(
          "relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-border bg-card p-5 sm:rounded-2xl",
          className,
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={idTitulo} className="text-base font-semibold">
            {titulo}
          </h2>
          <button type="button" onClick={onCerrar} className={cn(BTN_BORDE, "w-11 px-0")} aria-label="Cerrar">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
