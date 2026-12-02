"use client";

import React from "react";
import { motion, type Variants } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import ParticleCanvas from "@/components/ui/particle-canvas";

const Hero = () => {
  const fadeUpVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: { delay: i * 0.15 + 0.2, duration: 0.7, ease: "easeOut" },
    }),
  };

  return (
    <section className="relative flex min-h-screen w-full items-center overflow-hidden bg-gradient-navy-brand pt-16">
      <ParticleCanvas dotColor="rgba(240, 169, 60, 0.9)" lineColor="rgba(240, 169, 60, 0.3)" />

      <div className="relative z-10 mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-2xl">
          <motion.div
            custom={0}
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 backdrop-blur-sm"
          >
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-sm font-medium text-hero-fg/90">
              Innovación tecnológica y científica
            </span>
          </motion.div>

          <motion.h1
            custom={1}
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            className="mt-6 text-4xl font-bold tracking-tight text-hero-fg sm:text-6xl"
          >
            Diseñamos proyectos tecnológicos que hacen evolucionar tu negocio
          </motion.h1>

          <motion.p
            custom={2}
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            className="mt-6 max-w-xl text-lg text-hero-fg/70"
          >
            Soluciones innovadoras y escalables para pequeñas, medianas y grandes empresas.
            No busques más — estamos aquí para ayudarte.
          </motion.p>

          <motion.div
            custom={3}
            variants={fadeUpVariants}
            initial="hidden"
            animate="visible"
            className="mt-10 flex flex-col gap-3 sm:flex-row"
          >
            <a
              href="#contacto"
              className="flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Contáctanos
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#servicios"
              className="flex items-center justify-center gap-2 rounded-lg border border-hero-fg/20 px-6 py-3 text-sm font-semibold text-hero-fg transition-colors hover:bg-hero-fg/10"
            >
              Ver servicios
            </a>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
