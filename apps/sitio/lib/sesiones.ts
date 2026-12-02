"use client";

/**
 * Sesiones del navegador para Yelo, con el mismo esquema que el frontend del curso
 * (advanced-ai-lab/frontend/src/chat/sesiones.ts): lista de hilos, hilo activo y un
 * `usuario_id` anónimo, en `localStorage`.
 *
 * - `conversacion_id` (el hilo) es la llave de la memoria de corto plazo del agente
 *   (checkpointer SQLite de LangGraph).
 * - `usuario_id` es la llave de la memoria de largo plazo (perfil entre conversaciones).
 *
 * Si el almacenamiento no está disponible (modo privado, bloqueado) todo sigue en memoria:
 * solo se pierde la lista al recargar.
 */

import { useCallback, useEffect, useState } from "react";

export interface Hilo {
  id: string;
  titulo: string;
  creado: string;
}

const CLAVE_HILOS = "yelo.hilos";
const CLAVE_USUARIO = "yelo.usuario";
const CLAVE_ACTIVO = "yelo.hilo-activo";

function leer<T>(clave: string, defecto: T): T {
  try {
    const valor = localStorage.getItem(clave);
    return valor ? (JSON.parse(valor) as T) : defecto;
  } catch {
    return defecto;
  }
}

function escribir(clave: string, valor: unknown): void {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // almacenamiento no disponible: se sigue en memoria
  }
}

/** Id compatible con la API: ^[A-Za-z0-9_-]{6,64}$ */
export const nuevoId = (prefijo: string) => `${prefijo}-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

/** Hilos del usuario, hilo activo y `usuario_id` estable entre visitas. */
export function useSesiones() {
  // Se leen después de montar (en el servidor no hay localStorage): evita diferencias de hidratación.
  const [listo, setListo] = useState(false);
  const [usuarioId, setUsuarioId] = useState("");
  const [hilos, setHilos] = useState<Hilo[]>([]);
  const [activo, setActivo] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      let usuario = leer<string | null>(CLAVE_USUARIO, null);
      if (!usuario) {
        usuario = nuevoId("usuario");
        escribir(CLAVE_USUARIO, usuario);
      }
      setUsuarioId(usuario);
      setHilos(leer<Hilo[]>(CLAVE_HILOS, []));
      setActivo(leer<string | null>(CLAVE_ACTIVO, null) ?? nuevoId("hilo"));
      setListo(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const guardarHilos = useCallback((siguiente: Hilo[]) => {
    setHilos(siguiente);
    escribir(CLAVE_HILOS, siguiente);
  }, []);

  const elegir = useCallback((id: string) => {
    setActivo(id);
    escribir(CLAVE_ACTIVO, id);
  }, []);

  const nuevo = useCallback(() => {
    const id = nuevoId("hilo");
    elegir(id);
    return id;
  }, [elegir]);

  /** Registra el hilo activo en la lista al enviar su primer mensaje. */
  const titular = useCallback(
    (texto: string) => {
      if (!activo || hilos.some((h) => h.id === activo)) return;
      const titulo = texto.length > 48 ? `${texto.slice(0, 47)}…` : texto;
      guardarHilos([{ id: activo, titulo, creado: new Date().toISOString() }, ...hilos].slice(0, 20));
      escribir(CLAVE_ACTIVO, activo);
    },
    [activo, hilos, guardarHilos],
  );

  const quitar = useCallback(
    (id: string) => {
      guardarHilos(hilos.filter((h) => h.id !== id));
      if (id === activo) nuevo();
    },
    [hilos, activo, guardarHilos, nuevo],
  );

  return { listo, usuarioId, hilos, activo, elegir, nuevo, titular, quitar };
}
