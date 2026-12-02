"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Code2,
  MessageSquare,
  Database,
  ServerCog,
  GraduationCap,
  BarChart3,
  Bot,
  Network,
  ArrowRight,
} from "lucide-react";
import { selectDemoTab } from "@/lib/demo-tab-events";
import ParticleCanvas from "@/components/ui/particle-canvas";

const SERVICES = [
  {
    icon: Code2,
    title: "Desarrollo de Soluciones Tecnológicas",
    description:
      "Soluciones de software personalizadas para necesidades específicas de tu negocio y potenciarlo.",
    tabId: "automatizacion",
  },
  {
    icon: Bot,
    title: "Inteligencia Artificial y Agentes",
    description:
      "Agentes de IA que analizan tus datos, detectan oportunidades y automatizan tareas para que tu equipo se concentre en decidir, no en buscar información.",
    tabId: "ia",
  },
  {
    icon: Network,
    title: "Modelado de Datos",
    description:
      "Diseñamos la arquitectura y los modelos que organizan la información de tu negocio, la base para cualquier análisis o solución de IA confiable.",
    tabId: "modelado",
  },
  {
    icon: MessageSquare,
    title: "Consultoría",
    description:
      "Asesoría experta para determinar tus necesidades de software y opciones modernas para satisfacerlas.",
    tabId: "consultoria",
  },
  {
    icon: Database,
    title: "Big Data",
    description:
      "Convertir tus datos en valor para obtener ventaja competitiva y beneficios tangibles como el ahorro de tiempo, dinero y recursos.",
    tabId: "bigdata",
  },
  {
    icon: BarChart3,
    title: "Análisis de Datos",
    description:
      "Analítica avanzada y dashboards que resuelven preguntas de negocio concretas para maximizar la estrategia en la toma de decisiones.",
    tabId: "analitica",
  },
  {
    icon: ServerCog,
    title: "Administración y Soporte de Infraestructura",
    description:
      "Solucionamos problemas de hardware y software en equipos y activos de información, garantizando la disponibilidad de la infraestructura de TI para tu negocio.",
    tabId: "infraestructura",
  },
  {
    icon: GraduationCap,
    title: "Capacitaciones",
    description:
      "Mejora tus habilidades o las de tu equipo, para obtener una mayor eficiencia en las tareas y competitividad en los negocios.",
    tabId: "capacitaciones",
  },
];

const container = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1 } },
};

const item = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" as const } },
};

const ServicesSection = () => {
  const goToDemo = (tabId: string) => {
    selectDemoTab(tabId);
  };

  return (
    <section id="servicios" className="theme-yellow relative scroll-mt-24 overflow-hidden bg-gradient-yellow-brand py-24 sm:py-32">
      <ParticleCanvas dotColor="rgba(240, 169, 60, 0.9)" lineColor="rgba(30, 41, 59, 0.35)" />
      <div className="relative z-10 mx-auto max-w-6xl px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-2xl text-center"
        >
          <span className="text-sm font-semibold text-primary">Nuestros servicios</span>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Te ayudamos en todo lo que necesites
          </h2>
          <p className="mt-4 text-muted-foreground">
            Diseñamos y creamos proyectos tecnológicos innovadores y vanguardistas, adaptables
            y escalables para cualquier compañía, sin importar su tamaño.
          </p>
          <p className="mt-2 text-sm text-primary/80">
            Haz clic en cualquier servicio para ver su demo interactiva ↓
          </p>
        </motion.div>

        <motion.div
          variants={container}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="mt-16 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {SERVICES.map((service, index) => (
            <motion.button
              key={service.title}
              type="button"
              variants={item}
              onClick={() => goToDemo(service.tabId)}
              whileHover={{ y: -6 }}
              whileTap={{ y: -2, scale: 0.99 }}
              className="group relative w-full overflow-hidden rounded-3xl border border-border/80 bg-card p-7 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_1px_2px_rgba(15,23,42,0.04),0_18px_36px_-22px_rgba(15,23,42,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_1px_2px_rgba(15,23,42,0.04),0_28px_48px_-20px_rgba(15,23,42,0.55)]"
            >
              {/* decorative index numeral */}
              <span className="pointer-events-none absolute -right-1 -top-3 select-none text-6xl font-black tracking-tighter text-foreground/[0.05]">
                {String(index + 1).padStart(2, "0")}
              </span>

              {/* subtle depth layers */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-primary/[0.08] via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
              <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-primary/[0.08] blur-2xl transition-opacity duration-300 group-hover:opacity-150" />
              <div className="absolute inset-x-0 bottom-0 h-[3px] origin-left scale-x-0 bg-gradient-to-r from-primary to-primary/30 transition-transform duration-300 group-hover:scale-x-100" />

              <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-primary/15 bg-gradient-to-br from-primary/20 to-primary/5 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4)] transition-transform duration-300 group-hover:scale-110">
                <service.icon className="h-5 w-5 text-primary" />
              </div>
              <h3 className="relative mt-5 text-base font-semibold text-foreground">
                {service.title}
              </h3>
              <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">
                {service.description}
              </p>
              <span className="relative mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary opacity-0 transition-opacity group-hover:opacity-100">
                Ver demo interactiva
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </motion.button>
          ))}
        </motion.div>
      </div>
    </section>
  );
};

export default ServicesSection;
