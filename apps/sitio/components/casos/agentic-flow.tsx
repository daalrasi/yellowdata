"use client";

import React from "react";
import { motion } from "framer-motion";
import GrafoVivo from "@/components/casos/grafo-vivo";
import HerramientasVivo from "@/components/casos/herramientas-vivo";
import MetricasProyecto from "@/components/casos/metricas-proyecto";

/**
 * Panel estilo terminal del desarrollo con agentes del Asistente Seguros Bolívar.
 *
 * Consulta /api/agent-events cada pocos segundos: si hay eventos reales (hooks de Claude Code y
 * la CI del repositorio) muestra "EN VIVO", resalta el agente activo y llena el registro.
 * Sin eventos recientes cae a una demostración con pasos reales del proyecto.
 */

type Tone = "lead" | "guard" | "memory" | "human" | "swarm" | "prod";

interface AgentEvent {
  ts: string;
  evento: string;
  agente: string;
  herramienta?: string;
  comando?: string;
  archivo?: string;
  rama?: string;
  ok?: boolean;
}

const COLOR: Record<Tone, string> = {
  lead: "#f0a93c",
  guard: "#7fd1ae",
  memory: "#c4b5fd",
  human: "#8ab4f8",
  swarm: "#9cc3ff",
  prod: "#f4a6c0",
};

const LEGEND: { label: string; tone: Tone }[] = [
  { label: "agente líder", tone: "lead" },
  { label: "subagentes", tone: "swarm" },
  { label: "barandas", tone: "guard" },
  { label: "asesor y memoria", tone: "memory" },
  { label: "humano", tone: "human" },
  { label: "producto en vivo", tone: "prod" },
];

const SUBAGENTS = [
  { id: "explorador", model: "haiku", job: "mapea el repo" },
  { id: "probador", model: "haiku", job: "ruff + pytest" },
  { id: "revisor", model: "sonnet", job: "revisa el diff" },
  { id: "guardian-datos", model: "haiku", job: "Ley 1581 · robots" },
  { id: "ml-recomendador", model: "sonnet", job: "e5 + LightGBM" },
  { id: "documentador", model: "sonnet", job: "README · ADR · spec" },
];

const esCI = (e: AgentEvent, ...jobs: string[]) => e.evento === "CI" && jobs.includes(e.herramienta ?? "");

/** Barandas: sin eventos muestran lo que exige el repo; con eventos, el último resultado real. */
const GUARDS: { name: string; detail: string; usa: (e: AgentEvent) => boolean }[] = [
  { name: "ruff check", detail: "0 errores", usa: (e) => e.comando === "ruff" || esCI(e, "lint") },
  { name: "pytest", detail: "≥ 85 % cobertura", usa: (e) => e.comando === "pytest" || esCI(e, "test") },
  {
    name: "GGA vs AGENTS.md",
    detail: "revisión IA",
    usa: (e) => e.comando === "gga" || e.comando === "pre-commit" || e.comando === "git commit",
  },
  { name: "uv lock --check", detail: "sincronizado", usa: (e) => e.comando === "uv lock" || esCI(e, "lint", "test") },
];

function ultimoDe(events: AgentEvent[], usa: (e: AgentEvent) => boolean): AgentEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) if (events[i].ts && usa(events[i])) return events[i];
  return undefined;
}

const DEMO: AgentEvent[] = [
  { ts: "", evento: "SessionStart", agente: "lider" },
  { ts: "", evento: "SubagentStart", agente: "arquitecto" },
  { ts: "", evento: "SubagentStop", agente: "arquitecto" },
  { ts: "", evento: "SubagentStart", agente: "explorador" },
  { ts: "", evento: "PostToolUse", agente: "lider", herramienta: "Edit", archivo: "src/sb_asistente/view/api.py", ok: true },
  { ts: "", evento: "SubagentStart", agente: "probador" },
  { ts: "", evento: "PostToolUse", agente: "probador", herramienta: "Bash", comando: "pytest", ok: true },
  { ts: "", evento: "SubagentStart", agente: "revisor" },
  { ts: "", evento: "PostToolUse", agente: "lider", herramienta: "Bash", comando: "git commit", ok: true },
  { ts: "", evento: "CI", agente: "github-actions", rama: "feat/repo-unico", ok: true },
];

/** Agentes del producto (no del desarrollo): se pintan con el color "producto en vivo". */
const RUNTIME_IDS = new Set([
  "clasificador", "conocimiento", "recomendador", "memoria", "skill", "tool",
  "yolo26l", "claude-vision", "whatsapp", "langsmith",
]);

const LIVE_WINDOW_MS = 30 * 60 * 1000; // eventos de la última media hora = "en vivo"

function toneOf(agent: string): Tone {
  if (RUNTIME_IDS.has(agent)) return "prod";
  if (agent === "lider") return "lead";
  if (agent === "arquitecto") return "memory";
  if (agent === "github-actions" || agent === "gitlab-ci") return "human";
  if (agent === "orquestador") return "lead";
  if (agent === "probador" || agent === "guardian-datos") return "guard";
  return "swarm";
}

function describe(e: AgentEvent): string {
  const ok = e.ok === false ? " · falló" : e.ok ? " · ok" : "";
  switch (e.evento) {
    case "SessionStart":
      return "sesión iniciada · lee CONSTITUTION.md y AGENTS.md";
    case "SubagentStart":
      return `delega en ${e.agente}`;
    case "SubagentStop":
      return `${e.agente} terminó · devuelve resumen`;
    case "PostToolUse":
      if (e.herramienta === "Bash") return `corre ${e.comando ?? "bash"}${ok}`;
      return `${e.herramienta === "Write" ? "crea" : "edita"} ${e.archivo ?? "un archivo"}${ok}`;
    case "Stop":
      return "turno terminado · espera revisión";
    case "Chat":
      return `chat público · ${e.comando ?? "turno"} → ${e.herramienta ?? "herramienta"}`;
    case "Tecnologia":
      return `${e.herramienta ?? "ejecuta"}${e.comando ? ` · ${e.comando}` : ""}${ok}`;
    case "CI":
      return `CI ${e.herramienta ?? ""} en ${e.rama ?? "rama"}${e.comando ? ` · ${e.comando}` : ""} · ${e.ok === false ? "falló" : "verde"}`;
    default:
      return e.evento;
  }
}

function clock(ts: string): string {
  if (!ts) return "--:--:--";
  return new Date(ts).toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" });
}

/** Agentes en ejecución: SubagentStart sin su SubagentStop posterior. */
function runningAgents(events: AgentEvent[]): Set<string> {
  const running = new Set<string>();
  for (const e of events) {
    if (e.evento === "SubagentStart") running.add(e.agente);
    if (e.evento === "SubagentStop") running.delete(e.agente);
  }
  return running;
}

const Node = ({
  tone,
  title,
  lines,
  active,
  className = "",
}: {
  tone: Tone;
  title: string;
  lines: string[];
  active?: boolean;
  className?: string;
}) => (
  <div
    className={`rounded-md border bg-white/[0.02] px-3 py-2.5 text-center transition-shadow ${className}`}
    style={{
      borderColor: `${COLOR[tone]}b3`,
      color: COLOR[tone],
      boxShadow: active ? `0 0 0 1px ${COLOR[tone]}, 0 0 22px -4px ${COLOR[tone]}` : undefined,
    }}
  >
    <p className="font-semibold">{title}</p>
    {lines.map((line) => (
      <p key={line} className="text-[#d6dbe4]">
        {line}
      </p>
    ))}
  </div>
);

const Connector = () => (
  <div className="flex justify-center py-1" aria-hidden="true">
    <span className="h-5 w-px bg-white/25" />
  </div>
);

const AgenticFlow = () => {
  const [live, setLive] = React.useState<AgentEvent[]>([]);
  const [isLive, setIsLive] = React.useState(false);
  const [now, setNow] = React.useState(() => Date.now());
  const [demoStep, setDemoStep] = React.useState(3);

  React.useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch("/api/agent-events", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { events: AgentEvent[] };
        const list = data.events ?? [];
        if (cancelled) return;
        setLive(list);
        setNow(Date.now());
        const lastTs = list.length ? Date.parse(list[list.length - 1].ts) : 0;
        setIsLive(list.length > 0 && Date.now() - lastTs < LIVE_WINDOW_MS);
      } catch {
        // sin red: se queda la demostración
      }
    };
    poll();
    const id = window.setInterval(poll, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  React.useEffect(() => {
    if (isLive) return;
    const id = window.setInterval(() => setDemoStep((v) => (v >= DEMO.length ? 3 : v + 1)), 1800);
    return () => window.clearInterval(id);
  }, [isLive]);

  const events = live.length ? live : DEMO.slice(0, demoStep);
  const shown = events.slice(-8);
  const running = runningAgents(events);
  const last = events[events.length - 1];
  const leadActive = last?.agente === "lider";
  const guardsActive = last?.comando === "pytest" || last?.comando === "ruff" || last?.comando === "pre-commit";
  const humanActive = last?.evento === "CI" || last?.evento === "Stop";
  const mode = isLive ? "EN VIVO" : live.length ? "ÚLTIMA SESIÓN" : "DEMOSTRACIÓN";

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#141a24] p-4 font-mono text-[11.5px] leading-relaxed text-[#d6dbe4] shadow-2xl sm:p-7 sm:text-[13px]">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center tracking-[0.18em] text-[#f5f0e1]">
        <span>
          DESARROLLO AGÉNTICO · <span className="text-[#f0a93c]">UN LÍDER CONSTRUYE</span> ·{" "}
          <span className="text-[#9cc3ff]">SUBAGENTES APOYAN</span>
        </span>
        <span
          className="inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-[10px] tracking-[0.12em]"
          style={{ borderColor: isLive ? "#7fd1ae" : "#ffffff33", color: isLive ? "#7fd1ae" : "#d6dbe4aa" }}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${isLive ? "animate-pulse bg-[#7fd1ae]" : "bg-white/40"}`} />
          {mode}
        </span>
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 border-y border-white/10 py-2">
        {LEGEND.map((l) => (
          <span key={l.label} className="inline-flex items-center gap-2" style={{ color: COLOR[l.tone] }}>
            <span className="h-2 w-2" style={{ background: COLOR[l.tone] }} />
            {l.label}
          </span>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[220px_1fr]">
        <div
          className="rounded-md border p-4"
          style={{
            borderColor: `${COLOR.memory}99`,
            color: COLOR.memory,
            boxShadow: running.has("arquitecto") ? `0 0 22px -4px ${COLOR.memory}` : undefined,
          }}
        >
          <p className="text-center font-semibold">ARQUITECTO · opus</p>
          <p className="text-center text-[#d6dbe4]/70">asesor · de guardia</p>
          <p className="mt-3 text-[#d6dbe4]">◇ antes de cada plan</p>
          <p className="mt-2 border-l border-white/15 pl-3 text-[#d6dbe4]/80">
            lee CONSTITUTION.md, AGENTS.md, la spec y los ADR
          </p>
          <p className="mt-4 text-[#d6dbe4]">◇ mismo error ×2</p>
          <p className="mt-2 border-l border-white/15 pl-3 text-[#d6dbe4]/80">propone otro enfoque</p>
          <p className="mt-4 text-[#d6dbe4]">◇ memoria</p>
          <p className="mt-2 border-l border-white/15 pl-3 text-[#d6dbe4]/80">
            Engram (ADR) y skill jan-project-standard
          </p>
          <p className="mt-4 text-[#d6dbe4]/60">nunca escribe código: el líder aplica el consejo</p>
        </div>

        <div>
          <Node tone="human" title="Spec · OpenSpec" lines={["spec.md · plan.md · tasks.md"]} className="mx-auto max-w-sm" />
          <Connector />
          <Node
            tone="lead"
            title="Claude Code · agente líder"
            lines={["edita código y corre las pruebas", "uv · Python 3.13 · MVC · FastAPI"]}
            active={leadActive}
            className="mx-auto max-w-sm"
          />
          <Connector />
          <p className="text-center text-[#9cc3ff]">delega en subagentes · .claude/agents</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {SUBAGENTS.map((s) => {
              const on = running.has(s.id);
              return (
                <div
                  key={s.id}
                  className="rounded-md border px-2 py-2 text-center"
                  style={{
                    borderColor: on ? COLOR.swarm : "#9cc3ff55",
                    boxShadow: on ? `0 0 18px -4px ${COLOR.swarm}` : undefined,
                  }}
                >
                  <p className="font-semibold text-[#d6dbe4]">{s.id}</p>
                  <p className="text-[#9cc3ff]">{s.model}</p>
                  <p className="text-[#d6dbe4]/70">{s.job}</p>
                  <p className={on ? "text-[#7fd1ae]" : "text-[#d6dbe4]/40"}>{on ? "◉ trabajando" : "○ en espera"}</p>
                </div>
              );
            })}
          </div>
          <Connector />
          <div
            className="rounded-md border p-4"
            style={{ borderColor: `${COLOR.guard}99`, boxShadow: guardsActive ? `0 0 22px -4px ${COLOR.guard}` : undefined }}
          >
            <p className="flex justify-between text-[#7fd1ae]">
              <span className="font-semibold">BARANDAS · pre-commit + CI</span>
              <span>cada commit</span>
            </p>
            <div className="mt-3 space-y-2">
              {GUARDS.map((g, i) => {
                const real = ultimoDe(events, g.usa);
                const fallo = real?.ok === false;
                return (
                <div key={g.name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-3 sm:grid-cols-[130px_1fr_120px]">
                  <span>{g.name}</span>
                  <span className="hidden h-3 overflow-hidden bg-white/10 sm:block">
                    <motion.span
                      className="block h-full"
                      style={{ background: fallo ? "#f28b82" : "#7fd1ae" }}
                      initial={{ width: 0 }}
                      whileInView={{ width: "100%" }}
                      viewport={{ once: true }}
                      transition={{ duration: 1.1, delay: 0.25 * i }}
                    />
                  </span>
                  <span className="text-right" style={{ color: fallo ? "#f28b82" : "#7fd1ae" }}>
                    {real ? `${fallo ? "falló" : "ok"} · ${clock(real.ts).slice(0, 5)}` : g.detail}
                  </span>
                </div>
                );
              })}
            </div>
            <p className="mt-3 text-[#7fd1ae]/80">falla → vuelve al líder · pasa → Pull Request</p>
          </div>
          <Connector />
          <Node
            tone="human"
            title="Code Reviewer humano"
            lines={["revisa y aprueba cada Pull Request", "solo entonces llega a main"]}
            active={humanActive}
            className="mx-auto max-w-sm"
          />
        </div>
      </div>

      <MetricasProyecto />

      <GrafoVivo events={events} now={now} />

      <HerramientasVivo events={events} now={now} />

      <div className="mt-6 rounded-md border border-white/15 p-4">
        <p className="-mt-7 mb-2 w-fit bg-[#141a24] px-2 text-[#d6dbe4]/70">registro de la sesión</p>
        <ul className="space-y-1" aria-live="polite">
          {shown.map((e, i) => (
            <motion.li
              key={`${e.ts}-${e.evento}-${e.agente}-${i}`}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="grid grid-cols-[62px_96px_1fr] gap-2 sm:grid-cols-[72px_130px_1fr] sm:gap-3"
            >
              <span className="text-[#d6dbe4]/45">{clock(e.ts)}</span>
              <span className="truncate font-semibold" style={{ color: COLOR[toneOf(e.agente)] }}>
                {e.agente}
              </span>
              <span className="break-all text-[#d6dbe4]/85 sm:break-words">{describe(e)}</span>
            </motion.li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-center text-[11px] text-[#d6dbe4]/50">
        {isLive
          ? "Eventos reales: hooks de Claude Code, GitLab CI, el chat web, WhatsApp y las fotos; sin prompts, sin texto del usuario ni contenido de archivos."
          : "Sin sesión activa: se muestra la última sesión registrada o una demostración con pasos reales del proyecto."}
      </p>
    </div>
  );
};

export default AgenticFlow;
