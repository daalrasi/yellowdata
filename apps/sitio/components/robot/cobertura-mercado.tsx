"use client";

import React from "react";
import { motion } from "framer-motion";
import { ExternalLink, Loader2, Phone, RefreshCw } from "lucide-react";
import type { ComparacionOut, OfertaMercado } from "@/lib/asistente";

/**
 * ¿Qué aseguradoras hablan de esto? Busca el caso de la persona en la información pública de cada
 * aseguradora (mercado.comparar) y muestra el pasaje más cercano con su página. Es una pista para
 * saber a quién preguntar, no una confirmación de cobertura: eso depende de la póliza.
 */

interface Props {
  /** Lo que contó la persona (se busca tal cual en el corpus de cada aseguradora). */
  consulta: string;
  decir: (texto: string) => void;
  /** Abrir «Contactar mi aseguradora» con esta aseguradora ya elegida. */
  contactar: (o: OfertaMercado) => void;
  alListo: (tarjeta: HTMLElement | null, cuantas: number) => void;
}

function dominio(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function CoberturaMercado({ consulta, decir, contactar, alListo }: Props) {
  const [datos, setDatos] = React.useState<ComparacionOut | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const lista = React.useRef<HTMLUListElement | null>(null);

  const buscar = React.useCallback(async () => {
    setError(null);
    setDatos(null);
    try {
      const res = await fetch("/api/asistente/comparar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consulta }),
      });
      const d = (await res.json().catch(() => null)) as (ComparacionOut & { error?: string }) | null;
      if (!res.ok || !d) throw new Error(d?.error ?? "No pude comparar las aseguradoras ahora.");
      setDatos(d);
      decir(
        d.ofertas.length
          ? `Encontré ${d.ofertas.length === 1 ? "una aseguradora que publica" : `${d.ofertas.length} aseguradoras que publican`} algo sobre tu caso. Revisa lo que dice cada una; si ya tienes seguro con alguna, te llevo a su canal.`
          : "Ninguna aseguradora publica algo sobre esto en las páginas que pude leer. Pregúntale directamente a la tuya.",
      );
      requestAnimationFrame(() => alListo(lista.current, d.ofertas.length));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [consulta, decir, alListo]);

  React.useEffect(() => {
    const id = requestAnimationFrame(() => void buscar());
    return () => cancelAnimationFrame(id);
    // Solo al abrir: cada apertura trae una consulta nueva (el padre usa `key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-foreground">¿Qué aseguradoras hablan de esto?</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">Busqué «{consulta.length > 90 ? `${consulta.slice(0, 89)}…` : consulta}» en sus páginas oficiales.</p>
      </div>

      {!datos && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Buscando en las páginas de las aseguradoras…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-muted-foreground">
          {error}{" "}
          <button type="button" onClick={() => void buscar()} className="inline-flex items-center gap-1 text-primary hover:underline">
            <RefreshCw className="h-3.5 w-3.5" /> Reintentar
          </button>
        </p>
      )}

      {datos && datos.ofertas.length > 0 && (
        <ul ref={lista} className="space-y-2">
          {datos.ofertas.map((o) => (
            <li key={o.aseguradora} className="rounded-xl border border-border bg-card p-3 text-card-foreground">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{o.nombre}</p>
                <a href={o.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                  {o.titulo || dominio(o.url)} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{o.texto}</p>
              <button
                type="button" onClick={() => contactar(o)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#FF8A5B]/50 px-3 py-1 text-xs text-foreground hover:bg-[#FF8A5B]/10"
              >
                <Phone className="h-3.5 w-3.5" /> Tengo seguro con {o.nombre}: contactarla
              </button>
            </li>
          ))}
        </ul>
      )}

      {datos && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Esto es lo que cada aseguradora publica en su sitio, no la confirmación de que tu póliza lo cubre: eso depende de lo que
          contrataste y solo te lo confirma tu aseguradora. Si no tienes seguro, usa estos textos para comparar antes de comprar.
        </p>
      )}
    </motion.div>
  );
}
