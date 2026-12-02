/**
 * Modo local del asistente: responde con fragmentos de la base pública cuando la API en vivo
 * (advanced-ai-lab) está apagada. No usa LLM ni servicios externos, así que no cuesta nada.
 * Devuelve el mismo contrato Turno que la API para que el chat lo muestre igual, con origen "local".
 */
import corpusSeguros from "@/data/sectores/seguros/corpus.json";
import type { Turno } from "@/lib/asistente";
import { IndiceBm25, type Fragmento, type Resultado } from "@/lib/local/busqueda";

let indice: IndiceBm25 | null = null;
function indiceSeguros(): IndiceBm25 {
  return (indice ??= new IndiceBm25((corpusSeguros as { fragmentos: Fragmento[] }).fragmentos));
}

const INTENCIONES: { intencion: string; palabras: RegExp }[] = [
  { intencion: "siniestro", palabras: /\b(siniestr|accident|choque|chocar|robo|robaron|reclam|incendio|inund|sismo|emergencia|da[nñ]o)/i },
  { intencion: "canales", palabras: /\b(tel[eé]fono|llamar|l[ií]nea|contact|whatsapp|oficina|canal|atenci[oó]n|horario)/i },
  { intencion: "comparar", palabras: /\b(diferencia|compar|versus|vs\.?|mejor entre)\b/i },
  { intencion: "recomendacion", palabras: /\b(recomiend|me conviene|qu[eé] seguro|necesito un seguro|cotiz)/i },
];

/** Palabras que la base pública usa para el mismo trámite: amplían la consulta según la intención. */
const AMPLIAR: Record<string, string> = {
  siniestro: "siniestro reportar reclamación asistencia",
  canales: "canales atención línea",
  recomendacion: "seguro coberturas",
  comparar: "",
  informacion: "",
};
const SINONIMOS: [RegExp, string][] = [
  [/\b(carro|veh[ií]culo|moto)s?\b/i, "autos vehículo"],
  [/\bchoque\b/i, "accidente tránsito"],
  [/\bcasa\b/i, "hogar vivienda"],
];

/** Fragmentos que siempre encabezan ciertas intenciones: en un siniestro, primero la línea de emergencias. */
const FIJADOS: Record<string, string[]> = {
  siniestro: ["canales-de-atencion#007"],
  canales: ["canales-de-atencion#007"],
};

function ampliar(mensaje: string, intencion: string): string {
  const extra = SINONIMOS.filter(([re]) => re.test(mensaje)).map(([, s]) => s);
  return [mensaje, AMPLIAR[intencion], ...extra].join(" ");
}

function clasificar(mensaje: string): string {
  return INTENCIONES.find((i) => i.palabras.test(mensaje))?.intencion ?? "informacion";
}

/** Primeras frases del fragmento hasta ~300 caracteres, sin encabezados markdown. */
function resumen(texto: string): string {
  const limpio = texto
    .replace(/^#+\s*/gm, "")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (limpio.length <= 300) return limpio;
  const corte = limpio.slice(0, 300);
  const punto = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("; "));
  return (punto > 120 ? corte.slice(0, punto + 1) : corte.replace(/\s+\S*$/, "")) + " …";
}

const INTRO: Record<string, string> = {
  siniestro:
    "Para reportar un siniestro use siempre los canales oficiales de su aseguradora. Esto es lo que dice la base pública:",
  canales: "Estos son los canales que aparecen en la base pública:",
  comparar: "Estos fragmentos de la base pública le ayudan a comparar:",
  recomendacion: "Según lo que describe, estos productos de la base pública pueden servirle:",
  informacion: "Esto es lo que encontré en la base pública:",
};

const ms = (desde: number) => Math.max(1, Math.round(performance.now() - desde));

export function responderLocal(mensaje: string): Turno {
  const t0 = performance.now();
  const intencion = clasificar(mensaje);
  const tClasificar = ms(t0);

  const t1 = performance.now();
  const idx = indiceSeguros();
  const encontrados = idx.buscar(ampliar(mensaje, intencion), 8);
  // Un fragmento por página: evita repetir la misma fuente.
  const vistos = new Set<string>();
  const top: Resultado[] = [];
  const fijados = (FIJADOS[intencion] ?? [])
    .map((id) => idx.fragmento(id))
    .filter((f): f is Fragmento => Boolean(f))
    .map((fragmento) => ({ fragmento, puntaje: encontrados[0]?.puntaje ?? 6 }));
  for (const r of [...fijados, ...encontrados]) {
    if (vistos.has(r.fragmento.url)) continue;
    vistos.add(r.fragmento.url);
    top.push(r);
    if (top.length === 3) break;
  }
  const tBuscar = ms(t1);

  const t2 = performance.now();
  const mejor = top[0]?.puntaje ?? 0;
  const confianza = Math.min(0.9, mejor / 12);
  let respuesta: string;
  if (top.length === 0 || mejor < 2.5) {
    respuesta =
      "No encontré información sobre eso en la base pública de este caso. Pruebe con otras palabras (por ejemplo, el nombre del seguro o el trámite) o consulte los canales oficiales de Seguros Bolívar.";
  } else {
    const partes = top.map((r) => `**${r.fragmento.titulo}**\n${resumen(r.fragmento.texto)}`);
    respuesta = `${INTRO[intencion]}\n\n${partes.join("\n\n")}`;
  }
  const tRedactar = ms(t2);

  return {
    respuesta,
    intencion,
    confianza,
    herramienta: "conocimiento",
    seccion: top[0]?.fragmento.seccion ?? null,
    fuentes: top.map((r) => r.fragmento.url),
    recomendaciones: [],
    confianza_etiqueta: confianza >= 0.6 ? "alta" : confianza >= 0.3 ? "media" : "baja",
    requiere_asesor: intencion === "siniestro",
    traza: [
      { agente: "clasificador", accion: "palabras clave", detalle: intencion, ms: tClasificar },
      { agente: "conocimiento", accion: "BM25 local", detalle: `${idx.tamano} fragmentos · ${top.length} fuentes`, ms: tBuscar },
      { agente: "tool", accion: "respuesta extractiva", detalle: "sin LLM", ms: tRedactar },
    ],
    origen: "local",
  };
}
