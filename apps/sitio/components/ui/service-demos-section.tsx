"use client";

import React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bot,
  Layers,
  LineChart,
  Network,
  Workflow,
  Cloud,
  ShieldCheck,
  GraduationCap,
  Sparkles,
  Loader2,
  TrendingUp,
  AlertTriangle,
  Wand2,
  RotateCcw,
  Send,
  ChevronDown,
  CheckCircle2,
  Boxes,
  GitBranch,
  ArrowRightLeft,
  Database,
  Server,
  Zap,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { SECTORS, MONTH_LABELS, type SectorData, type InsightType } from "@/lib/demo-data";
import MiniBarChart from "@/components/ui/mini-bar-chart";
import { DEMO_TAB_EVENT } from "@/lib/demo-tab-events";
import ParticleCanvas from "@/components/ui/particle-canvas";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

type RunStatus = "idle" | "running" | "done";

function useStepRunner(totalSteps: number, stepDelay = 550, finishDelay = 450) {
  const [status, setStatus] = React.useState<RunStatus>("idle");
  const [completed, setCompleted] = React.useState(0);

  const run = React.useCallback(() => {
    setStatus("running");
    setCompleted(0);
  }, []);

  const reset = React.useCallback(() => {
    setStatus("idle");
    setCompleted(0);
  }, []);

  React.useEffect(() => {
    if (status !== "running") return;
    if (completed >= totalSteps) {
      const t = setTimeout(() => setStatus("done"), finishDelay);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCompleted((c) => c + 1), stepDelay);
    return () => clearTimeout(t);
  }, [status, completed, totalSteps, stepDelay, finishDelay]);

  return { status, completed, run, reset };
}

const INSIGHT_STYLES: Record<InsightType, { icon: LucideIcon; label: string; className: string }> = {
  opportunity: {
    icon: TrendingUp,
    label: "Oportunidad",
    className: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
  },
  alert: {
    icon: AlertTriangle,
    label: "Alerta",
    className: "bg-amber-500/10 text-amber-700 border-amber-500/20",
  },
  recommendation: {
    icon: Wand2,
    label: "Recomendación",
    className: "bg-primary/10 text-primary border-primary/20",
  },
};

interface SectorPickerProps {
  selectedId: string;
  onSelect: (id: string) => void;
}

const SectorPicker = ({ selectedId, onSelect }: SectorPickerProps) => (
  <div className="flex flex-wrap gap-2">
    {SECTORS.map((s) => (
      <button
        key={s.id}
        type="button"
        onClick={() => onSelect(s.id)}
        className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ${
          selectedId === s.id
            ? "border-primary/40 bg-primary/10 text-hero-fg"
            : "border-hero-fg/10 bg-hero-fg/[0.03] text-hero-fg/60 hover:bg-hero-fg/[0.06]"
        }`}
      >
        <s.icon className="h-3.5 w-3.5 text-primary" />
        {s.label}
      </button>
    ))}
    {selectedId === "agro" && (
      <Link
        href="/sectores/agro/plataforma"
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
      >
        Abrir la demo de la Plataforma Agro
        <ArrowRight className="h-4 w-4" />
      </Link>
    )}
  </div>
);

const ResultShell = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-[24rem] rounded-2xl border border-hero-fg/10 bg-hero-fg/[0.03] p-6 sm:p-8">
    {children}
  </div>
);

const EmptyState = ({ icon: Icon, text }: { icon: LucideIcon; text: string }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className="flex h-full min-h-[20rem] flex-col items-center justify-center text-center"
  >
    <Icon className="h-10 w-10 text-hero-fg/25" />
    <p className="mt-4 max-w-sm text-sm text-hero-fg/50">{text}</p>
  </motion.div>
);

/* ------------------------------------------------------------------ */
/* Tab: Inteligencia Artificial y Agentes                              */
/* ------------------------------------------------------------------ */

const IA_STEPS = [
  "Cargando datos…",
  "Detectando patrones y anomalías…",
  "Comparando contra benchmarks del sector…",
  "Generando recomendaciones priorizadas…",
];

const IaTab = () => {
  const [sectorId, setSectorId] = React.useState(SECTORS[0].id);
  const sector = SECTORS.find((s) => s.id === sectorId) as SectorData;
  const { status, completed, run, reset } = useStepRunner(IA_STEPS.length);

  const changeSector = (id: string) => {
    setSectorId(id);
    reset();
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,320px)_1fr]">
      <div className="space-y-4">
        <SectorPicker selectedId={sectorId} onSelect={changeSector} />

        <div className="rounded-xl border border-hero-fg/10 bg-hero-fg/[0.03] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-hero-fg/50">
            Datos de ejemplo — {sector.label}
          </p>
          <dl className="mt-4 space-y-3">
            {sector.kpis.map((kpi) => (
              <div key={kpi.label} className="flex items-center justify-between text-sm">
                <dt className="text-hero-fg/60">{kpi.label}</dt>
                <dd className="font-semibold text-hero-fg">{kpi.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {status === "idle" ? (
          <button
            type="button"
            onClick={run}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-4 w-4" />
            Analizar con IA
          </button>
        ) : (
          <button
            type="button"
            onClick={reset}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-hero-fg/15 px-5 py-3 text-sm font-semibold text-hero-fg/80 transition-colors hover:bg-hero-fg/5"
          >
            <RotateCcw className="h-4 w-4" />
            Probar otro sector
          </button>
        )}
      </div>

      <ResultShell>
        <AnimatePresence mode="wait">
          {status === "idle" && (
            <EmptyState
              icon={Bot}
              text='Elige un sector y presiona "Analizar con IA" para ver una simulación del análisis.'
            />
          )}

          {status === "running" && (
            <motion.div
              key="running"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full min-h-[20rem] flex-col items-center justify-center gap-4"
            >
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <div className="space-y-2 text-center">
                {IA_STEPS.map((step, i) => (
                  <p
                    key={step}
                    className={`text-sm transition-colors ${
                      i === completed
                        ? "font-medium text-hero-fg"
                        : i < completed
                        ? "text-hero-fg/40 line-through"
                        : "text-hero-fg/20"
                    }`}
                  >
                    {step}
                  </p>
                ))}
              </div>
            </motion.div>
          )}

          {status === "done" && (
            <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hero-fg/10 pb-4">
                <span className="text-sm font-semibold text-hero-fg">
                  Resultado del análisis — {sector.label}
                </span>
                <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                  Potencial: {sector.potential}
                </span>
              </div>

              <div className="mt-5 space-y-4">
                {sector.insights.map((insight, i) => {
                  const style = INSIGHT_STYLES[insight.type];
                  return (
                    <motion.div
                      key={insight.title}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.12, duration: 0.4 }}
                      className="rounded-xl border border-hero-fg/10 bg-hero-bg/40 p-4"
                    >
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.className}`}
                      >
                        <style.icon className="h-3 w-3" />
                        {style.label}
                      </span>
                      <h4 className="mt-2.5 text-sm font-semibold text-hero-fg">{insight.title}</h4>
                      <p className="mt-1 text-sm leading-relaxed text-hero-fg/60">
                        {insight.description}
                      </p>
                    </motion.div>
                  );
                })}
              </div>

              <DemoFooter delay={sector.insights.length * 0.12 + 0.2} />
            </motion.div>
          )}
        </AnimatePresence>
      </ResultShell>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Tab: Big Data                                                       */
/* ------------------------------------------------------------------ */

const PIPELINE_STAGES = [
  { label: "Extraer", icon: Database },
  { label: "Particionar", icon: Boxes },
  { label: "Map", icon: GitBranch },
  { label: "Shuffle", icon: ArrowRightLeft },
  { label: "Reduce", icon: Layers },
  { label: "Resultado", icon: CheckCircle2 },
];

const BigDataTab = () => {
  const [sectorId, setSectorId] = React.useState(SECTORS[0].id);
  const sector = SECTORS.find((s) => s.id === sectorId) as SectorData;
  const { status, completed, run, reset } = useStepRunner(PIPELINE_STAGES.length, 380, 400);

  const changeSector = (id: string) => {
    setSectorId(id);
    reset();
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,320px)_1fr]">
      <div className="space-y-4">
        <SectorPicker selectedId={sectorId} onSelect={changeSector} />
        <div className="rounded-xl border border-hero-fg/10 bg-hero-fg/[0.03] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-hero-fg/50">
            {sector.datasetLabel}
          </p>
          <p className="mt-2 text-2xl font-bold text-hero-fg">{sector.volume}</p>
          <p className="mt-1 text-xs text-hero-fg/50">a procesar en el clúster de ejemplo</p>
        </div>
        {status === "idle" ? (
          <button
            type="button"
            onClick={run}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-4 w-4" />
            Ejecutar exploración
          </button>
        ) : (
          <button
            type="button"
            onClick={reset}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-hero-fg/15 px-5 py-3 text-sm font-semibold text-hero-fg/80 transition-colors hover:bg-hero-fg/5"
          >
            <RotateCcw className="h-4 w-4" />
            Probar otro sector
          </button>
        )}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {["Apache Spark", "Databricks", "AWS EMR", "Hadoop"].map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-hero-fg/10 px-2.5 py-1 text-[11px] text-hero-fg/45"
            >
              {tech}
            </span>
          ))}
        </div>
      </div>

      <ResultShell>
        <AnimatePresence mode="wait">
          {status === "idle" && (
            <EmptyState
              icon={Layers}
              text='Presiona "Ejecutar exploración" para simular un job de procesamiento distribuido sobre datos de ejemplo.'
            />
          )}

          {status !== "idle" && (
            <motion.div key="pipeline" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex h-full flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {PIPELINE_STAGES.map((stage, i) => {
                  const isDone = i < completed || status === "done";
                  const isActive = i === completed && status === "running";
                  return (
                    <div key={stage.label} className="flex flex-1 min-w-[5.5rem] flex-col items-center gap-2">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors ${
                          isDone
                            ? "border-primary bg-primary/15 text-primary"
                            : isActive
                            ? "border-primary/60 text-primary"
                            : "border-hero-fg/10 text-hero-fg/25"
                        }`}
                      >
                        {isActive ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <stage.icon className="h-4 w-4" />
                        )}
                      </div>
                      <span
                        className={`text-[11px] ${
                          isDone || isActive ? "text-hero-fg/70" : "text-hero-fg/25"
                        }`}
                      >
                        {stage.label}
                      </span>
                    </div>
                  );
                })}
              </div>

              {status === "done" && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-8 rounded-xl border border-hero-fg/10 bg-hero-bg/40 p-5"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                    <CheckCircle2 className="h-3 w-3" />
                    Job completado
                  </span>
                  <p className="mt-3 text-sm leading-relaxed text-hero-fg/70">
                    {sector.bigDataFinding}
                  </p>
                  <DemoFooter delay={0.3} />
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </ResultShell>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Tab: Análisis de Datos                                              */
/* ------------------------------------------------------------------ */

const SUGGESTED_QUERIES = [
  "¿Cómo va la tendencia mensual?",
  "¿Cuál fue el pico más alto?",
  "Muéstrame los últimos 6 meses",
];

const AnaliticaTab = () => {
  const [sectorId, setSectorId] = React.useState(SECTORS[0].id);
  const sector = SECTORS.find((s) => s.id === sectorId) as SectorData;
  const [query, setQuery] = React.useState("");
  const [asked, setAsked] = React.useState<string | null>(null);
  const { status, run, reset } = useStepRunner(1, 500, 350);

  const changeSector = (id: string) => {
    setSectorId(id);
    reset();
    setAsked(null);
    setQuery("");
  };

  const ask = (text: string) => {
    setAsked(text);
    run();
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,320px)_1fr]">
      <div className="space-y-4">
        <SectorPicker selectedId={sectorId} onSelect={changeSector} />
        <div className="rounded-xl border border-hero-fg/10 bg-hero-fg/[0.03] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-hero-fg/50">
            Datos de ejemplo — {sector.label}
          </p>
          <dl className="mt-4 space-y-3">
            {sector.kpis.map((kpi) => (
              <div key={kpi.label} className="flex items-center justify-between text-sm">
                <dt className="text-hero-fg/60">{kpi.label}</dt>
                <dd className="font-semibold text-hero-fg">{kpi.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {status !== "idle" && (
          <button
            type="button"
            onClick={() => {
              reset();
              setAsked(null);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-hero-fg/15 px-5 py-3 text-sm font-semibold text-hero-fg/80 transition-colors hover:bg-hero-fg/5"
          >
            <RotateCcw className="h-4 w-4" />
            Nueva pregunta
          </button>
        )}
      </div>

      <ResultShell>
        <div className="flex h-full flex-col">
          <div className="flex-1">
            <AnimatePresence mode="wait">
              {status === "idle" && (
                <EmptyState
                  icon={LineChart}
                  text="Pregúntale algo a los datos de ejemplo — o elige una de las sugerencias abajo — para ver cómo un agente genera el gráfico."
                />
              )}
              {status === "running" && (
                <motion.div
                  key="thinking"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex h-full min-h-[16rem] flex-col items-center justify-center gap-3"
                >
                  <Loader2 className="h-7 w-7 animate-spin text-primary" />
                  <p className="text-sm text-hero-fg/50">Generando el gráfico…</p>
                </motion.div>
              )}
              {status === "done" && (
                <motion.div key="chart" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="flex items-start gap-2.5 rounded-xl border border-hero-fg/10 bg-hero-bg/40 p-4">
                    <Bot className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <p className="text-sm text-hero-fg/70">
                      &ldquo;{asked}&rdquo; — aquí tienes <strong className="text-hero-fg">{sector.chartLabel.toLowerCase()}</strong> de {sector.label.toLowerCase()}:
                    </p>
                  </div>
                  <div className="mt-5 rounded-xl border border-hero-fg/10 bg-hero-bg/40 p-5">
                    <MiniBarChart values={sector.chartValues} labels={MONTH_LABELS} />
                  </div>
                  <DemoFooter delay={0.3} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-6 space-y-3 border-t border-hero-fg/10 pt-5">
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUERIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => ask(q)}
                  disabled={status === "running"}
                  className="rounded-full border border-hero-fg/10 px-3 py-1.5 text-xs text-hero-fg/60 transition-colors hover:bg-hero-fg/5 disabled:opacity-40"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (query.trim()) ask(query.trim());
              }}
              className="flex items-center gap-2"
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pregúntale a tus datos…"
                className="flex-1 rounded-lg border border-hero-fg/15 bg-transparent px-3 py-2 text-sm text-hero-fg placeholder:text-hero-fg/35 focus:border-primary/40 focus:outline-none"
              />
              <button
                type="submit"
                disabled={status === "running" || !query.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40"
                aria-label="Enviar pregunta"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </ResultShell>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Tab: Modelado de Datos                                              */
/* ------------------------------------------------------------------ */

const ModeladoTab = () => {
  const [sectorId, setSectorId] = React.useState(SECTORS[0].id);
  const sector = SECTORS.find((s) => s.id === sectorId) as SectorData;
  const { status, run, reset } = useStepRunner(1, 700, 400);

  const changeSector = (id: string) => {
    setSectorId(id);
    reset();
  };

  const rawFields = Array.from(new Set(sector.entities.flatMap((e) => e.fields)));

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,320px)_1fr]">
      <div className="space-y-4">
        <SectorPicker selectedId={sectorId} onSelect={changeSector} />
        <div className="rounded-xl border border-hero-fg/10 bg-hero-fg/[0.03] p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-hero-fg/50">
            Tabla plana sin modelar
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {rawFields.map((f) => (
              <span
                key={f}
                className="rounded-md border border-hero-fg/10 bg-hero-bg/40 px-2 py-1 font-mono text-[11px] text-hero-fg/60"
              >
                {f}
              </span>
            ))}
          </div>
        </div>
        {status === "idle" ? (
          <button
            type="button"
            onClick={run}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-4 w-4" />
            Modelar con IA
          </button>
        ) : (
          <button
            type="button"
            onClick={reset}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-hero-fg/15 px-5 py-3 text-sm font-semibold text-hero-fg/80 transition-colors hover:bg-hero-fg/5"
          >
            <RotateCcw className="h-4 w-4" />
            Probar otro sector
          </button>
        )}
      </div>

      <ResultShell>
        <AnimatePresence mode="wait">
          {status === "idle" && (
            <EmptyState
              icon={Network}
              text='Presiona "Modelar con IA" para ver cómo la tabla plana se organiza en un modelo de entidades.'
            />
          )}
          {status === "running" && (
            <motion.div
              key="modeling"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-full min-h-[20rem] flex-col items-center justify-center gap-3"
            >
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="text-sm text-hero-fg/50">Agrupando campos por entidad…</p>
            </motion.div>
          )}
          {status === "done" && (
            <motion.div key="model" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <p className="text-sm font-semibold text-hero-fg">
                Modelo sugerido — {sector.label}
              </p>
              <div className="mt-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                {sector.entities.map((entity, i) => (
                  <React.Fragment key={entity.name}>
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.15 }}
                      className="flex-1 rounded-xl border border-primary/20 bg-hero-bg/40 p-4"
                    >
                      <span className="text-sm font-semibold text-primary">{entity.name}</span>
                      <ul className="mt-2 space-y-1">
                        {entity.fields.map((f) => (
                          <li key={f} className="font-mono text-[11px] text-hero-fg/55">
                            {f}
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                    {i < sector.entities.length - 1 && (
                      <ArrowRight className="mx-auto h-4 w-4 shrink-0 rotate-90 text-hero-fg/25 sm:rotate-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
              <DemoFooter delay={sector.entities.length * 0.15 + 0.2} />
            </motion.div>
          )}
        </AnimatePresence>
      </ResultShell>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Tab: Automatización (Desarrollo de Soluciones Tecnológicas)         */
/* ------------------------------------------------------------------ */

const PIPELINE_NODES = [
  { label: "Evento / Trigger", icon: Zap },
  { label: "Extraer", icon: Database },
  { label: "Transformar", icon: ArrowRightLeft },
  { label: "Cargar", icon: Cloud },
  { label: "Notificar", icon: Send },
];

const AutomatizacionTab = () => {
  const { status, completed, run, reset } = useStepRunner(PIPELINE_NODES.length, 380, 400);

  return (
    <ResultShell>
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm text-hero-fg/60">
          Así se ven las automatizaciones y pipelines de datos que construimos a la medida de tu
          operación — sin intervención manual una vez configurados.
        </p>
        {status === "idle" ? (
          <button
            type="button"
            onClick={run}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
          >
            <Sparkles className="h-4 w-4" />
            Simular ejecución
          </button>
        ) : (
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-hero-fg/15 px-5 py-3 text-sm font-semibold text-hero-fg/80 transition-colors hover:bg-hero-fg/5"
          >
            <RotateCcw className="h-4 w-4" />
            Reiniciar
          </button>
        )}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-2">
        {PIPELINE_NODES.map((node, i) => {
          const isDone = i < completed || status === "done";
          const isActive = i === completed && status === "running";
          return (
            <React.Fragment key={node.label}>
              <div className="flex flex-col items-center gap-2">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                    isDone
                      ? "border-primary bg-primary/15 text-primary"
                      : isActive
                      ? "border-primary/60 text-primary"
                      : "border-hero-fg/10 text-hero-fg/25"
                  }`}
                >
                  {isActive ? <Loader2 className="h-5 w-5 animate-spin" /> : <node.icon className="h-5 w-5" />}
                </div>
                <span className={`text-xs ${isDone || isActive ? "text-hero-fg/70" : "text-hero-fg/25"}`}>
                  {node.label}
                </span>
              </div>
              {i < PIPELINE_NODES.length - 1 && (
                <div className={`h-px w-8 sm:w-12 ${isDone ? "bg-primary/40" : "bg-hero-fg/10"}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {status === "done" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto mt-8 max-w-md rounded-xl border border-hero-fg/10 bg-hero-bg/40 p-5 text-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
            <CheckCircle2 className="h-3 w-3" />
            Pipeline ejecutado en 2.4s
          </span>
          <p className="mt-3 text-sm text-hero-fg/60">
            12,480 registros sincronizados — 0 errores. Este mismo patrón sirve para sincronizar
            CRMs, ERPs, formularios o bases de datos entre sí.
          </p>
          <DemoFooter delay={0.2} />
        </motion.div>
      )}
    </ResultShell>
  );
};

/* ------------------------------------------------------------------ */
/* Tab: Infraestructura (IaC)                                          */
/* ------------------------------------------------------------------ */

const IAC_SNIPPET = `resource "servidor_app" {
  tipo     = "cloud"
  cpu      = 4
  memoria  = "16GB"
}

resource "base_datos" {
  motor    = "postgresql"
  respaldo = "diario"
}

resource "red_segura" {
  vpn      = true
  firewall = "activo"
}`;

const DEPLOY_LOG = [
  "Creando servidor_app…",
  "Configurando base_datos…",
  "Aplicando red_segura…",
  "Infraestructura desplegada",
];

const InfraestructuraTab = () => {
  const { status, completed, run, reset } = useStepRunner(DEPLOY_LOG.length, 450, 350);

  return (
    <ResultShell>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-hero-fg/50">
            Infraestructura como código
          </p>
          <pre className="mt-3 overflow-x-auto rounded-xl border border-hero-fg/10 bg-hero-bg/60 p-4 font-mono text-[11px] leading-relaxed text-hero-fg/70">
            {IAC_SNIPPET}
          </pre>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {["Terraform", "AWS", "Azure", "Google Cloud", "Docker"].map((tech) => (
              <span
                key={tech}
                className="rounded-full border border-hero-fg/10 px-2.5 py-1 text-[11px] text-hero-fg/45"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-hero-fg/50">
            Terminal de despliegue
          </p>
          <div className="mt-3 min-h-[10rem] rounded-xl border border-hero-fg/10 bg-hero-bg/60 p-4 font-mono text-xs">
            {status === "idle" && <p className="text-hero-fg/30">$ Esperando despliegue…</p>}
            {status !== "idle" &&
              DEPLOY_LOG.map((line, i) => {
                const isDone = i < completed || status === "done";
                const isActive = i === completed && status === "running";
                if (!isDone && !isActive) return null;
                return (
                  <p key={line} className="flex items-center gap-2 py-0.5 text-hero-fg/65">
                    {isActive ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-primary" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-primary" />
                    )}
                    {line}
                  </p>
                );
              })}
          </div>

          {status === "idle" ? (
            <button
              type="button"
              onClick={run}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" />
              Desplegar infraestructura
            </button>
          ) : (
            <button
              type="button"
              onClick={reset}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-hero-fg/15 px-5 py-3 text-sm font-semibold text-hero-fg/80 transition-colors hover:bg-hero-fg/5"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar
            </button>
          )}

          {status === "done" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 flex items-center justify-center gap-4 rounded-xl border border-hero-fg/10 bg-hero-bg/40 p-4"
            >
              <Server className="h-5 w-5 text-primary" />
              <Database className="h-5 w-5 text-primary" />
              <ShieldCheck className="h-5 w-5 text-primary" />
            </motion.div>
          )}
        </div>
      </div>
      {status === "done" && <DemoFooter delay={0.2} />}
    </ResultShell>
  );
};

/* ------------------------------------------------------------------ */
/* Tab: Consultoría (accordion de temas)                               */
/* ------------------------------------------------------------------ */

const CONSULTING_TOPICS = [
  {
    title: "Controles y aseguramiento empresarial",
    description:
      "Diseño e implementación de controles internos que reducen riesgos operativos y protegen la información crítica del negocio.",
  },
  {
    title: "Evaluación de desempeño y auditorías",
    description:
      "Diagnósticos objetivos de procesos, sistemas y equipos para identificar brechas y oportunidades de mejora medibles.",
  },
  {
    title: "Evaluación y gestión de riesgos",
    description:
      "Identificación, priorización y plan de mitigación de riesgos tecnológicos, operativos y de continuidad del negocio.",
  },
  {
    title: "Arquitectura empresarial",
    description:
      "Alineación entre estrategia, procesos, datos y tecnología para que cada inversión en TI tenga un propósito claro.",
  },
  {
    title: "Testing y calidad de software",
    description:
      "Estrategias de pruebas funcionales, de carga y de seguridad antes de que un problema llegue a producción.",
  },
  {
    title: "Preparación e implementación de normas ISO",
    description:
      "Acompañamiento en la adopción de estándares internacionales (calidad, seguridad de la información, continuidad).",
  },
];

const AccordionList = ({
  items,
  renderExtra,
}: {
  items: { title: string; description: string; badge?: string }[];
  renderExtra?: (index: number) => React.ReactNode;
}) => {
  const [openIndex, setOpenIndex] = React.useState<number | null>(0);

  return (
    <div className="space-y-2.5">
      {items.map((item, i) => {
        const isOpen = openIndex === i;
        return (
          <div key={item.title} className="overflow-hidden rounded-xl border border-hero-fg/10 bg-hero-bg/40">
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : i)}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <span className="flex items-center gap-3">
                {item.badge && (
                  <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                    {item.badge}
                  </span>
                )}
                <span className="text-sm font-semibold text-hero-fg">{item.title}</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-hero-fg/40 transition-transform ${isOpen ? "rotate-180" : ""}`}
              />
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                >
                  <div className="px-5 pb-4 text-sm leading-relaxed text-hero-fg/60">
                    {item.description}
                    {renderExtra?.(i)}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
};

const ConsultoriaTab = () => (
  <ResultShell>
    <p className="text-sm text-hero-fg/60">
      Estos son algunos de los temas esenciales en los que acompañamos a nuestros clientes —
      explóralos para ver de qué se trata cada uno.
    </p>
    <div className="mt-5">
      <AccordionList items={CONSULTING_TOPICS} />
    </div>
  </ResultShell>
);

/* ------------------------------------------------------------------ */
/* Tab: Capacitaciones (sílabo)                                        */
/* ------------------------------------------------------------------ */

const SYLLABUS = [
  {
    title: "Fundamentos de datos y herramientas",
    badge: "2 semanas",
    description: "SQL, Python y buenas prácticas para trabajar con datos de forma confiable.",
  },
  {
    title: "Estadística y analítica aplicada",
    badge: "2 semanas",
    description: "Interpretación de métricas de negocio y visualización efectiva de resultados.",
  },
  {
    title: "Machine learning práctico",
    badge: "3 semanas",
    description: "Modelos predictivos aplicados a casos reales del sector del equipo participante.",
  },
  {
    title: "IA generativa y agentes",
    badge: "2 semanas",
    description: "Cómo diseñar y desplegar agentes de IA útiles para tareas específicas del negocio.",
  },
  {
    title: "Proyecto final con datos del negocio",
    badge: "2 semanas",
    description: "El equipo aplica lo aprendido sobre un problema real de su propia operación.",
  },
];

const CapacitacionesTab = () => (
  <ResultShell>
    <p className="text-sm text-hero-fg/60">
      Ejemplo de programa: <strong className="text-hero-fg">Fundamentos de Datos e IA Aplicada</strong> —
      el contenido se adapta al nivel y al sector de tu equipo.
    </p>
    <div className="mt-5">
      <AccordionList items={SYLLABUS} />
    </div>
  </ResultShell>
);

/* ------------------------------------------------------------------ */
/* Shared footer CTA shown at the end of a completed demo              */
/* ------------------------------------------------------------------ */

const DemoFooter = ({ delay = 0 }: { delay?: number }) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ delay }}
    className="mt-6 flex flex-col items-center gap-3 border-t border-hero-fg/10 pt-6 text-center sm:flex-row sm:justify-between sm:text-left"
  >
    <p className="text-xs text-hero-fg/40">
      Esta es una simulación con datos de ejemplo. Con tus datos reales, el análisis es más
      profundo y específico.
    </p>
    <a
      href="#contacto"
      className="shrink-0 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
    >
      Quiero esto con mis datos
    </a>
  </motion.div>
);

/* ------------------------------------------------------------------ */
/* Main section: tab bar + active panel                                */
/* ------------------------------------------------------------------ */

const TABS = [
  { id: "ia", label: "IA y Agentes", icon: Bot, Component: IaTab },
  { id: "bigdata", label: "Big Data", icon: Layers, Component: BigDataTab },
  { id: "analitica", label: "Análisis de Datos", icon: LineChart, Component: AnaliticaTab },
  { id: "modelado", label: "Modelado de Datos", icon: Network, Component: ModeladoTab },
  { id: "automatizacion", label: "Automatización", icon: Workflow, Component: AutomatizacionTab },
  { id: "infraestructura", label: "Infraestructura", icon: Cloud, Component: InfraestructuraTab },
  { id: "consultoria", label: "Consultoría", icon: ShieldCheck, Component: ConsultoriaTab },
  { id: "capacitaciones", label: "Capacitaciones", icon: GraduationCap, Component: CapacitacionesTab },
] as const;

const ServiceDemosSection = () => {
  const [activeTab, setActiveTab] = React.useState<(typeof TABS)[number]["id"]>("ia");
  const ActivePanel = TABS.find((t) => t.id === activeTab)?.Component ?? IaTab;

  React.useEffect(() => {
    const handler = (event: Event) => {
      const tabId = (event as CustomEvent<string>).detail;
      if (TABS.some((t) => t.id === tabId)) {
        setActiveTab(tabId as (typeof TABS)[number]["id"]);
      }
    };
    window.addEventListener(DEMO_TAB_EVENT, handler);
    return () => window.removeEventListener(DEMO_TAB_EVENT, handler);
  }, []);

  return (
    <section id="demos" className="theme-navy relative scroll-mt-24 overflow-hidden bg-gradient-navy-brand py-24 sm:py-32">
      <ParticleCanvas dotColor="rgba(240, 169, 60, 0.9)" lineColor="rgba(240, 169, 60, 0.3)" />
      <div className="relative z-10 mx-auto max-w-6xl px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-2xl text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm font-medium text-primary">
            <Bot className="h-4 w-4" />
            Demos interactivas
          </span>
          <h2 className="mt-5 text-3xl font-bold tracking-tight text-hero-fg sm:text-4xl">
            Mira cada servicio en acción
          </h2>
          <p className="mt-4 text-hero-fg/70">
            Datos de ejemplo de sectores como banca, seguros, defensa y seguridad, medio
            ambiente, salud y gobierno — para que veas el tipo de trabajo, no solo la promesa.
          </p>
        </motion.div>

        <div className="mt-12 flex flex-wrap justify-center gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-hero-fg/10 bg-hero-fg/[0.03] text-hero-fg/60 hover:bg-hero-fg/[0.06]"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <ActivePanel />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};

export default ServiceDemosSection;
