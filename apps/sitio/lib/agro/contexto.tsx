"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import type { Resultado } from "./calculos";
import { estadoInicial } from "./datos";
import { borrarEstado, guardarEstado, leerEstado } from "./estado-guardado";
import { aplicarAccion, reductor, type Accion } from "./reductor";
import type { EstadoDemo, Rol } from "./tipos";

type Respuesta = Resultado<null>;

interface ValorAgro {
  estado: EstadoDemo;
  /** false hasta que se leyó localStorage (evita parpadeos y desajustes de hidratación). */
  hidratado: boolean;
  enviarOferta: (p: { productoId: string; rutaId: string; cantidad: unknown; mensaje?: string }) => Respuesta;
  responderOferta: (id: string, decision: "aceptar" | "rechazar") => Respuesta;
  crearFicha: (datos: unknown) => Respuesta;
  moderarFicha: (id: string, decision: "aprobar" | "rechazar") => Respuesta;
  setComision: (pct: unknown) => Respuesta;
  setMarca: (marcaId: unknown) => Respuesta;
  setRol: (rol: Rol | unknown) => Respuesta;
  reiniciar: () => void;
}

const ContextoAgro = createContext<ValorAgro | null>(null);

interface Interno {
  estado: EstadoDemo;
  hidratado: boolean;
}
type AccionInterna = Accion | { tipo: "hidratar"; estado: EstadoDemo | null };

function reductorInterno(interno: Interno, accion: AccionInterna): Interno {
  if (accion.tipo === "hidratar") {
    return { estado: accion.estado ?? interno.estado, hidratado: true };
  }
  return { ...interno, estado: reductor(interno.estado, accion) };
}

export function AgroProvider({ children }: { children: ReactNode }) {
  const [{ estado, hidratado }, dispatch] = useReducer(reductorInterno, undefined, () => ({
    estado: estadoInicial(),
    hidratado: false,
  }));
  // Espejo síncrono del estado para validar acciones encadenadas dentro del mismo tick.
  const ultimo = useRef<EstadoDemo>(estado);

  // Carga desde localStorage después de montar: el primer render coincide con el del servidor.
  useEffect(() => {
    const guardado = leerEstado();
    if (guardado) ultimo.current = guardado;
    dispatch({ tipo: "hidratar", estado: guardado });
  }, []);

  // Guarda en cada cambio, pero solo después de cargar (para no pisar lo guardado con la semilla).
  useEffect(() => {
    ultimo.current = estado;
    if (hidratado) guardarEstado(estado);
  }, [estado, hidratado]);

  const ejecutar = useCallback((accion: Accion): Respuesta => {
    const r = aplicarAccion(ultimo.current, accion);
    if (!r.ok) return r;
    ultimo.current = r.valor;
    dispatch(accion);
    return { ok: true, valor: null };
  }, []);

  const valor = useMemo<ValorAgro>(
    () => ({
      estado,
      hidratado,
      enviarOferta: (p) => ejecutar({ tipo: "enviarOferta", ...p }),
      responderOferta: (id, decision) => ejecutar({ tipo: "responderOferta", id, decision }),
      crearFicha: (datos) => ejecutar({ tipo: "crearFicha", datos }),
      moderarFicha: (id, decision) => ejecutar({ tipo: "moderarFicha", id, decision }),
      setComision: (pct) => ejecutar({ tipo: "setComision", pct }),
      setMarca: (marcaId) => ejecutar({ tipo: "setMarca", marcaId }),
      setRol: (rol) => ejecutar({ tipo: "setRol", rol }),
      reiniciar: () => {
        borrarEstado();
        ejecutar({ tipo: "reiniciar" });
      },
    }),
    [estado, hidratado, ejecutar],
  );

  return <ContextoAgro.Provider value={valor}>{children}</ContextoAgro.Provider>;
}

export function useAgro(): ValorAgro {
  const v = useContext(ContextoAgro);
  if (!v) throw new Error("useAgro debe usarse dentro de <AgroProvider>.");
  return v;
}
