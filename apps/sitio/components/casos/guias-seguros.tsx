"use client";

import React from "react";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import type { GuiaOut } from "@/lib/asistente";
import CodigoAcceso from "@/components/robot/codigo-acceso";
import { cabecerasAcceso, useCodigoAcceso } from "@/lib/acceso";

/**
 * Guías de seguros (igual que la vista «Guías» del frontend del curso): un resumen o preguntas
 * frecuentes de un tema, generados con toda la base pública y con la página oficial de cada dato.
 * Los temas salen de GET /temas de la API; las guías de POST /resumen y /faq (con caché de 12 h).
 */

type Tipo = "resumen" | "faq";

/** Markdown mínimo de la API: títulos, negritas, listas y párrafos (sin HTML crudo). */
function Texto({ md }: { md: string }) {
  const negritas = (linea: string) =>
    linea.split(/(\*\*[^*]+\*\*)/g).map((t, i) =>
      t.startsWith("**") && t.endsWith("**") ? <strong key={i} className="text-foreground">{t.slice(2, -2)}</strong> : <React.Fragment key={i}>{t}</React.Fragment>,
    );
  const bloques: React.ReactNode[] = [];
  let lista: string[] = [];
  const cerrarLista = () => {
    if (!lista.length) return;
    bloques.push(
      <ul key={`l${bloques.length}`} className="list-disc space-y-1 pl-5">
        {lista.map((l, i) => <li key={i}>{negritas(l)}</li>)}
      </ul>,
    );
    lista = [];
  };
  for (const cruda of md.split("\n")) {
    const linea = cruda.trim();
    if (/^[-*]\s+/.test(linea)) {
      lista.push(linea.replace(/^[-*]\s+/, ""));
      continue;
    }
    cerrarLista();
    if (!linea) continue;
    const titulo = linea.match(/^(#{1,4})\s+(.*)$/);
    if (titulo) {
      bloques.push(<h3 key={`h${bloques.length}`} className="pt-2 text-base font-semibold text-foreground">{negritas(titulo[2])}</h3>);
    } else {
      bloques.push(<p key={`p${bloques.length}`}>{negritas(linea)}</p>);
    }
  }
  cerrarLista();
  return <div className="space-y-2 text-[15px] leading-relaxed text-muted-foreground">{bloques}</div>;
}

export default function GuiasSeguros() {
  const [temas, setTemas] = React.useState<string[] | null>(null);
  const [errorTemas, setErrorTemas] = React.useState(false);
  const [tema, setTema] = React.useState("");
  const [tipo, setTipo] = React.useState<Tipo>("resumen");
  const [n, setN] = React.useState(5);
  const [cargando, setCargando] = React.useState(false);
  const acceso = useCodigoAcceso();
  const [sinCodigo, setSinCodigo] = React.useState<string | null>(null); // la guía usa IA: pide código (SPEC-072)
  const [guia, setGuia] = React.useState<(GuiaOut & { tema: string; tipo: Tipo }) | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const cargarTemas = React.useCallback(() => {
    fetch("/api/asistente/temas")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((t: string[]) => {
        setTemas(t);
        setErrorTemas(false);
      })
      .catch(() => setErrorTemas(true));
  }, []);
  React.useEffect(() => {
    const id = requestAnimationFrame(cargarTemas);
    return () => cancelAnimationFrame(id);
  }, [cargarTemas]);

  const elegido = tema || temas?.[0] || "";

  const generar = async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await fetch("/api/asistente/guia", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cabecerasAcceso() },
        body: JSON.stringify({ tipo, tema: elegido, n }),
      });
      const data = (await res.json().catch(() => null)) as (GuiaOut & { error?: string }) | null;
      if (res.status === 403) {
        setSinCodigo(data?.error ?? "");
        return;
      }
      setSinCodigo(null);
      if (!res.ok || !data?.texto) throw new Error(data?.error ?? "La API no pudo generar la guía.");
      setGuia({ ...data, tema: elegido, tipo });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <section className="theme-navy min-h-[calc(100svh-7rem)] bg-background">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 md:py-14">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Guías de seguros</h1>
        <p className="mt-2 max-w-prose text-muted-foreground">
          Elige un tema y la IA arma un resumen o las preguntas frecuentes con toda la información pública, citando la
          página oficial de donde sale cada dato.
        </p>

        <div className="mt-8 space-y-5 rounded-3xl border border-border bg-card p-5 text-card-foreground sm:p-6">
          <div role="radiogroup" aria-label="Tipo de guía" className="inline-flex rounded-full border border-border bg-secondary p-1">
            {(["resumen", "faq"] as Tipo[]).map((t) => (
              <button
                key={t} type="button" role="radio" aria-checked={tipo === t} onClick={() => setTipo(t)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${tipo === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {t === "resumen" ? "Resumen" : "Preguntas frecuentes"}
              </button>
            ))}
          </div>

          {errorTemas ? (
            <p className="text-sm text-muted-foreground">
              No pude traer los temas: la API del asistente no responde.{" "}
              <button type="button" onClick={cargarTemas} className="inline-flex items-center gap-1 text-primary hover:underline">
                <RefreshCw className="h-3.5 w-3.5" /> Reintentar
              </button>
            </p>
          ) : !temas ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Cargando temas…</p>
          ) : (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-foreground">Tema</legend>
              <div className="flex flex-wrap gap-2">
                {temas.map((t) => (
                  <button
                    key={t} type="button" aria-pressed={elegido === t} onClick={() => setTema(t)}
                    className={`rounded-full border px-3 py-1.5 text-left text-sm transition-colors ${
                      elegido === t ? "border-primary bg-primary/12 text-foreground" : "border-border bg-secondary text-muted-foreground hover:border-primary/50 hover:text-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {tipo === "faq" && (
            <label className="block max-w-xs text-sm text-foreground">
              <span className="mb-1 flex justify-between">Número de preguntas <span className="text-muted-foreground">{n}</span></span>
              <input type="range" min={3} max={10} value={n} onChange={(e) => setN(Number(e.target.value))} className="w-full accent-[#E3A62F]" />
            </label>
          )}

          <button
            type="button" onClick={() => void generar()} disabled={!elegido || cargando}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            {cargando && <Loader2 className="h-4 w-4 animate-spin" />}
            {cargando ? "Preparando la guía…" : "Generar guía"}
          </button>
          {cargando && <p className="text-xs text-muted-foreground">La guía lee toda la base pública: puede tardar hasta un minuto.</p>}
        </div>

        {sinCodigo !== null && (
          <div className="mt-6">
            <CodigoAcceso activar={acceso.activar} motivo={sinCodigo || null} alListo={() => void generar()} />
          </div>
        )}

        {error && (
          <p role="alert" className="mt-6 rounded-2xl border border-[#FF8A5B]/40 bg-[#FF8A5B]/10 px-4 py-3 text-sm text-[#FF8A5B]">
            No se pudo generar la guía: {error}
          </p>
        )}

        {guia && !cargando && (
          <article className="mt-6 rounded-3xl border border-border bg-card p-5 text-card-foreground sm:p-6">
            <h2 className="text-xl font-semibold text-foreground">
              {guia.tipo === "resumen" ? "Resumen" : "Preguntas frecuentes"}: {guia.tema}
            </h2>
            <div className="mt-4"><Texto md={guia.texto} /></div>
            {guia.fuentes.length > 0 && (
              <div className="mt-6 border-t border-border pt-4">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">Páginas oficiales consultadas</p>
                <ul className="space-y-1">
                  {guia.fuentes.map((u) => (
                    <li key={u}>
                      <a href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                        {u.replace(/^https?:\/\/(www\.)?/, "")} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        )}
        <p className="mt-8 text-[11px] text-muted-foreground">
          Proyecto académico con información pública: las guías no reemplazan a un asesor ni a las condiciones de la póliza.
        </p>
      </div>
    </section>
  );
}
