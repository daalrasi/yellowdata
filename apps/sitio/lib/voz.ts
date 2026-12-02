"use client";

import React from "react";

/**
 * Voz de Yelo con las APIs del navegador:
 * - speechSynthesis para hablar (sin servidor ni llaves; la voz la pone el sistema operativo);
 * - SpeechRecognition para dictar (Chrome y Edge; el navegador procesa el audio).
 * Todo es opcional: si el navegador no lo soporta, Yelo sigue funcionando con subtítulos.
 */

const ACENTOS = ["es-CO", "es-MX", "es-US", "es-419", "es-AR", "es-CL", "es-ES"];
// Voces neuronales o «mejoradas»: suenan mucho más naturales que las básicas del sistema.
const NATURAL = /natural|neural|online|premium|enhanced|mejorada|google/i;
const GUARDADO = "yelo-voz-v1";

export interface AjustesVoz {
  nombre: string | null;
  ritmo: number;
  tono: number;
}

export const AJUSTES_INICIALES: AjustesVoz = { nombre: null, ritmo: 1.25, tono: 1 };

// Voces cálidas conocidas (macOS y Windows) y voces de novedad «Eloquence» de macOS, que suenan sintéticas.
const CALIDAS = /paulina|soledad|jimena|m[oó]nica|salome|gonzalo|dalia|elvira|helena|sabina/i;
const ELOQUENCE = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

/** Puntaje para elegir sola la mejor voz: naturales, luego cálidas, luego el acento más cercano. */
function puntaje(v: SpeechSynthesisVoice): number {
  const idioma = v.lang.replace("_", "-");
  const acento = ACENTOS.findIndex((a) => idioma.startsWith(a));
  return (
    (NATURAL.test(v.name) ? 100 : 0) +
    (CALIDAS.test(v.name) ? 60 : 0) -
    (ELOQUENCE.test(v.name) ? 40 : 0) +
    (acento === -1 ? 0 : 50 - acento * 5) +
    (v.localService ? 1 : 0)
  );
}

function leerAjustes(): AjustesVoz {
  try {
    const crudo = window.localStorage.getItem(GUARDADO);
    return crudo ? { ...AJUSTES_INICIALES, ...JSON.parse(crudo) } : AJUSTES_INICIALES;
  } catch {
    return AJUSTES_INICIALES;
  }
}

type Reconocedor = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

function claseReconocedor(): (new () => Reconocedor) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const sinSuscripcion = () => () => {};

export function useVoz() {
  const puedeHablar = React.useSyncExternalStore(sinSuscripcion, () => "speechSynthesis" in window, () => false);
  const puedeEscuchar = React.useSyncExternalStore(sinSuscripcion, () => claseReconocedor() !== null, () => false);
  const [hablando, setHablando] = React.useState(false);
  const [escuchando, setEscuchando] = React.useState(false);
  const [caracter, setCaracter] = React.useState(0);
  const [voces, setVoces] = React.useState<SpeechSynthesisVoice[]>([]);
  const [ajustes, setAjustes] = React.useState<AjustesVoz>(AJUSTES_INICIALES);
  const ajustesRef = React.useRef<AjustesVoz>(AJUSTES_INICIALES);
  const voz = React.useRef<SpeechSynthesisVoice | null>(null);
  const reconocedor = React.useRef<Reconocedor | null>(null);

  React.useEffect(() => {
    if (!puedeHablar) return;
    const cargar = () => {
      const espanol = window.speechSynthesis
        .getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith("es"))
        .sort((a, b) => puntaje(b) - puntaje(a) || a.name.localeCompare(b.name));
      const guardados = leerAjustes();
      voz.current = espanol.find((v) => v.name === guardados.nombre) ?? espanol[0] ?? null;
      ajustesRef.current = { ...guardados, nombre: voz.current?.name ?? null };
      setVoces(espanol);
      setAjustes(ajustesRef.current);
    };
    // Las voces llegan después de cargar la página (y vuelven a llegar si el sistema instala otra).
    const primera = setTimeout(cargar, 0);
    window.speechSynthesis.addEventListener("voiceschanged", cargar);
    return () => {
      clearTimeout(primera);
      window.speechSynthesis.removeEventListener("voiceschanged", cargar);
      window.speechSynthesis.cancel();
    };
  }, [puedeHablar]);

  /** Cambia voz, ritmo o tono; se recuerda en este navegador. */
  const ajustar = React.useCallback(
    (cambio: Partial<AjustesVoz>) => {
      const nuevos = { ...ajustesRef.current, ...cambio };
      ajustesRef.current = nuevos;
      if (cambio.nombre !== undefined) voz.current = voces.find((v) => v.name === cambio.nombre) ?? voz.current;
      setAjustes(nuevos);
      try {
        window.localStorage.setItem(GUARDADO, JSON.stringify(nuevos));
      } catch {
        /* sin almacenamiento (modo privado): se usa solo en esta visita */
      }
    },
    [voces],
  );

  /** Dice el texto; resuelve al terminar con `true` si de verdad sonó (false: sin voces o cancelado al instante). */
  const hablar = React.useCallback(
    (texto: string) =>
      new Promise<boolean>((resolver) => {
        if (!puedeHablar || !texto) return resolver(false);
        let sono = false;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(texto);
        if (voz.current) u.voice = voz.current;
        u.lang = voz.current?.lang ?? "es-CO";
        // Por defecto, tono natural y un poco más pausado: suena cercano y amable.
        u.rate = ajustesRef.current.ritmo;
        u.pitch = ajustesRef.current.tono;
        u.onstart = () => {
          sono = true;
          setCaracter(0);
          setHablando(true);
        };
        u.onboundary = (e) => setCaracter(e.charIndex + (e.charLength || 1));
        let terminado = false;
        // Algunos navegadores no disparan onend (frases largas, sin voces instaladas): tope por duración.
        const tope = setTimeout(() => fin(), 2500 + texto.length * 85);
        function fin() {
          if (terminado) return;
          terminado = true;
          clearTimeout(tope);
          setHablando(false);
          setCaracter(texto.length);
          resolver(sono);
        }
        u.onend = fin;
        u.onerror = fin;
        window.speechSynthesis.speak(u);
      }),
    [puedeHablar],
  );

  const callar = React.useCallback(() => {
    if (puedeHablar) window.speechSynthesis.cancel();
    setHablando(false);
  }, [puedeHablar]);

  /** Escucha una frase y la devuelve (o null si no entendió o se canceló). */
  const escuchar = React.useCallback(
    () =>
      new Promise<string | null>((resolver) => {
        const Clase = claseReconocedor();
        if (!Clase) return resolver(null);
        callar();
        const r = new Clase();
        r.lang = "es-CO";
        r.interimResults = false;
        r.maxAlternatives = 1;
        let texto: string | null = null;
        r.onresult = (e) => {
          texto = e.results[0]?.[0]?.transcript?.trim() || null;
        };
        r.onerror = () => {
          texto = null;
        };
        r.onend = () => {
          setEscuchando(false);
          reconocedor.current = null;
          resolver(texto);
        };
        reconocedor.current = r;
        setEscuchando(true);
        r.start();
      }),
    [callar],
  );

  const dejarDeEscuchar = React.useCallback(() => reconocedor.current?.stop(), []);

  return {
    puedeHablar, puedeEscuchar, hablando, escuchando, caracter, voces, ajustes,
    hablar, callar, escuchar, dejarDeEscuchar, ajustar,
  };
}
