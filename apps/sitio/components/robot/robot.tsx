"use client";

import React from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";

/**
 * «Yelo», el robot guía de Yellow Data (diseño propio).
 * Cabeza esférica de metal marino con visor de cristal; cuerpo y brazos levitan como piezas
 * magnéticas; un anillo mostaza orbita la cabeza. El visor es el protagonista: ojos de luz,
 * onda de voz cuando habla y anillos de escucha cuando le hablas.
 * Mira el cursor, o el punto que se le indique (por ejemplo, la opción que está presentando).
 */

export type Animo = "reposo" | "atento" | "pensando" | "hablando" | "feliz" | "confundido" | "saludando" | "escuchando";

const MOSTAZA = "#E3A62F";
const MOSTAZA_LUZ = "#F6CF72";
const CIAN = "#5EE6E0";

interface Props {
  animo: Animo;
  /** Punto de la pantalla (clientX/clientY) al que mira; si es null, sigue el cursor. */
  mirarA?: { x: number; y: number } | null;
  /** Lado al que señala con el brazo derecho (−1 izquierda … 1 derecha), o null. */
  senalar?: number | null;
  className?: string;
  onToque?: () => void;
}

export default function Robot({ animo, mirarA = null, senalar = null, className = "", onToque }: Props) {
  const ref = React.useRef<SVGSVGElement | null>(null);
  const quieto = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 120, damping: 16 });
  const sy = useSpring(my, { stiffness: 120, damping: 16 });
  const ojoX = useTransform(sx, (v) => v * 16);
  const ojoY = useTransform(sy, (v) => v * 9);
  const giro = useTransform(sx, (v) => v * 7);
  const cabezaX = useTransform(sx, (v) => v * 5);
  const [parpadeo, setParpadeo] = React.useState(false);
  const cursor = React.useRef({ x: 0, y: 0 });

  const mirar = React.useCallback(
    (x: number, y: number) => {
      const caja = ref.current?.getBoundingClientRect();
      if (!caja) return;
      const cx = caja.left + caja.width / 2;
      const cy = caja.top + caja.height * 0.36;
      mx.set(Math.max(-1, Math.min(1, (x - cx) / (window.innerWidth / 2.2))));
      my.set(Math.max(-1, Math.min(1, (y - cy) / (window.innerHeight / 2.2))));
    },
    [mx, my],
  );

  React.useEffect(() => {
    if (quieto) return;
    const mover = (e: PointerEvent) => {
      cursor.current = { x: e.clientX, y: e.clientY };
      if (!mirarA) mirar(e.clientX, e.clientY);
    };
    window.addEventListener("pointermove", mover);
    return () => window.removeEventListener("pointermove", mover);
  }, [mirar, mirarA, quieto]);

  React.useEffect(() => {
    if (quieto) return;
    if (mirarA) mirar(mirarA.x, mirarA.y);
    else if (animo === "pensando") {
      mx.set(0.3);
      my.set(-0.8);
    } else if (cursor.current.x || cursor.current.y) mirar(cursor.current.x, cursor.current.y);
  }, [mirarA, animo, mirar, mx, my, quieto]);

  React.useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const ciclo = () => {
      t = setTimeout(() => {
        setParpadeo(true);
        setTimeout(() => setParpadeo(false), 130);
        ciclo();
      }, 2400 + Math.random() * 3200);
    };
    ciclo();
    return () => clearTimeout(t);
  }, []);

  const flota = quieto ? undefined : { y: [0, -7, 0] };
  const flotaCuerpo = quieto ? undefined : { y: [0, -4, 0] };
  const brazoDer =
    senalar !== null
      ? { rotate: senalar > 0 ? -70 : -20, x: senalar > 0 ? 6 : 0, y: -6 }
      : animo === "saludando" || animo === "feliz"
        ? { rotate: [0, -60, -30, -60, 0], x: 0, y: 0 }
        : { rotate: 0, x: 0, y: 0 };

  return (
    <motion.svg
      ref={ref}
      viewBox="0 0 260 320"
      role="img"
      aria-label={`Yelo, el robot guía (${animo})`}
      className={`cursor-pointer select-none overflow-visible ${className}`}
      onClick={onToque}
      whileTap={quieto ? undefined : { scale: 0.97 }}
    >
      <defs>
        <radialGradient id="y-metal" cx="38%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#B4C4E2" />
          <stop offset="38%" stopColor="#6079AA" />
          <stop offset="78%" stopColor="#2C4070" />
          <stop offset="100%" stopColor="#1B2A50" />
        </radialGradient>
        <linearGradient id="y-cristal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0D1B36" />
          <stop offset="100%" stopColor="#040914" />
        </linearGradient>
        <linearGradient id="y-reflejo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="white" stopOpacity="0.32" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="y-haz" cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor={CIAN} stopOpacity="0.55" />
          <stop offset="100%" stopColor={CIAN} stopOpacity="0" />
        </radialGradient>
        <filter id="y-brillo" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* haz de levitación y luz en el piso */}
      <path d="M100 252 L160 252 L190 308 L70 308 Z" fill="url(#y-haz)" opacity={0.5} />
      <motion.ellipse
        cx="130" cy="306" rx="70" ry="8" fill={CIAN} opacity={0.18}
        initial={{ rx: 70 }}
        animate={quieto ? undefined : { rx: [70, 58, 70], opacity: [0.18, 0.1, 0.18] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* cuerpo que levita */}
      <motion.g animate={flotaCuerpo} transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut", delay: 0.25 }}>
        <rect x="88" y="196" width="84" height="66" rx="30" fill="url(#y-metal)" stroke={CIAN} strokeOpacity={0.3} strokeWidth="1.5" />
        <rect x="92" y="198" width="76" height="28" rx="14" fill="url(#y-reflejo)" opacity={0.6} />
        <circle cx="130" cy="228" r="15" fill="none" stroke={MOSTAZA} strokeWidth="4" />
        <motion.circle
          cx="130" cy="228" r="7" fill={CIAN} filter="url(#y-brillo)"
          animate={{ opacity: animo === "pensando" || animo === "escuchando" ? [0.35, 1, 0.35] : 0.9, scale: animo === "hablando" ? [1, 1.25, 1] : 1 }}
          transition={{ duration: animo === "hablando" ? 0.35 : 0.9, repeat: Infinity }}
          style={{ originX: 0.5, originY: 0.5 }}
        />

        {/* brazos flotantes */}
        <rect x="60" y="202" width="20" height="52" rx="10" fill="url(#y-metal)" stroke={CIAN} strokeOpacity={0.3} strokeWidth="1.2" />
        <rect x="64" y="240" width="12" height="12" rx="6" fill={MOSTAZA} />
        <motion.g style={{ originX: 0.5, originY: 0.08 }} animate={brazoDer} transition={{ duration: senalar !== null ? 0.35 : 1.2 }}>
          <rect x="180" y="202" width="20" height="52" rx="10" fill="url(#y-metal)" stroke={CIAN} strokeOpacity={0.3} strokeWidth="1.2" />
          <rect x="184" y="240" width="12" height="12" rx="6" fill={MOSTAZA} />
        </motion.g>
      </motion.g>

      {/* cabeza */}
      <motion.g animate={flota} transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}>
        {/* En SVG framer-motion usa la caja del propio grupo: el origen va en proporciones. */}
        <motion.g style={{ rotate: giro, x: cabezaX, originX: 0.5, originY: 0.55 }}>
          {/* anillo en órbita (mitad trasera) */}
          <ellipse cx="130" cy="112" rx="112" ry="26" fill="none" stroke={MOSTAZA} strokeOpacity={0.35} strokeWidth="2" />

          <circle cx="130" cy="108" r="84" fill="url(#y-metal)" />
          {/* luz de contorno: separa la cabeza del fondo oscuro */}
          <circle cx="130" cy="108" r="83" fill="none" stroke={CIAN} strokeOpacity={0.35} strokeWidth="2" />
          <path d="M70 70 A84 84 0 0 1 190 70" stroke="white" strokeOpacity={0.18} strokeWidth="6" fill="none" strokeLinecap="round" />

          {/* módulos laterales (audio) */}
          {[46, 214].map((x) => (
            <g key={x}>
              <circle cx={x} cy="110" r="15" fill={MOSTAZA} />
              <circle cx={x} cy="110" r="7" fill="#0E1A33" />
              {animo === "escuchando" && !quieto && (
                <motion.circle
                  cx={x} cy="110" r="15" fill="none" stroke={CIAN} strokeWidth="2"
                  initial={{ r: 15 }}
                  animate={{ r: [15, 30], opacity: [0.9, 0] }}
                  transition={{ duration: 1.1, repeat: Infinity }}
                />
              )}
            </g>
          ))}

          {/* luz de estado */}
          <motion.circle
            cx="130" cy="30" r="5" fill={animo === "escuchando" ? CIAN : MOSTAZA_LUZ} filter="url(#y-brillo)"
            animate={{ opacity: animo === "pensando" ? [0.3, 1, 0.3] : 1 }}
            transition={{ duration: 0.7, repeat: animo === "pensando" ? Infinity : 0 }}
          />

          {/* visor de cristal */}
          <rect x="54" y="72" width="152" height="78" rx="39" fill="url(#y-cristal)" stroke={CIAN} strokeOpacity={0.3} strokeWidth="1.5" />
          <Visor animo={animo} parpadeo={parpadeo} ojoX={ojoX} ojoY={ojoY} quieto={!!quieto} />
          <path d="M76 82 Q130 68 184 82" stroke="url(#y-reflejo)" strokeWidth="10" strokeLinecap="round" fill="none" />

          {/* anillo en órbita (mitad frontal) */}
          <path d="M18 112 A112 26 0 0 0 242 112" fill="none" stroke={MOSTAZA} strokeWidth="2.5" />
          {!quieto && (
            <motion.circle
              r="4" fill={MOSTAZA_LUZ} filter="url(#y-brillo)"
              initial={{ cx: 18, cy: 112 }}
              animate={{ cx: [18, 130, 242, 130, 18], cy: [112, 138, 112, 86, 112], opacity: [1, 1, 1, 0, 1] }}
              transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
            />
          )}
        </motion.g>
      </motion.g>
    </motion.svg>
  );
}

function Visor({
  animo, parpadeo, ojoX, ojoY, quieto,
}: {
  animo: Animo;
  parpadeo: boolean;
  ojoX: MotionValue<number>;
  ojoY: MotionValue<number>;
  quieto: boolean;
}) {
  if (animo === "feliz") {
    return (
      <g stroke={CIAN} strokeWidth="6" strokeLinecap="round" fill="none" filter="url(#y-brillo)">
        <path d="M92 112 q12 -15 24 0" />
        <path d="M144 112 q12 -15 24 0" />
      </g>
    );
  }
  if (animo === "pensando") {
    return (
      <g fill={CIAN} filter="url(#y-brillo)">
        {[112, 130, 148].map((cx, i) => (
          <motion.circle
            key={cx} cx={cx} cy="111" r="6"
            initial={{ cy: 111 }}
            animate={quieto ? undefined : { opacity: [0.25, 1, 0.25], cy: [111, 105, 111] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </g>
    );
  }
  const alto = parpadeo ? 3 : animo === "hablando" ? 16 : 22;
  const altoDer = animo === "confundido" && !parpadeo ? 10 : alto;
  return (
    <motion.g style={{ x: ojoX, y: ojoY }} filter="url(#y-brillo)">
      <motion.rect
        x="98" width="16" rx="8" fill={CIAN}
        initial={{ height: 22, attrY: 92 }}
        animate={{ height: alto, attrY: (animo === "hablando" ? 98 : 103) - alto / 2 }}
        transition={{ duration: 0.09 }}
      />
      <motion.rect
        x="146" width="16" rx="8" fill={CIAN}
        initial={{ height: 22, attrY: 92 }}
        animate={{ height: altoDer, attrY: (animo === "hablando" ? 98 : 103) - altoDer / 2 }}
        transition={{ duration: 0.09 }}
      />
      {animo === "hablando" && (
        <g fill={CIAN}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <motion.rect
              key={i} x={106 + i * 7.5} width="4" rx="2"
              initial={{ height: 3, attrY: 126 }}
              animate={quieto ? { height: 6, attrY: 124 } : { height: [3, 6 + ((i * 7) % 11), 4, 9 + ((i * 5) % 8), 3], attrY: [126, 123 - ((i * 7) % 11) / 2, 125, 121 - ((i * 5) % 8) / 2, 126] }}
              transition={{ duration: 0.55 + (i % 3) * 0.12, repeat: Infinity }}
            />
          ))}
        </g>
      )}
      {animo === "escuchando" && (
        <motion.path
          d="M110 126 h40" stroke={CIAN} strokeWidth="3" strokeLinecap="round"
          animate={quieto ? undefined : { opacity: [0.4, 1, 0.4] }} transition={{ duration: 1, repeat: Infinity }}
        />
      )}
      {animo === "confundido" && <path d="M114 128 q6 -5 12 0 t12 0 t12 0" stroke={CIAN} strokeWidth="3" strokeLinecap="round" fill="none" />}
      {(animo === "atento" || animo === "reposo" || animo === "saludando") && (
        <path d="M118 124 q12 7 24 0" stroke={CIAN} strokeWidth="3" strokeLinecap="round" fill="none" />
      )}
    </motion.g>
  );
}
