import Link from "next/link";
import { cn } from "@/lib/utils";
import { BTN_MARCA, TARJETA } from "./estilos";

/** R11: lleva al formulario de contacto del sitio. */
export function LlamadoDemo() {
  return (
    <section aria-labelledby="titulo-cta" className={cn(TARJETA, "mt-8 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between")}>
      <div>
        <h2 id="titulo-cta" className="text-base font-semibold">
          ¿Quieres esta plataforma con tu marca?
        </h2>
        <p className="text-sm text-muted-foreground">Cada operador publica su marketplace con su comisión, sus rutas y su identidad.</p>
      </div>
      <Link href="/#contacto" className={cn(BTN_MARCA, "shrink-0")}>
        Agenda una demo con tu operador
      </Link>
    </section>
  );
}
