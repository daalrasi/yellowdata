"use client";

import React from "react";
import { KeyRound, Loader2 } from "lucide-react";
import type { AccesoEstado } from "@/lib/asistente";

/**
 * Pide el código de acceso del chat con IA (SPEC-072). El código lo entrega el equipo: dura unas
 * horas y trae un cupo de mensajes. Fotos, canales, comparar e identificar la aseguradora no lo piden.
 */
export default function CodigoAcceso({
  activar,
  motivo,
  alListo,
}: {
  activar: (codigo: string) => Promise<AccesoEstado | null>;
  motivo?: string | null;
  alListo: () => void;
}) {
  const [codigo, setCodigo] = React.useState("");
  const [probando, setProbando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codigo.trim()) return;
    setProbando(true);
    setError(null);
    const r = await activar(codigo);
    setProbando(false);
    if (r?.valido) alListo();
    else setError(r?.motivo ?? "Ese código no sirve: revisa que esté bien escrito o pide uno nuevo.");
  };

  return (
    <form onSubmit={enviar} className="space-y-2 rounded-2xl border border-primary/40 bg-primary/[0.06] px-4 py-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <KeyRound className="h-4 w-4 text-primary" aria-hidden /> Código de acceso para el chat con IA
      </p>
      <p className="text-xs text-muted-foreground">
        {motivo ? `${motivo} ` : ""}Las respuestas con IA tienen un costo, así que las abrimos con un código temporal. Analizar fotos,
        identificar tu aseguradora y contactarla siguen libres.
      </p>
      <div className="flex flex-wrap gap-2">
        <label htmlFor="codigo-acceso" className="sr-only">
          Código de acceso
        </label>
        <input
          id="codigo-acceso" value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase())} placeholder="YELO-XXXX-XXXX"
          autoComplete="off" spellCheck={false} maxLength={20}
          className="w-48 rounded-full border border-border bg-card px-3 py-1.5 font-mono text-sm tracking-wider text-foreground outline-none focus:border-primary/60"
        />
        <button
          type="submit" disabled={probando || !codigo.trim()}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
        >
          {probando && <Loader2 className="h-4 w-4 animate-spin" />} Activar
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-[#FF8A5B]">{error}</p>}
    </form>
  );
}
