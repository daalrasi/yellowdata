"use client";

/**
 * Código de acceso del chat con IA en el navegador (SPEC-072).
 *
 * Se guarda en `localStorage` solo como comodidad (para no escribirlo en cada visita): si el
 * almacenamiento no está disponible, vive en memoria. La API es la que decide si sirve.
 */

import { useCallback, useEffect, useState } from "react";
import { CODIGO_HEADER, type AccesoEstado } from "@/lib/asistente";

const CLAVE = "yelo.codigo-acceso";
let enMemoria: string | null = null;

export function leerCodigo(): string | null {
  try {
    return localStorage.getItem(CLAVE) ?? enMemoria;
  } catch {
    return enMemoria;
  }
}

function guardarCodigo(codigo: string | null): void {
  enMemoria = codigo;
  try {
    if (codigo) localStorage.setItem(CLAVE, codigo);
    else localStorage.removeItem(CLAVE);
  } catch {
    // almacenamiento bloqueado: queda en memoria
  }
}

/** Encabezados para las rutas que gastan tokens (vacío si no hay código). */
export function cabecerasAcceso(): Record<string, string> {
  const codigo = leerCodigo();
  return codigo ? { [CODIGO_HEADER]: codigo } : {};
}

async function consultar(codigo: string | null): Promise<AccesoEstado | null> {
  const res = await fetch("/api/asistente/acceso", { headers: codigo ? { [CODIGO_HEADER]: codigo } : {}, cache: "no-store" }).catch(
    () => null,
  );
  return res?.ok ? ((await res.json()) as AccesoEstado) : null;
}

/** Estado del acceso: si el sitio lo exige, si el código guardado sirve y cuántos mensajes quedan. */
export function useCodigoAcceso() {
  const [estado, setEstado] = useState<AccesoEstado | null>(null);

  const refrescar = useCallback(async () => {
    const e = await consultar(leerCodigo());
    if (e) setEstado(e);
    return e;
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => void refrescar());
    return () => cancelAnimationFrame(id);
  }, [refrescar]);

  /** Prueba un código nuevo; lo guarda solo si la API dice que sirve. */
  const activar = useCallback(async (codigo: string): Promise<AccesoEstado | null> => {
    const e = await consultar(codigo.trim());
    if (e?.valido) guardarCodigo(codigo.trim());
    if (e) setEstado(e);
    return e;
  }, []);

  const olvidar = useCallback(() => {
    guardarCodigo(null);
    void refrescar();
  }, [refrescar]);

  return {
    estado,
    /** El sitio pide código y el guardado no sirve (o no hay). */
    bloqueado: !!estado?.obligatorio && !estado.valido,
    activar,
    olvidar,
    refrescar,
  };
}
