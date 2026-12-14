"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, Sprout } from "lucide-react";

/** Pestañas de la sección del sector Agro: qué es y la demo navegable (mismo patrón que case-tabs). */
const TABS = [
  { id: "sector", label: "El sector", href: "/sectores/agro", icon: Sprout },
  { id: "plataforma", label: "Plataforma Agro (demo)", href: "/sectores/agro/plataforma", icon: FlaskConical },
] as const;

export type PestanaSector = (typeof TABS)[number]["id"];

/** La pestaña activa sale de la URL, porque el mismo layout sirve a las dos páginas. */
export default function SectorTabs() {
  const pathname = usePathname();
  const active: PestanaSector = pathname?.startsWith("/sectores/agro/plataforma") ? "plataforma" : "sector";
  return (
    <nav aria-label="Secciones del sector" className="theme-navy border-b border-border bg-background">
      <div className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
        {TABS.map((t) => {
          const on = t.id === active;
          return (
            <Link
              key={t.id}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <t.icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
