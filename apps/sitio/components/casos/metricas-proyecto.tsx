"use client";

import React from "react";
import type { MetricasProyecto } from "@/app/api/proyecto/route";

/**
 * Tarjetas «Proyecto en números» del panel de /casos, con el mismo estilo de las tarjetas de los
 * subagentes. Lee /api/proyecto (GitHub en vivo, en caché 10 min) al abrir y cada 5 minutos.
 */

const AZUL = "#9cc3ff";
const VERDE = "#7fd1ae";
const LILA = "#c4b5fd";
const AMBAR = "#f0a93c";

const n = (v: number | null | undefined) => (typeof v === "number" ? v.toLocaleString("es-CO") : "—");

const Tarjeta = ({ valor, titulo, detalle, color }: { valor: string; titulo: string; detalle: string; color: string }) => (
  <div className="rounded-md border px-2 py-2.5 text-center" style={{ borderColor: `${color}66` }}>
    <p className="text-xl font-semibold sm:text-2xl" style={{ color }}>
      {valor}
    </p>
    <p className="font-semibold text-[#d6dbe4]">{titulo}</p>
    <p className="text-[#d6dbe4]/60">{detalle}</p>
  </div>
);

export default function MetricasProyecto() {
  const [m, setM] = React.useState<MetricasProyecto | null>(null);

  React.useEffect(() => {
    let cancelado = false;
    const cargar = async () => {
      try {
        const res = await fetch("/api/proyecto", { cache: "no-store" });
        if (res.ok && !cancelado) setM((await res.json()) as MetricasProyecto);
      } catch {
        // sin red: las tarjetas muestran «—»
      }
    };
    cargar();
    const id = window.setInterval(cargar, 5 * 60 * 1000);
    return () => {
      cancelado = true;
      window.clearInterval(id);
    };
  }, []);

  const hora = m ? new Date(m.actualizado).toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" }) : null;

  return (
    <div className="mt-6 rounded-md border p-4" style={{ borderColor: `${AZUL}66` }}>
      <p className="flex flex-wrap justify-between gap-2 text-[#9cc3ff]">
        <span className="font-semibold">PROYECTO EN NÚMEROS · GitHub en vivo</span>
        <span className="text-[#d6dbe4]/60">{hora ? `${m?.repo} · ${m?.rama} · ${hora}` : "consultando GitHub…"}</span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
        <Tarjeta valor={n(m?.specs)} titulo="specs" detalle="OpenSpec · spec, plan, tasks" color={AZUL} />
        <Tarjeta valor={n(m?.commits)} titulo="commits" detalle={`en ${m?.rama ?? "develop"}`} color={AZUL} />
        <Tarjeta
          valor={n(m?.prs_fusionadas)}
          titulo="PR fusionadas"
          detalle={`${n(m?.prs_aprobadas)} aprobadas con revisión`}
          color={VERDE}
        />
        <Tarjeta valor={n(m?.adrs)} titulo="ADR" detalle="decisiones registradas" color={LILA} />
        <Tarjeta valor="20" titulo="tools @tool" detalle="Pydantic · trazables" color={AMBAR} />
        <Tarjeta valor={n(m?.skills)} titulo="skills" detalle="SKILL.md del equipo" color={LILA} />
        <Tarjeta valor={n(m?.subagentes)} titulo="subagentes" detalle=".claude/agents" color={AZUL} />
        {(m?.personas ?? [
          { login: "daalrasi", nombre: "Daniel Silva", prs: null, revisiones: null },
          { login: "anakmedina08", nombre: "Katherine Medina", prs: null, revisiones: null },
        ]).map((p) => (
          <Tarjeta
            key={p.login}
            valor={`${n(p.prs)} · ${n(p.revisiones)}`}
            titulo={p.nombre}
            detalle="PR autor · PR revisadas"
            color={VERDE}
          />
        ))}
        <Tarjeta valor="2" titulo="aprobadores" detalle="revisión cruzada en cada PR" color={VERDE} />
      </div>
    </div>
  );
}
