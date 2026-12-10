"use client";

import Link from "next/link";
import { LayoutDashboard, ShoppingBasket, Tractor, type LucideIcon } from "lucide-react";
import { useAgro } from "@/lib/agro/contexto";
import type { Rol } from "@/lib/agro/tipos";
import { RUTA_DEMO_AGRO } from "@/lib/agro/presentacion";
import { cn } from "@/lib/utils";
import { FOCO } from "./estilos";

export const RUTAS_ROL: Record<Rol, string> = {
  comprador: RUTA_DEMO_AGRO,
  productor: `${RUTA_DEMO_AGRO}/productor`,
  operador: `${RUTA_DEMO_AGRO}/operador`,
};

const ROLES_UI: { rol: Rol; etiqueta: string; icono: LucideIcon }[] = [
  { rol: "comprador", etiqueta: "Comprador", icono: ShoppingBasket },
  { rol: "productor", etiqueta: "Productor", icono: Tractor },
  { rol: "operador", etiqueta: "Operador", icono: LayoutDashboard },
];

/** Rol según la URL: la URL es la fuente de verdad de la vista. */
export function rolDesdeRuta(pathname: string | null): Rol {
  if (pathname?.startsWith(RUTAS_ROL.productor)) return "productor";
  if (pathname?.startsWith(RUTAS_ROL.operador)) return "operador";
  return "comprador";
}

interface Props {
  activo: Rol;
  /** «barra»: barra fija inferior en celular. «segmentado»: control del encabezado en md+. */
  variante: "barra" | "segmentado";
}

export function SelectorRol({ activo, variante }: Props) {
  const { setRol } = useAgro();
  const barra = variante === "barra";
  return (
    <nav
      aria-label={barra ? "Cambiar de rol" : "Cambiar de rol (escritorio)"}
      className={cn(
        barra
          ? "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
          : "hidden rounded-xl border border-border bg-secondary p-1 md:block",
      )}
    >
      <ul className={cn("flex", barra ? "mx-auto max-w-lg" : "gap-1")}>
        {ROLES_UI.map(({ rol, etiqueta, icono: Icono }) => {
          const esActivo = rol === activo;
          return (
            <li key={rol} className={barra ? "flex-1" : undefined}>
              <Link
                href={RUTAS_ROL[rol]}
                aria-current={esActivo ? "page" : undefined}
                onClick={() => setRol(rol)}
                className={cn(
                  "flex min-h-11 items-center justify-center text-sm",
                  barra ? "h-16 flex-col gap-0.5 text-xs" : "gap-2 rounded-lg px-3",
                  esActivo
                    ? barra
                      ? "font-medium text-[color:var(--marca)]"
                      : "bg-[var(--marca)] font-medium text-white"
                    : "text-muted-foreground hover:text-foreground",
                  FOCO,
                )}
              >
                <Icono className={cn("h-5 w-5", barra && esActivo && "stroke-[2.25]")} aria-hidden="true" />
                {etiqueta}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
