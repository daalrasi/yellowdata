"use client";

import { useEffect, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AgroProvider, useAgro } from "@/lib/agro/contexto";
import { marcaPorId, MARCAS } from "@/lib/agro/marcas";
import { ICONOS_MARCA, RUTA_DEMO_AGRO } from "@/lib/agro/presentacion";
import { BannerDemo } from "./banner-demo";
import { SelectorMarca } from "./selector-marca";
import { SelectorRol, rolDesdeRuta } from "./selector-rol";

function Interior({ children }: { children: ReactNode }) {
  const { estado, setRol } = useAgro();
  const pathname = usePathname();
  const rol = rolDesdeRuta(pathname);
  const marca = marcaPorId(estado.marcaId) ?? MARCAS[0];
  const Icono = ICONOS_MARCA[marca.icono];

  // Mantiene el rol guardado alineado con la URL (p. ej. al entrar directo a /operador).
  useEffect(() => {
    if (estado.rol !== rol) setRol(rol);
  }, [estado.rol, rol, setRol]);

  const estilo = { "--marca": marca.color, "--marca-suave": marca.colorSuave } as CSSProperties;

  return (
    <div style={estilo} className="min-h-[60dvh] bg-background text-foreground">
      <BannerDemo />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href={RUTA_DEMO_AGRO} className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--marca)]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--marca)] text-white">
              {Icono && <Icono className="h-5 w-5" aria-hidden="true" />}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-base font-semibold leading-tight">{marca.nombre}</span>
              <span className="block truncate text-xs text-muted-foreground">Plataforma Agro · Demo</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <SelectorRol activo={rol} variante="segmentado" />
            <SelectorMarca />
          </div>
        </div>
      </header>
      <main className="mx-auto min-w-0 max-w-6xl px-4 pb-28 pt-5 md:pb-12">{children}</main>
      <SelectorRol activo={rol} variante="barra" />
    </div>
  );
}

/** Frontera cliente de la demo agro: estado de la demo, marca (variables CSS), banner, encabezado y roles. */
export function Marco({ children }: { children: ReactNode }) {
  return (
    <AgroProvider>
      <Interior>{children}</Interior>
    </AgroProvider>
  );
}
