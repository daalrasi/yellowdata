"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowUp,
  BookOpen,
  Bot,
  ChevronDown,
  ExternalLink,
  Gauge,
  Loader2,
  MessageSquarePlus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Tags,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type { Modo, Paso, SkillInfo, Turno } from "@/lib/asistente";
import CodigoAcceso from "@/components/robot/codigo-acceso";
import { cabecerasAcceso, useCodigoAcceso } from "@/lib/acceso";

/**
 * Chat estilo ChatGPT del Asistente Seguros Bolívar.
 *
 * Cada turno pasa por el orquestador de la API (clasificador → herramienta) y muestra la traza
 * de pasos, las fuentes citadas y las recomendaciones. Las conversaciones se guardan solo en el
 * navegador de quien chatea (localStorage, con try/catch).
 */

interface Mensaje {
  id: string;
  rol: "usuario" | "asistente";
  texto: string;
  turno?: Turno;
  error?: boolean;
}

interface Conversacion {
  id: string;
  titulo: string;
  mensajes: Mensaje[];
  actualizada: number;
}

const STORAGE_KEY = "yd-chat-asistente-v1";
const MAX_CHARS = 800;

const MODOS: { id: Modo; nombre: string; ayuda: string; icon: React.ElementType }[] = [
  { id: "auto", nombre: "Automático", ayuda: "El clasificador elige la herramienta", icon: Sparkles },
  { id: "conocimiento", nombre: "Conocimiento", ayuda: "Q&A con la base pública y fuentes", icon: BookOpen },
  { id: "recomendador", nombre: "Recomendador", ayuda: "Sugerencias según su perfil", icon: Wand2 },
  { id: "clasificador", nombre: "Clasificador", ayuda: "Solo muestra la intención detectada", icon: Tags },
  { id: "agente", nombre: "Agente", ayuda: "Tools + RAG + memoria de la conversación", icon: Bot },
];

const SUGERENCIAS: { texto: string; modo?: Modo; skill?: string }[] = [
  { texto: "¿Cuál es el WhatsApp de atención al cliente?" },
  { texto: "¿Qué seguro me recomiendas? Tengo carro, un perro y vivo en arriendo" },
  { texto: "¿Qué diferencia hay entre el seguro de hogar y el de arrendamiento?", skill: "comparar-seguros" },
  { texto: "Tengo una moto y vivo en arriendo, ¿qué me sirve y por dónde los contacto?", modo: "agente" },
];

const AGENT_COLOR: Record<string, string> = {
  clasificador: "#6d4fc2",
  skill: "#b06d0b",
  conocimiento: "#13805a",
  recomendador: "#2f62c4",
  tool: "#b06d0b",
  memoria: "#6d4fc2",
};

function nuevoId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function cargar(): Conversacion[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Conversacion[]) : [];
  } catch {
    return [];
  }
}

function guardar(convs: Conversacion[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(convs.slice(0, 20)));
  } catch {
    // almacenamiento no disponible: el chat sigue en memoria
  }
}

/* ---------- Markdown mínimo (negrita, cursiva, enlaces, listas y tablas) sin HTML crudo ---------- */

function inline(texto: string, key: string): React.ReactNode[] {
  const partes: React.ReactNode[] = [];
  const patron = /(\*\*[^*]+\*\*|_[^_]+_|https?:\/\/[^\s)\]]+)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = patron.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    const tok = m[0];
    const k = `${key}-${i++}`;
    if (tok.startsWith("**")) partes.push(<strong key={k}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("_")) partes.push(<em key={k}>{tok.slice(1, -1)}</em>);
    else {
      const url = tok.replace(/[.,;:]+$/, "");
      partes.push(
        <a key={k} href={url} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline underline-offset-2">
          {url.replace(/^https?:\/\/(www\.)?/, "")}
        </a>,
      );
      if (url.length < tok.length) partes.push(tok.slice(url.length));
    }
    ultimo = m.index + tok.length;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

function Markdown({ texto }: { texto: string }) {
  const lineas = texto.split("\n");
  const bloques: React.ReactNode[] = [];
  let i = 0;
  while (i < lineas.length) {
    const linea = lineas[i];
    if (/^\s*\|.*\|\s*$/.test(linea)) {
      const filas: string[][] = [];
      while (i < lineas.length && /^\s*\|.*\|\s*$/.test(lineas[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lineas[i])) {
          filas.push(lineas[i].trim().slice(1, -1).split("|").map((c) => c.trim()));
        }
        i++;
      }
      const [cab, ...cuerpo] = filas;
      bloques.push(
        <div key={`t${i}`} className="my-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-secondary">
              <tr>{cab?.map((c, j) => <th key={j} className="px-3 py-2 font-semibold">{inline(c, `h${i}${j}`)}</th>)}</tr>
            </thead>
            <tbody>
              {cuerpo.map((f, r) => (
                <tr key={r} className="border-t border-border">
                  {f.map((c, j) => <td key={j} className="px-3 py-2 align-top">{inline(c, `c${i}${r}${j}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*(\d+\.|[-•*])\s+/.test(linea)) {
      const ordenada = /^\s*\d+\./.test(linea);
      const items: string[] = [];
      while (i < lineas.length && /^\s*(\d+\.|[-•*])\s+/.test(lineas[i])) {
        items.push(lineas[i].replace(/^\s*(\d+\.|[-•*])\s+/, ""));
        i++;
      }
      const Tag = ordenada ? "ol" : "ul";
      bloques.push(
        <Tag key={`l${i}`} className={`my-2 space-y-1 pl-5 ${ordenada ? "list-decimal" : "list-disc"}`}>
          {items.map((it, j) => <li key={j}>{inline(it, `li${i}${j}`)}</li>)}
        </Tag>,
      );
      continue;
    }
    if (linea.trim()) bloques.push(<p key={`p${i}`} className="my-1.5">{inline(linea, `p${i}`)}</p>);
    i++;
  }
  return <div className="leading-relaxed">{bloques}</div>;
}

/* ---------- Piezas de la respuesta ---------- */

function Traza({ pasos, turno }: { pasos: Paso[]; turno: Turno }) {
  const [abierta, setAbierta] = React.useState(false);
  const total = pasos.reduce((s, p) => s + p.ms, 0);
  return (
    <div className="mt-3 rounded-xl border border-border bg-secondary/60 text-xs">
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-muted-foreground hover:text-foreground"
        aria-expanded={abierta}
      >
        <span className="flex items-center gap-2">
          <Gauge className="h-3.5 w-3.5" />
          Cómo lo resolvió el agente · {pasos.length} {pasos.length === 1 ? "paso" : "pasos"}
          {total > 0 ? ` · ${(total / 1000).toFixed(1)} s` : ""}
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${abierta ? "rotate-180" : ""}`} />
      </button>
      {abierta && (
        <ol className="space-y-1.5 border-t border-border px-3 py-2.5 font-mono">
          {pasos.map((p, i) => (
            <li key={i} className="grid grid-cols-[92px_1fr_auto] gap-2">
              <span className="font-semibold" style={{ color: AGENT_COLOR[p.agente] ?? "inherit" }}>
                {p.agente}
              </span>
              <span className="text-foreground/80">
                {p.accion} <span className="text-muted-foreground">· {p.detalle}</span>
              </span>
              <span className="text-muted-foreground">{p.ms > 0 ? `${p.ms} ms` : ""}</span>
            </li>
          ))}
          <li className="pt-1 text-muted-foreground">
            intención: {turno.intencion} ({Math.round(turno.confianza * 100)} %)
            {turno.seccion ? ` · sección: ${turno.seccion}` : ""}
          </li>
        </ol>
      )}
    </div>
  );
}

function RespuestaAsistente({ m }: { m: Mensaje }) {
  const t = m.turno;
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
        <ShieldCheck className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 text-[15px] text-foreground">
        {t && (
          <div className="mb-1.5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">{t.herramienta.replace("_", " ")}</span>
            {t.origen === "local" && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-400">modo local · sin IA generativa</span>
            )}
            {t.skill && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">skill · {t.skill}</span>}
            {t.confianza_etiqueta && (
              <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                confianza {t.confianza_etiqueta}
              </span>
            )}
          </div>
        )}
        <div className={m.error ? "rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-700" : ""}>
          <Markdown texto={m.texto} />
        </div>
        {t?.requiere_asesor && (
          <p className="mt-3 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm">
            Este caso necesita un asesor: use los canales oficiales de Seguros Bolívar.
          </p>
        )}
        {t && t.recomendaciones.length > 0 && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {t.recomendaciones.map((r, i) => (
              <div key={r.product_id} className="rounded-xl border border-border bg-card p-3">
                <p className="text-[11px] font-semibold text-primary">
                  #{i + 1}
                  {r.linea !== "recomendado" ? ` · ${r.linea.replaceAll("_", " ")}` : ""}
                </p>
                <p className="mt-0.5 text-sm font-semibold">{r.nombre}</p>
              </div>
            ))}
          </div>
        )}
        {t && t.fuentes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {t.fuentes.map((f) => (
              <a
                key={f}
                href={f}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">{f.replace(/^https?:\/\/(www\.)?/, "")}</span>
              </a>
            ))}
          </div>
        )}
        {t && t.traza.length > 0 && <Traza pasos={t.traza} turno={t} />}
      </div>
    </div>
  );
}

/* ---------- Controles (barra lateral en escritorio, panel en móvil) ---------- */

function Controles({
  modo,
  setModo,
  skill,
  setSkill,
  skills,
  cliente,
  setCliente,
}: {
  modo: Modo;
  setModo: (m: Modo) => void;
  skill: string;
  setSkill: (s: string) => void;
  skills: SkillInfo[];
  cliente: string;
  setCliente: (c: string) => void;
}) {
  const skillSel = skills.find((s) => s.nombre === skill);
  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Herramienta</p>
        <div className="space-y-1">
          {MODOS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModo(m.id)}
              className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                modo === m.id ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
              aria-pressed={modo === m.id}
            >
              <m.icon className={`mt-0.5 h-4 w-4 shrink-0 ${modo === m.id ? "text-primary" : ""}`} />
              <span>
                <span className="block text-sm font-medium">{m.nombre}</span>
                <span className="block text-xs opacity-80">{m.ayuda}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="skill" className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Skill
        </label>
        <select
          id="skill"
          value={skill}
          onChange={(e) => setSkill(e.target.value)}
          className="w-full rounded-lg border border-border bg-card px-2.5 py-2 text-sm text-foreground"
        >
          <option value="">Ninguna</option>
          {skills.map((s) => (
            <option key={s.nombre} value={s.nombre}>
              {s.nombre}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {skillSel ? skillSel.descripcion : "Instrucciones de formato que el equipo publica como skills (SKILL.md)."}
        </p>
      </div>
      {modo === "recomendador" && (
        <div>
          <label htmlFor="cliente" className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Cliente sintético (opcional)
          </label>
          <input
            id="cliente"
            value={cliente}
            onChange={(e) => setCliente(e.target.value.toUpperCase())}
            placeholder="C000123"
            pattern="C\d{6}"
            className="w-full rounded-lg border border-border bg-card px-2.5 py-2 font-mono text-sm text-foreground"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">Clientes de práctica C000001 a C020000. O describa su perfil en el mensaje.</p>
        </div>
      )}
    </div>
  );
}

/* ---------- Chat ---------- */

const ChatAsistente = () => {
  const [convs, setConvs] = React.useState<Conversacion[]>([]);
  const [actual, setActual] = React.useState<string>("");
  const [input, setInput] = React.useState("");
  const [modo, setModo] = React.useState<Modo>("auto");
  const [skill, setSkill] = React.useState("");
  const [cliente, setCliente] = React.useState("");
  const [skills, setSkills] = React.useState<SkillInfo[]>([]);
  const [conectado, setConectado] = React.useState<boolean | null>(null);
  const [cargando, setCargando] = React.useState(false);
  const acceso = useCodigoAcceso();
  const [sinCodigo, setSinCodigo] = React.useState<string | null>(null); // el chat usa IA: pide código (SPEC-072)
  const [panel, setPanel] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const textRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    const guardadas = cargar();
    // Lectura única del almacenamiento del navegador al montar.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setConvs(guardadas);
    if (guardadas[0]) setActual(guardadas[0].id);
    fetch("/api/asistente/skills")
      .then((r) => r.json())
      .then((d: { skills: SkillInfo[]; conectado: boolean }) => {
        setSkills(d.skills ?? []);
        setConectado(Boolean(d.conectado));
      })
      .catch(() => setConectado(false));
  }, []);

  const conv = convs.find((c) => c.id === actual);
  const mensajes = conv?.mensajes ?? [];

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [mensajes.length, cargando]);

  const actualizar = (fn: (c: Conversacion[]) => Conversacion[]) => {
    setConvs((prev) => {
      const next = fn(prev);
      guardar(next);
      return next;
    });
  };

  const enviar = async (texto: string, opciones?: { modo?: Modo; skill?: string }) => {
    const mensaje = texto.trim();
    if (!mensaje || cargando) return;
    const modoUso = opciones?.modo ?? modo;
    const skillUso = opciones?.skill ?? skill;
    if (opciones?.modo) setModo(opciones.modo);
    if (opciones?.skill !== undefined) setSkill(opciones.skill);
    let id = actual;
    const usuario: Mensaje = { id: nuevoId(), rol: "usuario", texto: mensaje };
    if (!conv) {
      id = nuevoId();
      setActual(id);
      actualizar((prev) => [{ id, titulo: mensaje.slice(0, 48), mensajes: [usuario], actualizada: Date.now() }, ...prev]);
    } else {
      actualizar((prev) => prev.map((c) => (c.id === id ? { ...c, mensajes: [...c.mensajes, usuario], actualizada: Date.now() } : c)));
    }
    setInput("");
    setCargando(true);
    let respuesta: Mensaje;
    try {
      const res = await fetch("/api/asistente/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cabecerasAcceso() },
        body: JSON.stringify({
          mensaje,
          modo: modoUso,
          skill: skillUso || null,
          cliente_id: modoUso === "recomendador" && /^C\d{6}$/.test(cliente) ? cliente : null,
          conversacion_id: `yd-${id}`,
        }),
      });
      const data = await res.json();
      setSinCodigo(res.status === 403 ? (data.error ?? "") : null);
      respuesta = res.ok
        ? { id: nuevoId(), rol: "asistente", texto: (data as Turno).respuesta, turno: data as Turno }
        : { id: nuevoId(), rol: "asistente", texto: data.error ?? "No fue posible responder.", error: true };
    } catch {
      respuesta = { id: nuevoId(), rol: "asistente", texto: "Sin conexión con el asistente.", error: true };
    }
    actualizar((prev) => prev.map((c) => (c.id === id ? { ...c, mensajes: [...c.mensajes, respuesta], actualizada: Date.now() } : c)));
    setCargando(false);
    textRef.current?.focus();
  };

  const nueva = () => {
    setActual("");
    setInput("");
    setPanel(false);
    textRef.current?.focus();
  };

  const borrar = (id: string) => {
    // Borra también la memoria del agente en el servidor (si esa conversación la usó).
    fetch("/api/asistente/olvidar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversacion_id: `yd-${id}` }),
    }).catch(() => undefined);
    actualizar((prev) => prev.filter((c) => c.id !== id));
    if (id === actual) setActual("");
  };

  const controles = (
    <Controles modo={modo} setModo={setModo} skill={skill} setSkill={setSkill} skills={skills} cliente={cliente} setCliente={setCliente} />
  );

  return (
    <div className="grid h-[calc(100dvh-7rem)] min-h-[560px] grid-cols-1 lg:grid-cols-[280px_1fr]">
      {/* Barra lateral */}
      <aside className="hidden flex-col overflow-y-auto border-r border-border bg-card/60 p-4 lg:flex">
        <button
          type="button"
          onClick={nueva}
          className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
        >
          <MessageSquarePlus className="h-4 w-4" /> Nueva conversación
        </button>
        {convs.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Recientes</p>
            <ul className="space-y-0.5">
              {convs.map((c) => (
                <li key={c.id} className="group flex items-center">
                  <button
                    type="button"
                    onClick={() => setActual(c.id)}
                    className={`min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-sm ${
                      c.id === actual ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary"
                    }`}
                  >
                    {c.titulo}
                  </button>
                  <button
                    type="button"
                    onClick={() => borrar(c.id)}
                    className="ml-1 rounded p-1 text-muted-foreground opacity-0 hover:text-foreground group-hover:opacity-100"
                    aria-label={`Borrar ${c.titulo}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 border-t border-border pt-5">{controles}</div>
        <p className="mt-auto pt-6 text-[11px] leading-snug text-muted-foreground">
          Proyecto académico (UAO) con información pública de segurosbolivar.com; no es un canal oficial. Las
          conversaciones se guardan solo en este navegador.
        </p>
      </aside>

      {/* Conversación */}
      <section className="flex min-h-0 flex-col bg-background">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${conectado ? "bg-emerald-500" : conectado === false ? "bg-amber-500" : "bg-muted-foreground"}`}
            />
            <span className="truncate font-medium text-foreground">Asistente Seguros Bolívar</span>
            {conectado !== null && (
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${conectado ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/15 text-amber-700 dark:text-amber-400"}`}
              >
                {conectado ? "En vivo" : "Modo local"}
              </span>
            )}
            <span className="hidden truncate text-muted-foreground sm:inline">
              · {MODOS.find((m) => m.id === modo)?.nombre}
              {skill ? ` · ${skill}` : ""}
            </span>
          </div>
          <div className="flex items-center gap-1 lg:hidden">
            <button type="button" onClick={nueva} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary" aria-label="Nueva conversación">
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setPanel(true)} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary" aria-label="Herramienta y skill">
              <Settings2 className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-4 py-6">
            {mensajes.length === 0 ? (
              <div className="pt-6 text-center sm:pt-14">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-2xl font-bold tracking-tight text-foreground">¿En qué le ayudo?</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                  Pregunte por seguros, coberturas o canales de atención, o pida una recomendación describiendo su situación.
                  Cada respuesta muestra su fuente y los pasos del agente.
                </p>
                {conectado === false && (
                  <p className="mx-auto mt-4 max-w-md rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-muted-foreground">
                    Modo local: las respuestas salen de la base pública con búsqueda en el servidor, sin IA generativa y sin costo.
                    Los agentes completos (LLM, memoria y recomendador) se encienden durante las demos en vivo.
                  </p>
                )}
                <div className="mt-8 grid gap-2 text-left sm:grid-cols-2">
                  {SUGERENCIAS.map((s) => (
                    <button
                      key={s.texto}
                      type="button"
                      onClick={() => enviar(s.texto, { modo: s.modo ?? "auto", skill: s.skill ?? "" })}
                      className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground transition-colors hover:bg-secondary"
                    >
                      {s.texto}
                      {(s.skill || s.modo) && (
                        <span className="mt-1 block text-xs text-primary">{s.skill ? `skill · ${s.skill}` : `modo · ${s.modo}`}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-7">
                {mensajes.map((m) =>
                  m.rol === "usuario" ? (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[15px] text-foreground">
                        {m.texto}
                      </div>
                    </div>
                  ) : (
                    <RespuestaAsistente key={m.id} m={m} />
                  ),
                )}
                {cargando && (
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                    El orquestador clasifica la pregunta y consulta la herramienta…
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {sinCodigo !== null && (
          <div className="mb-3">
            <CodigoAcceso activar={acceso.activar} motivo={sinCodigo || null} alListo={() => setSinCodigo(null)} />
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enviar(input);
          }}
          className="border-t border-border bg-background px-4 pb-4 pt-3"
        >
          <div className="mx-auto max-w-3xl">
            <div className="flex items-end gap-2 rounded-2xl border border-border bg-card px-3 py-2 shadow-sm focus-within:border-primary/60">
              <textarea
                ref={textRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_CHARS))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    enviar(input);
                  }
                }}
                rows={1}
                placeholder="Escriba su pregunta…"
                className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
                aria-label="Mensaje"
              />
              <button
                type="submit"
                disabled={!input.trim() || cargando}
                className="mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
                aria-label="Enviar"
              >
                {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Sin datos personales · {input.length}/{MAX_CHARS} · Puede equivocarse: verifique en{" "}
              <Link href="https://www.segurosbolivar.com" className="underline" target="_blank">
                el sitio oficial
              </Link>
              .
            </p>
          </div>
        </form>
      </section>

      {/* Panel móvil de controles */}
      {panel && (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setPanel(false)}>
          <div
            className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-background p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="font-semibold text-foreground">Herramienta y skill</p>
              <button type="button" onClick={() => setPanel(false)} className="rounded p-1 text-muted-foreground" aria-label="Cerrar">
                <X className="h-5 w-5" />
              </button>
            </div>
            {controles}
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatAsistente;
