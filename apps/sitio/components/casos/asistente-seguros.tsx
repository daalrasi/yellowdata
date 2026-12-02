"use client";

import Link from "next/link";
import React from "react";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Sparkles,
  Search,
  Download,
  Eraser,
  Copy,
  Layers,
  ShieldCheck,
  Link2,
  FlaskConical,
} from "lucide-react";
import ParticleCanvas from "@/components/ui/particle-canvas";
import AgenticFlow from "@/components/casos/agentic-flow";

const fadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" as const } },
};

const STATS = [
  { value: "166", label: "URLs del sitemap analizadas" },
  { value: "86", label: "páginas descargadas, 0 fallidas" },
  { value: "79", label: "documentos limpios con metadatos" },
  { value: "413", label: "fragmentos listos para RAG" },
  { value: "≈36 000", label: "tokens de conocimiento" },
  { value: "359", label: "pruebas automáticas en verde" },
];

const STAGES = [
  {
    icon: Search,
    name: "Descubrir",
    layer: "robots.txt + sitemap",
    text: "166 URLs; 86 dentro del alcance (personas y canales), 79 fuera de alcance y 1 bloqueada por robots.txt.",
  },
  {
    icon: Download,
    name: "Extraer",
    layer: "Bronze",
    text: "HTML crudo con fecha y hash, 1,5 s entre peticiones y User-Agent identificado. Reanudable.",
  },
  {
    icon: Eraser,
    name: "Limpiar",
    layer: "Silver",
    text: "Solo el contenido editorial: se quitan menús, banners y el pie que se repite en todas las páginas.",
  },
  {
    icon: Copy,
    name: "Deduplicar",
    layer: "hash del texto",
    text: "Páginas idénticas se descartan antes de detectar texto repetido, para no borrar contenido real.",
  },
  {
    icon: Layers,
    name: "Enriquecer",
    layer: "Gold",
    text: "Markdown con URL, título, sección, fecha de captura y hash; corpus.jsonl y fragmentos para búsqueda.",
  },
];

const PRINCIPLES = [
  {
    icon: Link2,
    title: "Cada respuesta cita su fuente",
    text: "El asistente responde con la URL de la página oficial de donde sale el dato, y dice que no sabe cuando la información no está.",
  },
  {
    icon: ShieldCheck,
    title: "Solo información pública",
    text: "Respeta robots.txt, no entra a zonas con login y no usa datos personales (Ley 1581). El contenido extraído no se redistribuye.",
  },
  {
    icon: FlaskConical,
    title: "Medido, no supuesto",
    text: "Un banco de 24 preguntas —incluidas trampas y preguntas fuera de alcance— compara versiones de prompt y modelos.",
  },
];

/** Diagrama de arquitectura del producto (front + dos APIs + dos módulos). */
const ArchitectureDiagram = () => {
  const ink = "var(--foreground)";
  const muted = "var(--muted-foreground)";
  const line = "color-mix(in oklch, var(--foreground) 45%, transparent)";
  const accent = "var(--primary)";
  const card = "var(--card)";
  const box = (x: number, y: number, w: number, h: number, main = false) => (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={10}
      fill={main ? "color-mix(in oklch, var(--primary) 18%, var(--card))" : card}
      stroke={main ? accent : line}
      strokeWidth={main ? 2 : 1.25}
    />
  );
  return (
    <svg viewBox="0 0 760 560" role="img" aria-label="Arquitectura: un front web y dos APIs con un módulo cada una" className="h-auto w-full" fontSize="13">
      <defs>
        <marker id="yd-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill={line} />
        </marker>
      </defs>
      <g fill="none" stroke={line} strokeWidth={1.25}>
        <path d="M380 82V102H194V122" markerEnd="url(#yd-arrow)" />
        <path d="M380 102H566V122" markerEnd="url(#yd-arrow)" />
        <path d="M194 178V206" markerEnd="url(#yd-arrow)" />
        <path d="M566 178V206" markerEnd="url(#yd-arrow)" />
        <path d="M350 266H410" strokeDasharray="4 4" markerStart="url(#yd-arrow)" markerEnd="url(#yd-arrow)" />
      </g>
      {box(230, 26, 300, 56, true)}
      <text x={244} y={50} fontWeight={600} fill={ink}>Front web</text>
      <text x={244} y={68} fontSize={11.5} fill={muted}>Chat del cliente · consola del asesor</text>
      {box(40, 122, 308, 56)}
      <text x={54} y={146} fontWeight={600} fill={ink}>API del asistente (FastAPI + Pydantic)</text>
      <text x={54} y={164} fontSize={11.5} fill={muted}>/preguntas · /resumen · /faq · /pipeline</text>
      {box(412, 122, 308, 56)}
      <text x={426} y={146} fontWeight={600} fill={ink}>API del recomendador (FastAPI)</text>
      <text x={426} y={164} fontSize={11.5} fill={muted}>/recomendaciones · /salud</text>
      <rect x={24} y={206} width={340} height={232} rx={12} fill="color-mix(in oklch, var(--foreground) 4%, transparent)" stroke={line} strokeWidth={1} />
      <text x={40} y={228} fontWeight={600} fill={ink}>Módulo de conocimiento</text>
      <rect x={396} y={206} width={340} height={232} rx={12} fill="color-mix(in oklch, var(--foreground) 4%, transparent)" stroke={line} strokeWidth={1} />
      <text x={412} y={228} fontWeight={600} fill={ink}>Módulo de recomendación</text>
      {box(40, 238, 308, 56)}
      <text x={54} y={262} fontWeight={600} fill={ink}>Base de conocimiento (hecho)</text>
      <text x={54} y={280} fontSize={11.5} fill={muted}>Scraping Medallion + Q&amp;A con fuentes</text>
      {box(40, 302, 308, 56)}
      <text x={54} y={326} fontWeight={600} fill={ink}>Clasificador de intención</text>
      <text x={54} y={344} fontSize={11.5} fill={muted}>Pregunta → sección o fuera de alcance</text>
      {box(40, 366, 308, 56)}
      <text x={54} y={390} fontWeight={600} fill={ink}>RAG con embeddings</text>
      <text x={54} y={408} fontSize={11.5} fill={muted}>e5-small sobre los fragmentos Gold</text>
      {box(412, 238, 308, 56)}
      <text x={426} y={262} fontWeight={600} fill={ink}>Recomendador top-5</text>
      <text x={426} y={280} fontSize={11.5} fill={muted}>e5-small + LightGBM · con razón legible</text>
      {box(412, 302, 308, 56)}
      <text x={426} y={326} fontWeight={600} fill={ink}>Contrato de datos</text>
      <text x={426} y={344} fontSize={11.5} fill={muted}>Datos sintéticos; luego reales anonimizados</text>
      {box(412, 366, 308, 56)}
      <text x={426} y={390} fontWeight={600} fill={ink}>Auditoría de sesgo y MLflow</text>
      <text x={426} y={408} fontSize={11.5} fill={muted}>Equidad por segmento y trazabilidad</text>
      <rect x={24} y={456} width={712} height={40} rx={10} fill="none" stroke={line} strokeWidth={1.25} />
      <text x={380} y={480} textAnchor="middle" fill={ink}>
        Gobernanza común: MVC · uv · pytest · Docker · CI · spec · AGENTS.md · Kanban
      </text>
      <text x={24} y={530} fontSize={11.5} fill={muted}>
        Punteada: cada producto recomendado enlaza a su página oficial del corpus, que el asistente cita.
      </text>
    </svg>
  );
};

const SectionTitle = ({ kicker, title, text }: { kicker: string; title: string; text?: string }) => (
  <motion.div
    variants={fadeUp}
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 0.4 }}
    className="mx-auto max-w-2xl text-center"
  >
    <span className="text-sm font-semibold text-primary">{kicker}</span>
    <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">{title}</h2>
    {text && <p className="mt-4 text-muted-foreground">{text}</p>}
  </motion.div>
);

const AsistenteSegurosCase = () => {
  return (
    <>
      {/* Hero */}
      <section className="theme-navy relative overflow-hidden bg-gradient-navy-brand">
        <ParticleCanvas dotColor="rgba(240, 169, 60, 0.9)" lineColor="rgba(240, 169, 60, 0.3)" />
        <div className="relative z-10 mx-auto max-w-6xl px-6 py-24 sm:py-28">
          <motion.div variants={fadeUp} initial="hidden" animate="visible" className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm font-medium text-foreground/90">
              <Sparkles className="h-4 w-4 text-primary" />
              Caso · IA generativa aplicada a seguros
            </span>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-foreground sm:text-6xl">
              Un asistente que responde con la fuente oficial
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
              Convertimos la información pública de una aseguradora en una base de conocimiento
              trazable y en un asistente que responde preguntas de clientes citando la página de
              origen. El mismo producto suma un recomendador de seguros.
            </p>
            <p className="mt-4 max-w-2xl text-sm text-muted-foreground">
              Proyecto académico de la Maestría en Inteligencia Artificial (Universidad Autónoma de
              Occidente), construido con la información pública de Seguros Bolívar. No es un producto
              oficial de la compañía ni está afiliado a ella.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/casos/asistente-seguros/chat"
                className="flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                Conocer a Yelo, el robot guía
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="#agentes"
                className="rounded-lg border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                Ver los agentes en vivo
              </Link>
            </div>
          </motion.div>
          <motion.dl
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ staggerChildren: 0.08 }}
            className="mt-14 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6"
          >
            {STATS.map((s) => (
              <motion.div key={s.label} variants={fadeUp} className="rounded-2xl border border-border bg-card/60 p-4">
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-2xl font-bold text-primary">{s.value}</dd>
                <dd className="mt-1 text-xs leading-snug text-muted-foreground">{s.label}</dd>
              </motion.div>
            ))}
          </motion.dl>
        </div>
      </section>

      {/* Problema y solución */}
      <section className="theme-yellow relative overflow-hidden bg-gradient-yellow-brand py-24">
        <div className="relative z-10 mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-2">
          <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}>
            <span className="text-sm font-semibold text-primary">El problema</span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground">
              La información existe, pero está dispersa
            </h2>
            <p className="mt-4 text-muted-foreground">
              Coberturas, requisitos y canales de atención están repartidos en decenas de páginas
              con menús y textos repetidos. Responder una duda concreta obliga a navegar mucho, y
              no siempre se sabe de qué página salió el dato.
            </p>
          </motion.div>
          <motion.div variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true }}>
            <span className="text-sm font-semibold text-primary">La solución</span>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground">
              Un corpus limpio y un asistente que cita
            </h2>
            <p className="mt-4 text-muted-foreground">
              Un pipeline de scraping ético convierte el sitio en un corpus con metadatos, y un
              asistente con LangChain responde, resume y genera preguntas frecuentes indicando la
              URL de origen. Funciona con Claude por API o con un modelo local en la máquina del
              cliente.
            </p>
          </motion.div>
        </div>
        <div className="relative z-10 mx-auto mt-14 grid max-w-6xl gap-6 px-6 md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <motion.div
              key={p.title}
              variants={fadeUp}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              className="rounded-3xl border border-border/80 bg-card p-7"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/15 bg-primary/15">
                <p.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="mt-4 font-semibold text-foreground">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.text}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Pipeline */}
      <section className="bg-background py-24">
        <div className="mx-auto max-w-6xl px-6">
          <SectionTitle
            kicker="Cómo funciona"
            title="Cinco etapas, cada una con su evidencia"
            text="Arquitectura Medallion: Bronze guarda lo descargado tal cual, Silver lo limpia y Gold lo deja listo para el asistente. Se puede reprocesar sin volver a la web."
          />
          <ol className="mt-14 grid gap-4 md:grid-cols-5">
            {STAGES.map((s, i) => (
              <motion.li
                key={s.name}
                variants={fadeUp}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="relative rounded-2xl border border-border bg-card p-5"
              >
                <span className="text-xs font-semibold text-muted-foreground">0{i + 1}</span>
                <s.icon className="mt-2 h-5 w-5 text-primary" />
                <h3 className="mt-3 font-semibold text-foreground">{s.name}</h3>
                <p className="text-xs font-medium text-primary">{s.layer}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </motion.li>
            ))}
          </ol>
          <motion.figure
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="mt-12 overflow-hidden rounded-3xl border border-border bg-card p-3 shadow-[0_28px_48px_-24px_rgba(15,23,42,0.45)]"
          >
            <Image
              src="/casos/asistente-pipeline.png"
              alt="Pestaña del pipeline en la aplicación: métricas de descubrir y extraer"
              width={1494}
              height={682}
              className="h-auto w-full rounded-2xl"
            />
            <figcaption className="px-3 pb-2 pt-3 text-sm text-muted-foreground">
              La aplicación muestra cada etapa con sus métricas y permite reprocesar en vivo.
            </figcaption>
          </motion.figure>
        </div>
      </section>

      {/* Arquitectura */}
      <section className="theme-yellow relative overflow-hidden bg-gradient-yellow-brand py-24">
        <div className="relative z-10 mx-auto max-w-5xl px-6">
          <SectionTitle
            kicker="Arquitectura"
            title="Un front, dos servicios de IA"
            text="El cliente y el asesor usan un solo front web. Detrás, cada módulo es una API con FastAPI y Pydantic, que valida cada petición y rechaza datos no permitidos."
          />
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="mt-12 rounded-3xl border border-border bg-card p-4 sm:p-8"
          >
            <ArchitectureDiagram />
          </motion.div>
        </div>
      </section>

      {/* Agéntico */}
      <section id="agentes" className="theme-navy relative scroll-mt-16 overflow-hidden bg-gradient-navy-brand py-24">
        <div className="relative z-10 mx-auto max-w-5xl px-6">
          <SectionTitle
            kicker="Cómo lo construimos"
            title="Desarrollo con agentes de IA, con barandas"
            text="Un agente líder escribe el código contra una especificación y delega en subagentes especializados; reglas, pruebas y una revisión con IA lo verifican en cada commit, y una persona aprueba antes de publicar. Cuando el equipo trabaja, este panel se actualiza en vivo."
          />
          <motion.div
            variants={fadeUp}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="mt-12"
          >
            <AgenticFlow />
          </motion.div>
        </div>
      </section>

      {/* Servicio */}
      <section className="bg-background py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <SectionTitle
            kicker="Para tu empresa"
            title="Asistentes de conocimiento con IA"
            text="Llevamos este mismo enfoque a tu sitio, tus manuales o tus documentos internos: base de conocimiento trazable, respuestas con fuente, evaluación con preguntas reales y despliegue en tu nube o en tus servidores."
          />
          <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/#contacto"
              className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Hablemos de tu caso
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/#servicios"
              className="rounded-lg border border-border px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              Ver todos los servicios
            </Link>
          </div>
        </div>
      </section>
    </>
  );
};

export default AsistenteSegurosCase;
