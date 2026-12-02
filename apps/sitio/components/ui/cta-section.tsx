"use client";

import { motion } from "framer-motion";
import { ArrowRight, MessageCircle } from "lucide-react";
import ParticleCanvas from "@/components/ui/particle-canvas";

const CtaSection = () => {
  return (
    <section id="contacto" className="theme-navy relative scroll-mt-24 overflow-hidden bg-gradient-navy-brand py-24 sm:py-32">
      <ParticleCanvas dotColor="rgba(240, 169, 60, 0.9)" lineColor="rgba(240, 169, 60, 0.3)" />
      <div className="relative z-10 mx-auto max-w-4xl px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.6 }}
          className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-b from-primary/10 to-transparent px-8 py-16 text-center sm:px-16"
        >
          <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            ¿Listo para evolucionar tu negocio?
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Cuéntanos qué necesitas y te contactamos para agendar la primera charla —
            sin compromiso.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {/* TODO: reemplaza con tu correo y número de WhatsApp reales */}
            <a
              href="mailto:contacto@yellowdata.com"
              className="flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              Escríbenos
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="https://wa.me/57000000000"
              className="flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

export default CtaSection;
