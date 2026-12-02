"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  PhoneCall,
  CalendarCheck,
  Lightbulb,
  Rocket,
  ClipboardCheck,
  Settings2,
  Trophy,
  Handshake,
  MessageCircleQuestion,
} from "lucide-react";
import ParticleCanvas from "@/components/ui/particle-canvas";
import ProcessBot from "@/components/ui/process-bot";
import { askProcessBot } from "@/lib/process-bot-events";

const STEPS = [
  {
    icon: PhoneCall,
    title: "Recibimos tu contacto",
    question: "¿Qué pasa cuando los contacto por primera vez?",
  },
  {
    icon: CalendarCheck,
    title: "Primera reunión",
    question: "¿De qué hablamos en la primera reunión?",
  },
  {
    icon: Lightbulb,
    title: "Propuesta innovadora",
    question: "¿Qué incluye la propuesta que me entregan?",
  },
  {
    icon: Rocket,
    title: "Inicio del desarrollo",
    question: "¿Cómo arranca el desarrollo del proyecto?",
  },
  {
    icon: ClipboardCheck,
    title: "Acompañamiento del proceso",
    question: "¿Cómo hacen seguimiento durante el proyecto?",
  },
  {
    icon: Settings2,
    title: "¿Y si hay que ajustar algo?",
    question: "¿Qué pasa si necesito cambiar algo a mitad de camino?",
  },
  {
    icon: Trophy,
    title: "¡Gran final!",
    question: "¿Qué me entregan al final del proyecto?",
  },
];

const ProcessSection = () => {
  return (
    <section id="proceso" className="theme-yellow relative scroll-mt-24 overflow-hidden bg-gradient-yellow-brand py-24 sm:py-32">
      <ParticleCanvas dotColor="rgba(240, 169, 60, 0.9)" lineColor="rgba(30, 41, 59, 0.35)" />
      <div className="relative z-10 mx-auto max-w-6xl px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-2xl text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Handshake className="h-6 w-6 text-primary" />
          </div>
          <span className="mt-4 block text-sm font-semibold text-primary">Cómo trabajamos</span>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            Paso a paso, así construimos tu proyecto
          </h2>
          <p className="mt-4 text-muted-foreground">
            De la primera llamada a la entrega final. Elige un paso o pregúntale directamente a
            nuestro asistente cómo trabajamos.
          </p>
        </motion.div>

        <div className="mt-16 grid gap-6 lg:grid-cols-[300px_1fr] lg:items-stretch">
          {/* Compact clickable guide — feeds questions straight into the bot */}
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col gap-2 rounded-3xl border border-border/80 bg-card p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_1px_2px_rgba(15,23,42,0.04),0_18px_36px_-22px_rgba(15,23,42,0.45)]"
          >
            <p className="flex items-center gap-1.5 px-2 pb-1 pt-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <MessageCircleQuestion className="h-3.5 w-3.5 text-primary" />
              Toca un paso para preguntarle al bot
            </p>
            {STEPS.map((step, index) => (
              <button
                key={step.title}
                type="button"
                onClick={() => askProcessBot(step.question)}
                className="group flex items-center gap-3 rounded-2xl border border-transparent px-2 py-2.5 text-left transition-colors hover:border-primary/30 hover:bg-primary/5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-gradient-to-br from-primary/15 to-primary/5 text-xs font-bold text-primary">
                  {index + 1}
                </span>
                <span className="flex-1 text-sm font-medium text-foreground">{step.title}</span>
                <step.icon className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
              </button>
            ))}
          </motion.div>

          {/* The bot is the main event now */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <ProcessBot />
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default ProcessSection;
