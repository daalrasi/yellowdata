"use client";

import React from "react";
import { motion } from "framer-motion";
import { ExternalLink, FileSearch, Loader2, MessageCircle, Phone, RefreshCw } from "lucide-react";
import type { AseguradoraInfo, CanalesOut, IdentificacionOut, ServicioCanal } from "@/lib/asistente";

/**
 * Contactar mi aseguradora (SPEC-070). La persona dice con qué aseguradora tiene su seguro (no se
 * puede verificar: no hay API pública de pólizas y no pedimos cédula) y qué le pasó; Yelo la lleva
 * al WhatsApp oficial con el caso ya escrito o a la línea para ese servicio. Todos los números salen
 * de las páginas oficiales de cada aseguradora, con la página de donde se tomaron.
 */

export const SERVICIOS: { id: ServicioCanal; nombre: string }[] = [
  { id: "autos", nombre: "Choque o carro" },
  { id: "soat", nombre: "SOAT" },
  { id: "hogar", nombre: "Hogar" },
  { id: "salud", nombre: "Salud" },
  { id: "vida", nombre: "Vida o exequias" },
  { id: "arl", nombre: "ARL (trabajo)" },
  { id: "pqr", nombre: "Queja o reclamo" },
  { id: "general", nombre: "Otro trámite" },
];

const TIPOS_TELEFONO: Record<string, string> = {
  linea_corta: "Desde tu celular",
  linea_nacional: "Línea nacional gratuita",
  fijo: "Fijo",
  celular: "Celular",
};

/** Número legible: #624, 01 8000 519 991, (601) 307 7024, 318 803 0276. */
export function numeroLegible(valor: string): string {
  if (valor.startsWith("#")) return valor;
  if (valor.startsWith("018000")) return `01 8000 ${valor.slice(6, 9)} ${valor.slice(9)}`;
  const n = valor.startsWith("57") ? valor.slice(2) : valor;
  if (n.startsWith("60")) return `(${n.slice(0, 3)}) ${n.slice(3, 6)} ${n.slice(6)}`;
  return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}

function dominio(url: string | null): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

interface Props {
  /** Aseguradora que la persona ya dijo tener (perfil de largo plazo), si la hay. */
  inicial: AseguradoraInfo | null;
  /** `inicial` ya está en el perfil de largo plazo (no hace falta ofrecer recordarla). */
  recordada: boolean;
  /** Servicio sugerido por lo que pasó en la conversación (clasificador, foto o texto). */
  servicioSugerido: ServicioCanal | null;
  /** Primer borrador del mensaje para la aseguradora (palabras de la persona, editable). */
  resumenInicial: string;
  /** Yelo dice algo (con voz si está activa). */
  decir: (texto: string) => void;
  /** Guardar la aseguradora en el perfil de largo plazo (por el agente, con su memoria). */
  recordar: (a: AseguradoraInfo, servicio: ServicioCanal) => void;
  /** Ya hay canales: el mini Atención vuela a la tarjeta. */
  alListo: (tarjeta: HTMLElement | null, nombre: string) => void;
}

export default function ContactoAseguradora({ inicial, recordada, servicioSugerido, resumenInicial, decir, recordar, alListo }: Props) {
  const [lista, setLista] = React.useState<AseguradoraInfo[] | null>(null);
  const [errorLista, setErrorLista] = React.useState(false);
  const [elegida, setElegida] = React.useState<AseguradoraInfo | null>(inicial);
  const [cambiando, setCambiando] = React.useState(!inicial);
  const [servicio, setServicio] = React.useState<ServicioCanal | null>(servicioSugerido);
  const [resumen, setResumen] = React.useState(resumenInicial);
  const [guardar, setGuardar] = React.useState(true);
  const [canales, setCanales] = React.useState<CanalesOut | null>(null);
  const [cargando, setCargando] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const tarjeta = React.useRef<HTMLDivElement | null>(null);
  // ¿No sabe cuál es? El recibo o la carátula se leen en la API (OCR local) y solo vuelve el nombre.
  const [consiente, setConsiente] = React.useState(false);
  const [leyendo, setLeyendo] = React.useState<string | null>(null);
  const [lectura, setLectura] = React.useState<{ texto: string; opciones: AseguradoraInfo[] } | null>(null);

  const cargarLista = React.useCallback(() => {
    fetch("/api/asistente/aseguradoras")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((l: AseguradoraInfo[]) => {
        setLista(l);
        setErrorLista(false);
      })
      .catch(() => setErrorLista(true));
  }, []);
  React.useEffect(() => {
    const id = requestAnimationFrame(cargarLista);
    return () => cancelAnimationFrame(id);
  }, [cargarLista]);

  const buscar = async (a: AseguradoraInfo, s: ServicioCanal, texto: string) => {
    setCargando(true);
    setError(null);
    try {
      const res = await fetch("/api/asistente/canales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aseguradora: a.id, servicio: s, resumen: texto }),
      });
      const data = (await res.json().catch(() => null)) as (CanalesOut & { error?: string }) | null;
      if (!res.ok || !data) throw new Error(data?.error ?? "No pude consultar los canales.");
      setCanales(data);
      const algo = data.whatsapp || data.telefonos.length;
      decir(
        algo
          ? (data.whatsapp
            ? `Listo. Puedes escribirle a ${data.nombre} por WhatsApp con tu caso ya escrito, o llamar a la línea que te muestro.`
            : data.telefonos.some((t) => t.especifico)
              ? `${data.nombre} no publica un WhatsApp; puedes llamar a la línea de este servicio que te muestro.`
              : `${data.nombre} no publica un WhatsApp ni una línea específica para este servicio; te dejo sus líneas generales y su sitio oficial.`)
          : `${data.nombre} no publica un WhatsApp ni una línea en las páginas que pude leer. Te dejo su sitio oficial.`,
      );
      requestAnimationFrame(() => alListo(tarjeta.current, data.nombre));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setCargando(false);
    }
  };

  const elegirAseguradora = (a: AseguradoraInfo) => {
    setElegida(a);
    setCambiando(false);
    setCanales(null);
    if (!servicio) decir(`Bien, ${a.nombre}. ¿Qué necesitas resolver?`);
  };

  const deLista = (id: string) => (lista ?? []).find((a) => a.id === id) ?? null;

  const identificar = async (archivo: File) => {
    setLeyendo(archivo.name);
    setLectura(null);
    try {
      const envio = new FormData();
      envio.append("archivo", archivo);
      const res = await fetch("/api/asistente/identificar", { method: "POST", body: envio });
      const r = (await res.json().catch(() => null)) as (IdentificacionOut & { error?: string }) | null;
      if (!res.ok || !r) throw new Error(r?.error ?? "No pude leer el documento.");
      if (!servicio && r.servicio) setServicio(r.servicio);
      const encontrada = r.aseguradora ? deLista(r.aseguradora) : null;
      if (encontrada) {
        const senales = r.candidatas[0]?.senales ?? [];
        const como = senales.includes("dominio")
          ? "por su nombre y su sitio web"
          : senales.includes("nombre")
            ? "por su nombre"
            : "por su razón social";
        decir(`En tu documento aparece ${encontrada.nombre} (${como}). ¿Qué necesitas resolver?`);
        setElegida(encontrada);
        setCambiando(false);
        setCanales(null);
        return;
      }
      const opciones = r.candidatas.map((c) => deLista(c.id)).filter((a): a is AseguradoraInfo => !!a);
      const texto = !r.leido
        ? "No pude leer texto en el documento. Prueba con un pantallazo más nítido o elige tu aseguradora de la lista."
        : opciones.length
          ? "En tu documento aparecen varias aseguradoras. ¿Cuál es la tuya?"
          : "No encontré el nombre de una aseguradora en el documento. Elige la tuya de la lista o prueba con otro documento.";
      setLectura({ texto, opciones });
      decir(texto);
    } catch (e) {
      setLectura({ texto: e instanceof Error ? e.message : String(e), opciones: [] });
    } finally {
      setLeyendo(null);
    }
  };

  const confirmar = () => {
    if (!elegida || !servicio) return;
    if (guardar && !(recordada && elegida.id === inicial?.id)) recordar(elegida, servicio);
    void buscar(elegida, servicio, resumen);
  };

  const conInfo = (lista ?? []).filter((a) => a.documentos > 0);
  const sinInfo = (lista ?? []).filter((a) => a.documentos === 0);

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
      {/* 1. Aseguradora */}
      <section aria-labelledby="paso-aseguradora" className="space-y-2">
        <h3 id="paso-aseguradora" className="text-sm font-semibold text-foreground">
          ¿Con qué aseguradora tienes tu seguro?
        </h3>
        {elegida && !cambiando ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
            <span className="rounded-full border border-[#FF8A5B]/50 bg-[#FF8A5B]/10 px-3 py-1">{elegida.nombre}</span>
            <button type="button" onClick={() => setCambiando(true)} className="text-xs text-primary hover:underline">
              Cambiar
            </button>
          </p>
        ) : errorLista ? (
          <p className="text-sm text-muted-foreground">
            No pude traer la lista de aseguradoras.{" "}
            <button type="button" onClick={cargarLista} className="inline-flex items-center gap-1 text-primary hover:underline">
              <RefreshCw className="h-3.5 w-3.5" /> Reintentar
            </button>
          </p>
        ) : !lista ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando aseguradoras…
          </p>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {conInfo.map((a) => (
                <button
                  key={a.id} type="button" onClick={() => elegirAseguradora(a)}
                  className="rounded-full border border-border bg-secondary px-3 py-1.5 text-sm text-foreground transition-colors hover:border-primary/60"
                >
                  {a.nombre}
                </button>
              ))}
            </div>
            {sinInfo.length > 0 && (
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer select-none">Otras aseguradoras (solo su sitio oficial)</summary>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {sinInfo.map((a) => (
                    <button
                      key={a.id} type="button" onClick={() => elegirAseguradora(a)}
                      className="rounded-full border border-border px-2.5 py-1 text-foreground hover:border-primary/60"
                    >
                      {a.nombre}
                    </button>
                  ))}
                </div>
              </details>
            )}
            <div className="rounded-xl border border-dashed border-border px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-sm text-foreground">
                <FileSearch className="h-4 w-4 text-primary" aria-hidden /> ¿No sabes cuál es?
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Sube el recibo de pago, la carátula de la póliza o el débito de tu extracto. Lo leemos en el servidor, sin guardarlo, y solo
                usamos el nombre de la aseguradora.
              </p>
              <label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
                <input type="checkbox" checked={consiente} onChange={(e) => setConsiente(e.target.checked)} className="mt-0.5 accent-[#E3A62F]" />
                Acepto que se lea el documento solo para identificar mi aseguradora (Ley 1581).
              </label>
              <label
                className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
                  consiente && !leyendo ? "cursor-pointer border-primary/60 text-foreground hover:bg-primary/10" : "cursor-not-allowed border-border text-muted-foreground opacity-60"
                }`}
              >
                <input
                  type="file" accept="image/jpeg,image/png,application/pdf" className="sr-only" disabled={!consiente || !!leyendo}
                  onChange={(e) => {
                    const archivo = e.target.files?.[0];
                    if (archivo) void identificar(archivo);
                    e.target.value = "";
                  }}
                />
                {leyendo ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Leyendo «{leyendo}»…
                  </>
                ) : (
                  "Subir recibo o documento (JPG, PNG o PDF)"
                )}
              </label>
              {lectura && (
                <div className="mt-2 space-y-1.5">
                  <p role="status" className="text-xs text-foreground">{lectura.texto}</p>
                  {lectura.opciones.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {lectura.opciones.map((a) => (
                        <button
                          key={a.id} type="button" onClick={() => elegirAseguradora(a)}
                          className="rounded-full border border-[#FF8A5B]/50 px-2.5 py-1 text-xs text-foreground hover:bg-[#FF8A5B]/10"
                        >
                          {a.nombre}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. Qué necesita */}
      {elegida && !cambiando && (
        <section aria-labelledby="paso-servicio" className="space-y-2">
          <h3 id="paso-servicio" className="text-sm font-semibold text-foreground">
            ¿Qué necesitas resolver?
          </h3>
          <div role="radiogroup" aria-labelledby="paso-servicio" className="flex flex-wrap gap-2">
            {SERVICIOS.map((s) => (
              <button
                key={s.id} type="button" role="radio" aria-checked={servicio === s.id}
                onClick={() => {
                  setServicio(s.id);
                  setCanales(null);
                }}
                className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  servicio === s.id ? "border-primary bg-primary/12 text-foreground" : "border-border bg-secondary text-muted-foreground hover:text-foreground"
                }`}
              >
                {s.nombre}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. Mensaje para la aseguradora + confirmar */}
      {elegida && !cambiando && servicio && !canales && (
        <section className="space-y-2">
          <label className="block text-sm font-semibold text-foreground" htmlFor="resumen-caso">
            Tu mensaje para {elegida.nombre}
          </label>
          <textarea
            id="resumen-caso" value={resumen} maxLength={1000} rows={3} onChange={(e) => setResumen(e.target.value)}
            className="w-full rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary/60"
          />
          <p className="text-xs text-muted-foreground">No escribas tu cédula, correo ni número de póliza: la aseguradora te los pedirá por su canal.</p>
          {!(recordada && elegida.id === inicial?.id) && (
            <label className="flex items-start gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} className="mt-0.5 accent-[#E3A62F]" />
              Que Yelo recuerde que tengo mi seguro con {elegida.nombre} (lo puedes borrar en «Recuerdos»).
            </label>
          )}
          <button
            type="button" onClick={confirmar} disabled={cargando}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            {cargando && <Loader2 className="h-4 w-4 animate-spin" />} Ver cómo contactar a {elegida.nombre}
          </button>
          {error && <p role="alert" className="text-sm text-[#FF8A5B]">{error}</p>}
        </section>
      )}

      {/* 4. Canales */}
      {canales && (
        <div ref={tarjeta} className="space-y-3 rounded-2xl border border-[#FF8A5B]/40 bg-card p-4 text-card-foreground">
          <p className="text-sm font-semibold text-foreground">
            {canales.nombre} · {SERVICIOS.find((s) => s.id === canales.servicio)?.nombre ?? canales.servicio}
          </p>
          <div className="flex flex-wrap gap-2">
            {canales.whatsapp && (
              <a
                href={canales.whatsapp.enlace} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-[#06281A] hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4" /> Escribir por WhatsApp
              </a>
            )}
            {canales.telefonos.map((t) => (
              <a
                key={t.valor} href={t.marcar}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-4 py-2 text-sm text-foreground hover:border-primary/60"
                title={`${TIPOS_TELEFONO[t.tipo] ?? t.tipo}${t.especifico ? " · para este servicio" : " · línea general"}`}
              >
                <Phone className="h-4 w-4" /> {numeroLegible(t.valor)}
                <span className="text-xs text-muted-foreground">{t.especifico ? "este servicio" : "general"}</span>
              </a>
            ))}
          </div>
          {!canales.whatsapp && canales.telefonos.length === 0 && (
            <p className="text-sm text-muted-foreground">No encontré canales publicados en las páginas que pude leer de {canales.nombre}.</p>
          )}
          <ul className="space-y-1 text-xs text-muted-foreground">
            {[canales.whatsapp?.fuente, ...canales.telefonos.map((t) => t.fuente), canales.sitio]
              .filter((u, i, arr): u is string => !!u && arr.indexOf(u) === i)
              .slice(0, 3)
              .map((u) => (
                <li key={u}>
                  <a href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                    {dominio(u)}
                    {new URL(u).pathname !== "/" && new URL(u).pathname} <ExternalLink className="h-3 w-3" />
                  </a>
                </li>
              ))}
          </ul>
          <p className="text-[11px] text-muted-foreground">
            Datos tomados de las páginas oficiales de {canales.nombre}. Confirma en su sitio si cambiaron. Yellow Data no es un canal de la
            aseguradora.
          </p>
          <button type="button" onClick={() => setCanales(null)} className="text-xs text-primary hover:underline">
            Cambiar lo que necesito
          </button>
        </div>
      )}
    </motion.div>
  );
}
