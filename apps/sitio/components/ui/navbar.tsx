"use client";

import Link from "next/link";
import React from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import Logo from "@/components/ui/logo";

// Rutas absolutas ("/#…") para que el menú funcione también desde las páginas de casos.
const NAV_LINKS = [
  { label: "Demos", href: "/#demos" },
  { label: "Servicios", href: "/#servicios" },
  { label: "Sectores", href: "/sectores/agro" },
  { label: "Casos", href: "/casos/asistente-seguros" },
  { label: "Proceso", href: "/#proceso" },
  { label: "Contacto", href: "/#contacto" },
];

const Navbar = () => {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  // Estado activo: solo las rutas de página (las anclas "/#…" no marcan activo).
  const activo = (href: string) => !href.includes("#") && (pathname === href || pathname?.startsWith(`${href}/`));

  return (
    <motion.header
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="fixed top-0 z-50 w-full border-b border-border/60 bg-background/85 backdrop-blur-md"
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link href="/" aria-label="Yellow Data - inicio">
          <Logo />
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              aria-current={activo(link.href) ? "page" : undefined}
              className={`text-sm transition-colors hover:text-foreground ${activo(link.href) ? "font-medium text-foreground" : "text-muted-foreground"}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:block">
          <Link
            href="/#contacto"
            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity"
          >
            Contáctanos
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="md:hidden text-foreground"
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={open}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-border/60 bg-background px-6 py-4">
          <div className="flex flex-col gap-4">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={activo(link.href) ? "page" : undefined}
                className={`text-sm transition-colors hover:text-foreground ${activo(link.href) ? "font-medium text-foreground" : "text-muted-foreground"}`}
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/#contacto"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground"
            >
              Contáctanos
            </Link>
          </div>
        </div>
      )}
    </motion.header>
  );
};

export default Navbar;
