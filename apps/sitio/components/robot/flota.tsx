"use client";

import React from "react";
import { AnimatePresence, motion, useSpring } from "framer-motion";
import MiniRobot, { type EstadoMini } from "@/components/robot/mini-robot";

/**
 * Flota de mini-robots que Yelo (el orquestador) despacha. Cada mini es un agente real del
 * asistente: el que aparece en la traza del turno es el que vuela al elemento donde trabaja.
 * Yelo los controla con `ir(agente, elemento)` y `volver(agente)`; cada orden sale como un haz
 * de luz desde Yelo. En pantallas pequeñas no se dibuja (Yelo trabaja solo).
 */

export type IdMini = "clasificador" | "conocimiento" | "recomendador" | "atencion" | "siniestros";

export const MINIS: Record<IdMini, { nombre: string; color: string; tarea: string }> = {
  clasificador: { nombre: "Clasificador", color: "#A08BFF", tarea: "entiende la intención" },
  conocimiento: { nombre: "Conocimiento", color: "#3DD68C", tarea: "busca en la base pública" },
  recomendador: { nombre: "Recomendador", color: "#5B9BFF", tarea: "elige seguros para tu perfil" },
  atencion: { nombre: "Atención", color: "#FF8A5B", tarea: "da formato de servicio al cliente" },
  siniestros: { nombre: "Siniestros", color: "#E86BD3", tarea: "revisa la foto con YOLO26L" },
};

const ORDEN: IdMini[] = ["clasificador", "conocimiento", "recomendador", "atencion", "siniestros"];
const TAM = 56; // ancho del mini en px
const ALTO = TAM * (92 / 80);
const ESCALA_DENTRO = 0.78;

/** «dentro»: se posa en el extremo derecho del elemento (tarjetas, sugerencias); «encima»: sobre su borde superior (textos largos). */
export type Posada = "dentro" | "encima";

interface Mision {
  el: HTMLElement;
  posada: Posada;
  /** Lo que el mini encontró (si no, su tarea genérica). */
  etiqueta?: string;
}

export interface Flota {
  ir: (id: IdMini, el: HTMLElement | null, posada?: Posada, etiqueta?: string) => void;
  volver: (id?: IdMini) => void;
}

interface Rayo {
  clave: number;
  color: string;
  desde: { x: number; y: number };
  hasta: { x: number; y: number };
}

/** Puesto de cada mini en la estación, alrededor de Yelo. */
function puesto(casa: DOMRect, i: number) {
  // El quinto (Siniestros) flota sobre la cabeza de Yelo.
  if (i === 4) return { x: casa.left + casa.width / 2 - TAM / 2, y: casa.top - ALTO - 8 };
  const izquierda = i % 2 === 0;
  const alto = i < 2 ? 0.12 : 0.52;
  return {
    x: izquierda ? casa.left - TAM - 10 : casa.right + 10,
    y: casa.top + casa.height * alto,
  };
}

export default function FlotaMinis({
  casa, libre, ref,
}: {
  casa: React.RefObject<HTMLElement | null>;
  libre: boolean;
  ref?: React.Ref<Flota>;
}) {
  const [misiones, setMisiones] = React.useState<Partial<Record<IdMini, Mision | null>>>({});
  const [rayos, setRayos] = React.useState<Rayo[]>([]);
  const clave = React.useRef(0);

  React.useImperativeHandle(ref, () => ({
    ir: (id, el, posada = "dentro", etiqueta) => {
      const c = casa.current?.getBoundingClientRect();
      if (c && el) {
        const p = puesto(c, ORDEN.indexOf(id));
        const rayo: Rayo = {
          clave: ++clave.current,
          color: MINIS[id].color,
          desde: { x: c.left + c.width / 2, y: c.top + c.height * 0.3 },
          hasta: { x: p.x + TAM / 2, y: p.y + TAM * 0.4 },
        };
        setRayos((r) => [...r, rayo]);
        setTimeout(() => setRayos((r) => r.filter((x) => x.clave !== rayo.clave)), 900);
      }
      setMisiones((m) => ({ ...m, [id]: el ? { el, posada, etiqueta } : null }));
    },
    volver: (id) => setMisiones((m) => (id ? { ...m, [id]: null } : {})),
  }));

  if (!libre) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40">
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <AnimatePresence>
          {rayos.map((r) => (
            <motion.line
              key={r.clave}
              x1={r.desde.x} y1={r.desde.y} x2={r.hasta.x} y2={r.hasta.y}
              stroke={r.color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7"
              initial={{ pathLength: 0, opacity: 1 }}
              animate={{ pathLength: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.35 }}
            />
          ))}
        </AnimatePresence>
      </svg>
      {ORDEN.map((id, i) => {
        const mision = misiones[id] ?? null;
        const companeros = ORDEN.filter((o) => mision && misiones[o]?.el === mision.el);
        return (
          <Mini
            key={id} id={id} indice={i} casa={casa}
            el={mision?.el ?? null} posada={mision?.posada ?? "dentro"} etiqueta={mision?.etiqueta}
            lugar={mision ? companeros.indexOf(id) : 0}
          />
        );
      })}
    </div>
  );
}

function Mini({
  id, indice, casa, el, posada, lugar, etiqueta,
}: {
  id: IdMini;
  indice: number;
  casa: React.RefObject<HTMLElement | null>;
  el: HTMLElement | null;
  posada: Posada;
  lugar: number;
  etiqueta?: string;
}) {
  const x = useSpring(-200, { stiffness: 70, damping: 14 });
  const y = useSpring(-200, { stiffness: 70, damping: 14 });
  const [estado, setEstado] = React.useState<EstadoMini>("base");
  const [marco, setMarco] = React.useState<DOMRect | null>(null);
  const escala = useSpring(1, { stiffness: 120, damping: 16 });
  const primera = React.useRef(true);
  const info = MINIS[id];

  React.useEffect(() => {
    const calcular = () => {
      const c = casa.current?.getBoundingClientRect();
      if (!c) return;
      let tx: number;
      let ty: number;
      let s = 1;
      if (el) {
        const r = el.getBoundingClientRect();
        if (posada === "dentro") {
          // Adentro, en el extremo derecho (donde no hay texto), uno junto a otro hacia la izquierda.
          s = ESCALA_DENTRO;
          tx = r.right - TAM * s - 12 - lugar * (TAM * s + 4);
          ty = r.top + Math.max(4, (r.height - ALTO * s) / 2);
        } else {
          // Sobre el borde superior derecho, en fila (la etiqueta va a su izquierda).
          tx = r.right - TAM - 10 - lugar * (TAM + 230);
          ty = r.top - ALTO + 6;
        }
        setMarco(r);
      } else {
        ({ x: tx, y: ty } = puesto(c, indice));
        setMarco(null);
      }
      escala.set(s);
      tx = Math.max(6, Math.min(window.innerWidth - TAM - 6, tx));
      ty = Math.max(70, Math.min(window.innerHeight - TAM - 6, ty));
      if (primera.current) {
        x.jump(tx);
        y.jump(ty);
        primera.current = false;
      } else {
        x.set(tx);
        y.set(ty);
      }
    };
    const cuadro = requestAnimationFrame(calcular);
    // Mientras trabaja, el diseño puede moverse (el texto crece, aparecen bloques): se reubica.
    const seguimiento = el ? setInterval(calcular, 250) : undefined;
    const vuelo = setTimeout(() => setEstado(el ? "trabajando" : "base"), 750);
    const despegue = requestAnimationFrame(() => setEstado((e) => (e === "base" && !el ? e : "volando")));
    window.addEventListener("scroll", calcular, { passive: true });
    window.addEventListener("resize", calcular);
    return () => {
      cancelAnimationFrame(cuadro);
      cancelAnimationFrame(despegue);
      clearInterval(seguimiento);
      clearTimeout(vuelo);
      window.removeEventListener("scroll", calcular);
      window.removeEventListener("resize", calcular);
    };
  }, [casa, el, posada, indice, lugar, x, y, escala]);

  return (
    <>
      {marco && estado === "trabajando" && (
        <motion.div
          className="fixed rounded-2xl"
          style={{ left: marco.left - 4, top: marco.top - 4, width: marco.width + 8, height: marco.height + 8, border: `2px dashed ${info.color}` }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.35, 0.9, 0.35] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        />
      )}
      <motion.div className="fixed left-0 top-0" style={{ x, y, width: TAM, scale: escala, originX: 0, originY: 0 }}>
        <motion.div
          className="w-full"
          animate={estado === "base" ? { y: [0, -4, 0] } : { y: 0 }}
          transition={{ duration: 2.4 + indice * 0.3, repeat: estado === "base" ? Infinity : 0, ease: "easeInOut" }}
        >
          <MiniRobot color={info.color} estado={estado} nombre={info.nombre} />
        </motion.div>
        {!(el && posada === "dentro") && (
          <span
            className={`absolute max-w-[260px] truncate whitespace-nowrap rounded-full px-1.5 py-px text-[10px] font-semibold ${
              el ? "right-full top-1/3 mr-1" : "left-1/2 top-full -translate-x-1/2"
            }`}
            style={{ color: info.color, background: "rgb(8 16 34 / 0.8)", border: `1px solid ${info.color}55` }}
          >
            {el ? `${info.nombre}: ${etiqueta ?? info.tarea}` : info.nombre}
          </span>
        )}
      </motion.div>
    </>
  );
}
