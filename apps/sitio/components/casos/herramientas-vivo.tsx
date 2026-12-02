"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import type { ResumenEventos } from "@/lib/agent-events";
import type { MetricasProyecto } from "@/app/api/proyecto/route";

/**
 * Tarjetas «Herramientas en uso» del panel de /casos, con el estilo de las tarjetas de los subagentes.
 *
 * Cada tarjeta:
 * - se enciende cuando llega un evento real que la usa (chat, fotos, WhatsApp por MCP, hooks o CI);
 * - muestra su contador real (resumen de todos los eventos guardados en el servidor) y la hora del
 *   último uso;
 * - abre el servicio, su consola o su archivo en el repositorio al pulsarla.
 */

export interface EventoHerramienta {
  ts: string;
  evento: string;
  agente: string;
  herramienta?: string;
  comando?: string;
  archivo?: string;
}

const PRODUCTO = "#f4a6c0";
const CALIDAD = "#7fd1ae";
const DESPLIEGUE = "#8ab4f8";
const REPO = "https://github.com/anakmedina08/advanced-ai-lab";
const GITLAB = "https://gitlab.com/daalrasi/advanced-ai-lab";

const RAG = ["buscar_conocimiento", "search_knowledge", "citar_fuente"];
const ciEn = (e: EventoHerramienta, ...jobs: string[]) =>
  e.evento === "CI" && jobs.some((j) => (e.herramienta ?? "").startsWith(j));

type Cuenta = { valor: number | null; unidad: string; ultimo?: string; detalle?: string };

type Herramienta = {
  nombre: string;
  tec: string;
  color: string;
  href: string;
  ventanaMs: number;
  usa?: (e: EventoHerramienta) => boolean;
  cuenta: (r: ResumenEventos | null, m: MetricasProyecto | null) => Cuenta;
};

const suma = (m: Record<string, number> | undefined, ...k: string[]) => k.reduce((t, x) => t + (m?.[x] ?? 0), 0);
const ultimoDe = (r: ResumenEventos | null, ...claves: string[]) =>
  claves.map((c) => r?.ultimo[c]).filter((x): x is string => !!x).sort().at(-1);
const ci = (r: ResumenEventos | null, ...jobs: string[]): Cuenta => {
  const ok = jobs.reduce((t, j) => t + (r?.ci[j]?.ok ?? 0), 0);
  const falla = jobs.reduce((t, j) => t + (r?.ci[j]?.falla ?? 0), 0);
  return { valor: r ? ok + falla : null, unidad: "jobs", detalle: `${ok} ok · ${falla} fallidos`, ultimo: ultimoDe(r, ...jobs.map((j) => `ci:${j}`)) };
};

const HERRAMIENTAS: Herramienta[] = [
  {
    nombre: "OpenClaw",
    tec: "gateway · WhatsApp",
    color: PRODUCTO,
    href: `${REPO}/blob/develop/docs/openclaw.md`,
    ventanaMs: 20_000,
    usa: (e) => e.agente === "whatsapp",
    cuenta: (r) => ({ valor: r ? suma(r.porAgente, "whatsapp") : null, unidad: "tools por WhatsApp", ultimo: ultimoDe(r, "agente:whatsapp") }),
  },
  {
    nombre: "MCP propio",
    tec: "sb-asistente · /mcp",
    color: PRODUCTO,
    href: `${REPO}/blob/develop/src/sb_asistente/view/mcp.py`,
    ventanaMs: 20_000,
    usa: (e) => e.agente === "whatsapp",
    cuenta: (r) => ({ valor: r ? suma(r.porAgente, "whatsapp") : null, unidad: "llamadas MCP", ultimo: ultimoDe(r, "agente:whatsapp"), detalle: "11 tools expuestas" }),
  },
  {
    nombre: "YOLO26L",
    tec: "Ultralytics · CPU",
    color: PRODUCTO,
    href: "https://docs.ultralytics.com/models/",
    ventanaMs: 20_000,
    usa: (e) => e.agente === "yolo26l",
    cuenta: (r) => ({ valor: r ? suma(r.porAgente, "yolo26l") : null, unidad: "fotos analizadas", ultimo: ultimoDe(r, "agente:yolo26l") }),
  },
  {
    nombre: "Voyage",
    tec: "voyage-multilingual-2",
    color: PRODUCTO,
    href: "https://dashboard.voyageai.com/",
    ventanaMs: 20_000,
    usa: (e) => e.agente === "conocimiento" || RAG.includes(e.herramienta ?? ""),
    cuenta: (r) => ({
      valor: r ? suma(r.porAgente, "conocimiento") + suma(r.porHerramienta, ...RAG) : null,
      unidad: "consultas embebidas",
      ultimo: ultimoDe(r, "agente:conocimiento", ...RAG.map((t) => `herramienta:${t}`)),
    }),
  },
  {
    nombre: "Qdrant + BM25",
    tec: "búsqueda híbrida",
    color: PRODUCTO,
    href: `${REPO}/tree/develop/src/sb_asistente/model/rag`,
    ventanaMs: 20_000,
    usa: (e) => e.agente === "conocimiento" || RAG.includes(e.herramienta ?? ""),
    cuenta: (r) => ({
      valor: r ? suma(r.porAgente, "conocimiento") + suma(r.porHerramienta, ...RAG) : null,
      unidad: "búsquedas",
      ultimo: ultimoDe(r, "agente:conocimiento", ...RAG.map((t) => `herramienta:${t}`)),
    }),
  },
  {
    nombre: "DeepSeek",
    tec: "LLM de producción",
    color: PRODUCTO,
    href: "https://platform.deepseek.com/usage",
    ventanaMs: 20_000,
    usa: (e) => e.evento === "Chat" || e.agente === "whatsapp",
    cuenta: (r) => ({ valor: r ? suma(r.porEvento, "Chat") : null, unidad: "respuestas web", ultimo: ultimoDe(r, "evento:Chat") }),
  },
  {
    nombre: "LangGraph",
    tec: "ReAct + checkpointer",
    color: PRODUCTO,
    href: `${REPO}/blob/develop/src/sb_asistente/controller/agente.py`,
    ventanaMs: 20_000,
    usa: (e) => e.agente === "memoria" || e.agente === "tool",
    cuenta: (r) => ({
      valor: r ? suma(r.porAgente, "memoria") : null,
      unidad: "turnos con memoria",
      detalle: r ? `${suma(r.porAgente, "tool")} llamadas a tools` : undefined,
      ultimo: ultimoDe(r, "agente:memoria", "agente:tool"),
    }),
  },
  {
    nombre: "LangSmith",
    tec: "proyecto sb-asistente",
    color: PRODUCTO,
    href: "https://smith.langchain.com/",
    ventanaMs: 20_000,
    usa: (e) => e.agente === "langsmith",
    cuenta: (r) => ({ valor: r ? suma(r.porAgente, "langsmith") : null, unidad: "turnos trazados", ultimo: ultimoDe(r, "agente:langsmith") }),
  },
  {
    nombre: "Claude",
    tec: "visión · con código",
    color: PRODUCTO,
    href: "https://console.anthropic.com/settings/usage",
    ventanaMs: 20_000,
    usa: (e) => e.agente === "claude-vision",
    cuenta: (r) => ({ valor: r ? suma(r.porAgente, "claude-vision") : null, unidad: "escenas leídas", ultimo: ultimoDe(r, "agente:claude-vision") }),
  },
  {
    nombre: "GGA",
    tec: "pre-commit · revisión IA",
    color: CALIDAD,
    href: `${REPO}/blob/develop/AGENTS.md`,
    ventanaMs: 120_000,
    usa: (e) => e.comando === "gga" || e.comando === "pre-commit" || e.comando === "git commit",
    cuenta: (r) => ({
      valor: r ? suma(r.porComando, "gga", "pre-commit", "git commit") : null,
      unidad: "commits revisados",
      ultimo: ultimoDe(r, "comando:gga", "comando:pre-commit", "comando:git commit"),
    }),
  },
  {
    nombre: "uv",
    tec: "Python 3.13 · uv.lock",
    color: CALIDAD,
    href: `${REPO}/blob/develop/pyproject.toml`,
    ventanaMs: 120_000,
    usa: (e) => e.comando === "uv lock" || ciEn(e, "lint", "test"),
    cuenta: (r) => ci(r, "lint", "test"),
  },
  {
    nombre: "ruff + pytest",
    tec: "cobertura ≥ 85 %",
    color: CALIDAD,
    href: `${GITLAB}/-/pipelines`,
    ventanaMs: 120_000,
    usa: (e) => e.comando === "pytest" || e.comando === "ruff" || ciEn(e, "lint", "test"),
    cuenta: (r) => ci(r, "lint", "test"),
  },
  {
    nombre: "OpenSpec",
    tec: "SDD",
    color: CALIDAD,
    href: `${REPO}/tree/develop/openspec/specs`,
    ventanaMs: 120_000,
    usa: (e) => (e.archivo ?? "").startsWith("openspec/"),
    cuenta: (_r, m) => ({ valor: m?.specs ?? null, unidad: "specs", detalle: "spec · plan · tasks" }),
  },
  {
    nombre: "GitLab CI",
    tec: "Registry · glab",
    color: DESPLIEGUE,
    href: `${GITLAB}/-/pipelines`,
    ventanaMs: 120_000,
    usa: (e) => e.evento === "CI",
    cuenta: (r) => ci(r, "lint", "test", "build", "deploy"),
  },
  {
    nombre: "GitLab MCP",
    tec: "OpenCode · opencode.json",
    color: DESPLIEGUE,
    href: `${REPO}/blob/develop/opencode.json`,
    ventanaMs: 0,
    cuenta: () => ({ valor: null, unidad: "conectado en OpenCode", detalle: "opencode mcp list" }),
  },
  {
    nombre: "DigitalOcean",
    tec: "Droplet · Docker · Caddy",
    color: DESPLIEGUE,
    href: "https://cloud.digitalocean.com/droplets",
    ventanaMs: 120_000,
    usa: (e) => ciEn(e, "deploy", "build"),
    cuenta: (r) => ci(r, "build", "deploy"),
  },
  {
    nombre: "MLflow",
    tec: "experimentos · local",
    color: DESPLIEGUE,
    href: `${REPO}/tree/develop/openspec/specs/experimentos-mlflow`,
    ventanaMs: 0,
    cuenta: () => ({ valor: null, unidad: "runs y Model Registry", detalle: "en el equipo, no en el Droplet" }),
  },
];

const hora = (ts?: string) =>
  ts ? new Date(ts).toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" }).slice(0, 5) : null;

export default function HerramientasVivo({ events, now }: { events: EventoHerramienta[]; now: number }) {
  const [resumen, setResumen] = React.useState<ResumenEventos | null>(null);
  const [proyecto, setProyecto] = React.useState<MetricasProyecto | null>(null);

  React.useEffect(() => {
    let cancelado = false;
    const cargar = async () => {
      try {
        const [r, m] = await Promise.all([
          fetch("/api/agent-events?resumen=1", { cache: "no-store" }),
          fetch("/api/proyecto", { cache: "no-store" }),
        ]);
        if (cancelado) return;
        if (r.ok) setResumen((await r.json()) as ResumenEventos);
        if (m.ok) setProyecto((await m.json()) as MetricasProyecto);
      } catch {
        // sin red: las tarjetas muestran «—»
      }
    };
    cargar();
    const id = window.setInterval(cargar, 15_000);
    return () => {
      cancelado = true;
      window.clearInterval(id);
    };
  }, []);

  return (
    <div className="mt-6 rounded-md border p-4" style={{ borderColor: `${PRODUCTO}66` }}>
      <p className="flex flex-wrap justify-between gap-2" style={{ color: PRODUCTO }}>
        <span className="font-semibold">HERRAMIENTAS EN USO · producto, calidad y despliegue</span>
        <span className="text-[#d6dbe4]/60">
          {resumen?.desde ? `${resumen.total} eventos desde ${new Date(resumen.desde).toLocaleDateString("es-CO")}` : "pulsa una tarjeta para abrir el servicio"}
        </span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {HERRAMIENTAS.map((h) => {
          const usa = h.usa;
          const on = !!usa && events.some((e) => e.ts && usa(e) && now - Date.parse(e.ts) < h.ventanaMs);
          const c = h.cuenta(resumen, proyecto);
          const ultimo = hora(c.ultimo);
          return (
            <a
              key={h.nombre}
              href={h.href}
              target="_blank"
              rel="noreferrer"
              title={`Abrir ${h.nombre}`}
              className="group rounded-md border px-2 py-2 text-center transition-colors hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2"
              style={{ borderColor: on ? h.color : `${h.color}55`, boxShadow: on ? `0 0 18px -4px ${h.color}` : undefined, outlineColor: h.color }}
            >
              <p className="inline-flex items-center gap-1 font-semibold text-[#d6dbe4]">
                {h.nombre}
                <ExternalLink className="h-3 w-3 opacity-40 group-hover:opacity-100" aria-hidden />
              </p>
              <p style={{ color: h.color }}>{h.tec}</p>
              <p className="mt-1 text-lg font-semibold text-[#f5f0e1]">{c.valor === null ? "—" : c.valor.toLocaleString("es-CO")}</p>
              <p className="text-[#d6dbe4]/70">{c.unidad}</p>
              {c.detalle && <p className="text-[#d6dbe4]/50">{c.detalle}</p>}
              <p className={on ? "text-[#7fd1ae]" : "text-[#d6dbe4]/40"}>
                {on ? "◉ en uso" : ultimo ? `○ último ${ultimo}` : usa ? "○ en espera" : "◇ sin eventos"}
              </p>
            </a>
          );
        })}
      </div>
    </div>
  );
}
