"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * Mini-robot de la flota de Yelo: misma familia visual (esfera de metal, visor de cristal y
 * anillo), con el color del agente que representa en la luz superior, los módulos y el anillo.
 */

export type EstadoMini = "base" | "volando" | "trabajando";

const CIAN = "#5EE6E0";

export default function MiniRobot({ color, estado, nombre }: { color: string; estado: EstadoMini; nombre: string }) {
  const quieto = useReducedMotion();
  const id = `m-${nombre.toLowerCase().replace(/[^a-z]/g, "")}`;
  return (
    <svg viewBox="0 0 80 92" className="h-auto w-full overflow-visible" role="img" aria-label={`Mini-robot ${nombre}`}>
      <defs>
        <radialGradient id={`${id}-metal`} cx="36%" cy="28%" r="80%">
          <stop offset="0%" stopColor="#B4C4E2" />
          <stop offset="45%" stopColor="#5B73A3" />
          <stop offset="100%" stopColor="#1E2D55" />
        </radialGradient>
        <radialGradient id={`${id}-haz`} cx="50%" cy="0%" r="100%">
          <stop offset="0%" stopColor={color} stopOpacity="0.7" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* propulsor */}
      <motion.path
        d="M32 66 L48 66 L56 90 L24 90 Z" fill={`url(#${id}-haz)`}
        initial={{ opacity: 0.5 }}
        animate={{ opacity: estado === "volando" ? [0.6, 1, 0.6] : 0.45 }}
        transition={{ duration: 0.3, repeat: estado === "volando" ? Infinity : 0 }}
      />
      {/* cuerpo */}
      <rect x="28" y="50" width="24" height="18" rx="9" fill={`url(#${id}-metal)`} />
      <circle cx="40" cy="59" r="3.5" fill={color} />

      {/* cabeza */}
      <circle cx="40" cy="30" r="24" fill={`url(#${id}-metal)`} stroke={color} strokeOpacity={0.6} strokeWidth="1.5" />
      <ellipse cx="40" cy="31" rx="35" ry="7" fill="none" stroke={color} strokeWidth="1.6" strokeOpacity={0.85} />
      <circle cx="14" cy="31" r="4.5" fill={color} />
      <circle cx="66" cy="31" r="4.5" fill={color} />
      <rect x="22" y="22" width="36" height="18" rx="9" fill="#050B18" />
      {estado === "trabajando" && !quieto ? (
        <motion.rect
          x="25" y="29" height="4" rx="2" fill={CIAN}
          initial={{ width: 6 }}
          animate={{ width: [6, 30, 6], x: [25, 25, 49] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
        />
      ) : (
        <g fill={CIAN}>
          <rect x="30" y="27" width="5" height="8" rx="2.5" />
          <rect x="45" y="27" width="5" height="8" rx="2.5" />
        </g>
      )}
      <motion.circle
        cx="40" cy="5" r="3" fill={color}
        initial={{ opacity: 1 }}
        animate={{ opacity: estado === "trabajando" ? [0.3, 1, 0.3] : 1 }}
        transition={{ duration: 0.6, repeat: estado === "trabajando" ? Infinity : 0 }}
      />
      <line x1="40" y1="7" x2="40" y2="9" stroke={color} strokeWidth="2" />
    </svg>
  );
}
