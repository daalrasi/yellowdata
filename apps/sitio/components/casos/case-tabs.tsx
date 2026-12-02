import Link from "next/link";
import { Activity, BookOpen, Bot, FileText } from "lucide-react";

/** Pestañas del caso: la historia, el robot guía, las guías y el panel de agentes. */
const TABS = [
  { id: "caso", label: "El caso", href: "/casos/asistente-seguros", icon: FileText },
  { id: "chat", label: "Robot Yelo guía", href: "/casos/asistente-seguros/chat", icon: Bot },
  { id: "guias", label: "Guías de seguros", href: "/casos/asistente-seguros/guias", icon: BookOpen },
  { id: "agentes", label: "Agentes en vivo", href: "/casos/asistente-seguros#agentes", icon: Activity },
] as const;

export default function CaseTabs({ active }: { active: (typeof TABS)[number]["id"] }) {
  return (
    <nav aria-label="Secciones del caso" className="theme-navy border-b border-border bg-background">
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
              <t.icon className="h-4 w-4" />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
