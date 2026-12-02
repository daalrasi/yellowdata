"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, BookOpen, Brain, Camera, ExternalLink, LifeBuoy, Loader2, MessageCircle, Mic, Phone, Play, Plus, Send, SlidersHorizontal, Sparkles,
  Square, Trash2, Volume2, VolumeX, Wand2,
} from "lucide-react";
import Robot, { type Animo } from "@/components/robot/robot";
import FlotaMinis, { MINIS, type Flota, type IdMini, type Posada } from "@/components/robot/flota";
import { useVoz } from "@/lib/voz";
import { useSesiones } from "@/lib/sesiones";
import ContactoAseguradora, { SERVICIOS } from "@/components/robot/contacto-aseguradora";
import CoberturaMercado from "@/components/robot/cobertura-mercado";
import CodigoAcceso from "@/components/robot/codigo-acceso";
import { cabecerasAcceso, useCodigoAcceso } from "@/lib/acceso";
import type { AseguradoraInfo, FotoOut, InformeMinis, MensajeHilo, Modo, ServicioCanal, Turno } from "@/lib/asistente";

/**
 * Robot guía (reemplaza al chat). Yelo es el orquestador: se queda en su lugar, habla y despacha
 * a su flota de mini-robots, uno por agente real del asistente (Clasificador, Conocimiento,
 * Recomendador y Atención). Cuando llega una respuesta, vuelan en el orden de la traza del turno
 * al elemento donde trabajan. Yelo también presenta las opciones, hace las preguntas del perfil,
 * lee las respuestas con subtítulos y propone cómo seguir (sugerencias del clasificador y de la IA).
 * Todo pasa por /api/asistente/chat (JSON-RPC hacia la API del repositorio): las llaves viven
 * solo en el servidor y la voz es del propio navegador.
 *
 * Memoria (igual que el frontend del curso): cada conversación es un hilo con `conversacion_id`
 * y el navegador guarda un `usuario_id` anónimo. Las preguntas van al agente (agente.conversar),
 * que guarda el hilo en su checkpointer (corto plazo) y lo que aprende del usuario en su perfil
 * (largo plazo). Solo las opciones de atención usan el orquestador, para mostrar la skill.
 */

type Pantalla = "menu" | "temas" | "perfil" | "libre" | "respuesta" | "foto" | "aseguradora" | "comparar";
type IdOpcion = "temas" | "perfil" | "canales" | "siniestro" | "foto" | "libre";

interface Pregunta {
  mensaje: string;
  modo: Modo;
  skill?: string;
}

const TEMAS: { nombre: string; pregunta: string }[] = [
  { nombre: "SOAT", pregunta: "¿Qué cubre el SOAT y cómo lo compro?" },
  { nombre: "Autos", pregunta: "¿Qué cubre el seguro todo riesgo para vehículos?" },
  { nombre: "Hogar", pregunta: "¿Qué cubre el seguro de hogar?" },
  { nombre: "Mascotas", pregunta: "¿Qué cubre el seguro para mascotas?" },
  { nombre: "Vida", pregunta: "¿Qué opciones de seguro de vida tienen?" },
  { nombre: "Salud", pregunta: "¿Qué cubre el seguro de salud?" },
  { nombre: "ARL", pregunta: "¿Cómo funciona la ARL para independientes?" },
];

const PERFIL: { clave: string; pregunta: string; opciones: { etiqueta: string; frase: string }[] }[] = [
  {
    clave: "vehiculo",
    pregunta: "Para empezar, ¿tienes vehículo?",
    opciones: [
      { etiqueta: "Carro", frase: "tengo carro" },
      { etiqueta: "Moto", frase: "tengo moto" },
      { etiqueta: "Eléctrico", frase: "tengo un carro eléctrico" },
      { etiqueta: "No tengo", frase: "no tengo vehículo" },
    ],
  },
  {
    clave: "vivienda",
    pregunta: "¿Y dónde vives?",
    opciones: [
      { etiqueta: "Casa propia", frase: "vivo en casa propia" },
      { etiqueta: "En arriendo", frase: "vivo en arriendo" },
      { etiqueta: "Con mi familia", frase: "vivo con mi familia" },
    ],
  },
  {
    clave: "mascota",
    pregunta: "¿Tienes perro o gato?",
    opciones: [
      { etiqueta: "Sí", frase: "tengo mascota" },
      { etiqueta: "No", frase: "no tengo mascota" },
    ],
  },
  {
    clave: "credito",
    pregunta: "Última pregunta: ¿estás pagando algún crédito?",
    opciones: [
      { etiqueta: "Sí", frase: "pago un crédito" },
      { etiqueta: "No", frase: "no tengo crédito" },
    ],
  },
];

const OPCIONES: {
  id: IdOpcion;
  titulo: string;
  ayuda: string;
  narracion: string;
  icono: React.ElementType;
  destino: Pantalla | Pregunta;
}[] = [
  {
    id: "temas", titulo: "Conocer un seguro", ayuda: "Coberturas con la fuente oficial", icono: BookOpen, destino: "temas",
    narracion: "Puedo explicarte qué cubre cada seguro, como el SOAT, el de hogar o el de mascotas, siempre con la fuente oficial.",
  },
  {
    id: "perfil", titulo: "¿Qué seguro me sirve?", ayuda: "Cuatro preguntas y te recomiendo", icono: Wand2, destino: "perfil",
    narracion: "Si no sabes cuál te conviene, te hago cuatro preguntas rápidas y te recomiendo los más adecuados para ti.",
  },
  {
    id: "canales", titulo: "Contactar mi aseguradora", ayuda: "Su WhatsApp o línea para tu caso", icono: Phone, destino: "aseguradora",
    narracion: "Si ya tienes un seguro, te llevo al WhatsApp o a la línea oficial de tu aseguradora para lo que necesites, con tu caso ya escrito.",
  },
  {
    id: "siniestro", titulo: "Tuve un siniestro", ayuda: "Qué hacer y por dónde reportarlo", icono: LifeBuoy,
    destino: { mensaje: "¿Qué debo hacer si tengo un siniestro y por qué canal lo reporto?", modo: "conocimiento", skill: "respuesta-cliente" },
    narracion: "Si tuviste un siniestro, te explico qué hacer y dónde reportarlo.",
  },
  {
    id: "foto", titulo: "Analizar una foto", ayuda: "Un daño, un choque o algo que asegurar", icono: Camera, destino: "foto",
    narracion: "Si tienes una foto del daño, súbela: mi mini-robot Siniestros la revisa con YOLO veintiséis y te digo qué hacer.",
  },
  {
    id: "libre", titulo: "Pregúntame lo que quieras", ayuda: "Escribiendo o con tu voz", icono: MessageCircle, destino: "libre",
    narracion: "Y si prefieres, pregúntame lo que quieras, escribiendo o con tu voz.",
  },
];

const BIENVENIDA = "¡Hola! Soy Yelo, tu guía de seguros. Puedo contarte lo que hago o puedes elegir una opción.";
const INTRO = "¡Hola! Soy Yelo, tu guía de seguros con información pública. Te cuento lo que puedo hacer por ti.";
const CIERRE = "¿Por dónde empezamos? Toca una opción o háblame.";

function limpiar(texto: string): string {
  return texto.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "").trim();
}

/** Versión hablada: las dos primeras frases (las fuentes y la lista quedan en pantalla). */
function paraVoz(texto: string, t?: Turno | null): string {
  const frases = texto.replace(/\n+/g, " ").match(/[^.!?]+[.!?]+/g) ?? [texto];
  let corto = frases.slice(0, 2).join(" ").trim();
  if (corto.length > 320) corto = `${corto.slice(0, 300).replace(/\s\S*$/, "")}…`;
  if (t?.recomendaciones.length) {
    const n = t.recomendaciones.map((r) => r.nombre);
    corto += ` Te recomiendo: ${n.length > 1 ? `${n.slice(0, -1).join(", ")} y ${n.at(-1)}` : n[0]}.`;
  }
  return corto;
}

function rutaCorta(url: string): string {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : u.pathname.replace(/\/$/, "");
  } catch {
    return url;
  }
}

interface Sugerencia {
  texto: string;
  /** Quién la propone: un mini-robot (con datos reales), la IA (FAQ del corpus) o la guía. */
  origen: IdMini | "ia" | "guia";
  accion: Pregunta | "perfil" | "foto" | "aseguradora" | "comparar";
  /** Por qué la propone (se muestra al pasar el mouse). */
  detalle?: string;
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
const INTENCIONES: Record<string, string> = {
  conocimiento: "pregunta de conocimiento",
  recomendacion: "pide recomendación",
  saludo: "saludo",
  fuera_de_alcance: "fuera de alcance",
};

/** Lo que encontró cada mini, en una frase corta (para su etiqueta y la línea de órdenes). */
function hallazgos(inf: InformeMinis): Partial<Record<IdMini, string>> {
  const c = inf.clasificador;
  const salida: Partial<Record<IdMini, string>> = {
    clasificador: `${INTENCIONES[c.intencion] ?? c.intencion} · ${pct(c.confianza)}${c.seccion ? ` · ${c.seccion.replace(/_/g, " ")}` : ""}`,
  };
  if (inf.conocimiento.paginas.length) salida.conocimiento = `${inf.conocimiento.paginas.length} páginas oficiales`;
  if (inf.recomendador?.productos.length) {
    salida.recomendador = `top ${inf.recomendador.productos.length} entre ${inf.recomendador.clientes_similares} clientes similares`;
  }
  if (inf.atencion?.siniestro) salida.atencion = "parece un siniestro: canales para reportarlo";
  return salida;
}

/** Siguientes pasos con los datos reales de los minis (modelos del repositorio, sin tokens). */
function sugerenciasMinis(inf: InformeMinis, t: Turno, yaHayFoto = false): Sugerencia[] {
  const lista: Sugerencia[] = [];
  const yaDichos = new Set(t.recomendaciones.map((r) => r.nombre.toLowerCase()));
  if (inf.atencion?.siniestro) {
    if (!yaHayFoto) lista.push({ texto: "Analizar una foto del daño", origen: "siniestros", accion: "foto", detalle: "YOLO26L detecta los objetos de la foto y difumina a las personas" });
    lista.push({
      texto: "¿Por dónde reporto el siniestro?",
      origen: "atencion",
      accion: { mensaje: "¿Por qué canales reporto un siniestro y qué necesito?", modo: "conocimiento", skill: "respuesta-cliente" },
      detalle: inf.atencion.paginas.map((pg) => pg.titulo).join(" · ") || undefined,
    });
    lista.push({ texto: "Contactar a mi aseguradora", origen: "atencion", accion: "aseguradora", detalle: "WhatsApp o línea oficial de tu aseguradora" });
  }
  for (const r of inf.clasificador.intencion === "recomendacion" ? (inf.recomendador?.productos ?? []) : []) {
    if (lista.filter((s) => s.origen === "recomendador").length === 2) break;
    lista.push({
      texto: yaDichos.has(r.nombre.toLowerCase()) ? `¿Qué cubre el ${r.nombre}?` : `¿Me sirve el ${r.nombre}?`,
      origen: "recomendador",
      accion: { mensaje: `¿Qué cubre el ${r.nombre} y por qué me serviría?`, modo: "conocimiento" },
      detalle: r.razon,
    });
  }
  for (const pg of inf.conocimiento.paginas.slice(0, 2)) {
    lista.push({
      texto: `Más sobre: ${pg.titulo}`,
      origen: "conocimiento",
      accion: { mensaje: `¿Qué ofrece la página «${pg.titulo}»?`, modo: "conocimiento" },
      detalle: pg.url,
    });
  }
  if (!inf.recomendador && inf.clasificador.intencion !== "recomendacion") {
    lista.push({ texto: "Recomiéndame según mi perfil", origen: "recomendador", accion: "perfil", detalle: "Cuatro preguntas y el modelo de clientes similares" });
  }
  return lista.slice(0, 5);
}

/** Sección de la base pública a la que pertenece un turno (para las sugerencias de la IA). */
function seccionDe(t: Turno): string {
  if (t.seccion) return t.seccion;
  const linea = t.recomendaciones[0]?.linea ?? "";
  if (linea.includes("movil")) return "movilidad";
  if (linea.includes("hogar")) return "hogar_y_mascotas";
  if (linea.includes("vida")) return "vida_y_ahorro";
  if (linea.includes("salud")) return "salud";
  return "general";
}

/** Siguientes pasos que se deducen de lo que entendió el clasificador (sin gastar tokens). */
function sugerenciasGuia(t: Turno): Sugerencia[] {
  const lista: Sugerencia[] = t.recomendaciones.slice(0, 2).map((r) => ({
    texto: `¿Qué cubre el ${r.nombre}?`,
    origen: "guia" as const,
    accion: { mensaje: `¿Qué cubre el ${r.nombre}?`, modo: "conocimiento" as Modo },
  }));
  if (t.recomendaciones.length) {
    lista.push({
      texto: "¿Por dónde lo contrato?",
      origen: "guia",
      accion: { mensaje: "¿Por qué canales puedo contratar un seguro?", modo: "conocimiento", skill: "respuesta-cliente" },
    });
  } else if (t.intencion !== "recomendacion") {
    lista.push({ texto: "Recomiéndame según mi perfil", origen: "guia", accion: "perfil" });
  }
  return lista;
}

/** Servicio de la aseguradora según lo que contó la persona (el backend vuelve a inferirlo si falta). */
const PALABRAS_SERVICIO: [ServicioCanal, RegExp][] = [
  ["soat", /\bsoat\b/i],
  ["autos", /choque|chocar|colisi|estrell|carro|auto|veh[ií]cul|moto|gr[uú]a|varad/i],
  ["hogar", /hogar|casa|apartamento|vivienda|humedad|filtraci|goter|tuber|plomer|fuga|da[ñn]os? por agua|incendio|inundaci|robo en/i],
  ["arl", /\barl\b|accidente (de|en el) trabajo|laboral/i],
  ["salud", /salud|m[eé]dic|cl[ií]nica|hospital|cita|urgencia/i],
  ["vida", /vida|exequi|fallec|funeral/i],
  ["pqr", /queja|reclamo|pqr|inconformidad/i],
];
function servicioDe(texto: string): ServicioCanal | null {
  return PALABRAS_SERVICIO.find(([, re]) => re.test(texto))?.[0] ?? null;
}

/** Mini-robot responsable de cada opción del menú. */
const MINI_DE_OPCION: Record<IdOpcion, IdMini> = {
  temas: "conocimiento",
  perfil: "recomendador",
  canales: "atencion",
  siniestro: "atencion",
  foto: "siniestros",
  libre: "clasificador",
};

/** Agente de la traza de la API → mini-robot que lo representa. */
const MINI_DE_AGENTE: Record<string, IdMini> = {
  clasificador: "clasificador",
  conocimiento: "conocimiento",
  tool: "conocimiento",
  recomendador: "recomendador",
  skill: "atencion",
};

const PROPUESTAS: { id: IdOpcion; frase: string }[] = [
  { id: "perfil", frase: "¿Sabías que en cuatro preguntas puedo recomendarte un seguro? Toca esta opción." },
  { id: "temas", frase: "Si quieres, te explico qué cubre el SOAT o el seguro de hogar, con la fuente oficial." },
  { id: "canales", frase: "¿Ya tienes un seguro y necesitas hablar con tu aseguradora? Te llevo a su WhatsApp o a su línea." },
];

const ESCRITORIO = "(min-width: 768px) and (prefers-reduced-motion: no-preference)";
function suscribirMedia(cb: () => void) {
  const m = window.matchMedia(ESCRITORIO);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

export default function RobotGuia() {
  const voz = useVoz();
  const ses = useSesiones();
  // Chat con IA con código de acceso temporal (SPEC-072); lo local (fotos, canales…) sigue libre.
  const acceso = useCodigoAcceso();
  const [pedirCodigo, setPedirCodigo] = React.useState<{ motivo: string | null; pendiente: Pregunta | null } | null>(null);
  const [hilo, setHilo] = React.useState<MensajeHilo[]>([]);
  const [memoria, setMemoria] = React.useState(0);
  const [recuerdos, setRecuerdos] = React.useState<Record<string, string> | null>(null);
  const [informe, setInforme] = React.useState<InformeMinis | null>(null);
  const [foto, setFoto] = React.useState<FotoOut | null>(null);
  /** Contexto con el que se abre «Contactar mi aseguradora» (se recalcula cada vez que se abre). */
  /** El caso que contó la persona en este hilo (un daño, un choque, una cita): guía el «¿y ahora qué?». */
  const [caso, setCaso] = React.useState<{ mensaje: string; servicio: ServicioCanal | null } | null>(null);
  const [comparacion, setComparacion] = React.useState<{ clave: number; consulta: string } | null>(null);
  const [contacto, setContacto] = React.useState<{ clave: number; inicial: AseguradoraInfo | null; recordada: boolean; servicio: ServicioCanal | null; resumen: string } | null>(null);
  const [analizando, setAnalizando] = React.useState<string | null>(null); // nombre de la foto en análisis
  const zonaFoto = React.useRef<HTMLLabelElement | null>(null);
  const [vozActiva, setVozActiva] = React.useState(false);
  const vozRef = React.useRef(false); // se lee dentro de las funciones asíncronas (evita cierres viejos)
  const [pantalla, setPantalla] = React.useState<Pantalla>("menu");
  const [animo, setAnimo] = React.useState<Animo>("saludando");
  const [dice, setDice] = React.useState(BIENVENIDA);
  const [visible, setVisible] = React.useState(BIENVENIDA);
  const [turno, setTurno] = React.useState<Turno | null>(null);
  const [paso, setPaso] = React.useState(0);
  const [frases, setFrases] = React.useState<string[]>([]);
  const [texto, setTexto] = React.useState("");
  const [cargando, setCargando] = React.useState(false);
  const [presentando, setPresentando] = React.useState(false);
  const [destacado, setDestacado] = React.useState<IdOpcion | null>(null);
  const [mirarA, setMirarA] = React.useState<{ x: number; y: number } | null>(null);
  const [orden, setOrden] = React.useState<string | null>(null); // la orden que Yelo acaba de dar
  const [panelVoz, setPanelVoz] = React.useState(false);
  const [sugerencias, setSugerencias] = React.useState<Sugerencia[]>([]);
  const [buscandoIdeas, setBuscandoIdeas] = React.useState(false);
  const libre = React.useSyncExternalStore(suscribirMedia, () => window.matchMedia(ESCRITORIO).matches, () => false);
  const tarjetas = React.useRef<Partial<Record<IdOpcion, HTMLButtonElement | null>>>({});
  const casa = React.useRef<HTMLDivElement | null>(null);
  const burbuja = React.useRef<HTMLDivElement | null>(null);
  const cajaSugerencias = React.useRef<HTMLDivElement | null>(null);
  const finHilo = React.useRef<HTMLLIElement | null>(null);
  const entrada = React.useRef<HTMLInputElement | null>(null);
  const seccion = React.useRef<HTMLElement | null>(null);
  const flota = React.useRef<Flota | null>(null);
  const ocupado = React.useRef(false); // presentando, cargando o hablando: no proponer nada
  const propuestas = React.useRef(0);
  const escritura = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const turnoDeHabla = React.useRef(0);
  const toques = React.useRef(0);

  React.useEffect(() => {
    const t = setTimeout(() => setAnimo((a) => (a === "saludando" ? "atento" : a)), 1600);
    return () => {
      clearTimeout(t);
      if (escritura.current) clearInterval(escritura.current);
    };
  }, []);

  // Recupera el hilo guardado por el agente (agente.historial) al abrir la página o cambiar de conversación.
  React.useEffect(() => {
    if (!ses.listo || !ses.activo) return;
    let vigente = true;
    fetch(`/api/asistente/historial?conversacion_id=${encodeURIComponent(ses.activo)}`)
      .then((r) => r.json())
      .then((d: { mensajes?: MensajeHilo[] }) => {
        if (!vigente) return;
        setHilo(d.mensajes ?? []);
        setMemoria(d.mensajes?.length ?? 0);
      })
      .catch(() => vigente && setHilo([]));
    return () => {
      vigente = false;
    };
  }, [ses.listo, ses.activo]);

  React.useEffect(() => {
    finHilo.current?.scrollIntoView({ block: "nearest" });
  }, [hilo.length]);

  /** Lo que el agente recuerda del usuario entre conversaciones (memoria de largo plazo). */
  const verRecuerdos = async () => {
    if (recuerdos) return setRecuerdos(null);
    const d = await fetch(`/api/asistente/perfil?usuario_id=${encodeURIComponent(ses.usuarioId)}`)
      .then((r) => r.json())
      .catch(() => null);
    setRecuerdos((d?.hechos as Record<string, string> | undefined) ?? {});
  };

  const olvidarme = async () => {
    await fetch(`/api/asistente/perfil?usuario_id=${encodeURIComponent(ses.usuarioId)}`, { method: "DELETE" }).catch(() => null);
    setRecuerdos({});
  };

  /** Empieza un hilo nuevo; el anterior queda guardado en la lista. */
  const nuevaConversacion = () => {
    interrumpir();
    ses.nuevo();
    setHilo([]);
    setMemoria(0);
    setTurno(null);
    setSugerencias([]);
    setCaso(null);
    setPantalla("menu");
    void decir("Listo, empezamos una conversación nueva. ¿Qué quieres saber?");
  };

  const cambiarConversacion = (id: string) => {
    if (id === ses.activo) return;
    interrumpir();
    ses.elegir(id);
    setTurno(null);
    setSugerencias([]);
    setCaso(null);
    setPantalla("libre");
    void decir("Retomemos esta conversación. Sigue preguntando donde la dejamos.");
  };

  /** Borra el hilo activo de la memoria del agente (agente.olvidar) y de la lista. */
  const borrarConversacion = async () => {
    const id = ses.activo;
    await fetch("/api/asistente/olvidar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversacion_id: id }),
    }).catch(() => null);
    interrumpir();
    ses.quitar(id);
    setCaso(null);
    setHilo([]);
    setMemoria(0);
    setTurno(null);
    setSugerencias([]);
    setPantalla("menu");
    void decir("Borré esa conversación de mi memoria.");
  };

  /** Yelo mira un elemento (sin elemento, vuelve a seguir el cursor). */
  const enfocar = (el: HTMLElement | null | undefined) => {
    if (!el) return setMirarA(null);
    const r = el.getBoundingClientRect();
    setMirarA({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };

  /** Yelo da una orden: el mini vuela al elemento (Yelo lo mira y se ve el haz de la orden). */
  const ordenar = (id: IdMini, el: HTMLElement | null | undefined, texto?: string, posada: Posada = "dentro") => {
    if (!el) return;
    const etiqueta = texto?.startsWith(`${MINIS[id].nombre}: `) ? texto.slice(MINIS[id].nombre.length + 2) : texto;
    flota.current?.ir(id, el, posada, etiqueta);
    enfocar(el);
    setOrden(texto ?? `${MINIS[id].nombre}: ${MINIS[id].tarea}`);
  };

  const recoger = (id?: IdMini) => {
    flota.current?.volver(id);
    setOrden(null);
  };

  /** Una frase solo hablada (no cambia el globo): para proponer cómo seguir. */
  const susurrar = async (frase: string) => {
    if (!vozRef.current || !voz.puedeHablar) return;
    setAnimo("hablando");
    await voz.hablar(frase);
    setAnimo("atento");
  };

  /** Escribe la frase (o la dice en voz alta con subtítulos) y resuelve al terminar. */
  const decir = async (frase: string, alTerminar: Animo = "atento", hablada?: string) => {
    const mio = ++turnoDeHabla.current;
    if (escritura.current) clearInterval(escritura.current);
    setDice(frase);
    let sono = false;
    if (vozRef.current && voz.puedeHablar) {
      setVisible(frase);
      setAnimo("hablando");
      sono = await voz.hablar(hablada ?? frase);
      if (mio !== turnoDeHabla.current) return false;
    }
    if (!sono) {
      // Sin voz (silenciado, sin voces en español o el navegador no la soporta): subtítulos con pausa de lectura.
      setAnimo(alTerminar === "confundido" ? "confundido" : "hablando");
      setVisible("");
      await new Promise<void>((resolver) => {
        let i = 0;
        const salto = Math.max(1, Math.ceil(frase.length / 110));
        escritura.current = setInterval(() => {
          i += salto;
          setVisible(frase.slice(0, i));
          if (i >= frase.length) {
            if (escritura.current) clearInterval(escritura.current);
            resolver();
          }
        }, 20);
      });
      if (mio === turnoDeHabla.current) setAnimo(alTerminar);
      await new Promise((r) => setTimeout(r, Math.min(2600, 500 + frase.length * 18)));
    }
    if (mio === turnoDeHabla.current) setAnimo(alTerminar);
    return mio === turnoDeHabla.current;
  };

  const interrumpir = () => {
    turnoDeHabla.current += 1;
    voz.callar();
    ocupado.current = false;
    setPresentando(false);
    setDestacado(null);
    setMirarA(null);
    recoger();
  };

  /** Recorrido hablado por las opciones. */
  const presentar = async () => {
    interrumpir();
    setPantalla("menu");
    setTurno(null);
    setPresentando(true);
    ocupado.current = true;
    if (!(await decir(INTRO, "saludando"))) return;
    for (const o of OPCIONES) {
      setDestacado(o.id);
      ordenar(MINI_DE_OPCION[o.id], tarjetas.current[o.id]);
      if (!(await decir(o.narracion))) return;
      recoger(MINI_DE_OPCION[o.id]);
    }
    setDestacado(null);
    setMirarA(null);
    setPresentando(false);
    await decir(CIERRE, "feliz");
    ocupado.current = false;
  };

  const cambiarVoz = (activa: boolean) => {
    vozRef.current = activa;
    setVozActiva(activa);
  };

  const activarVoz = () => {
    const nueva = !vozActiva;
    if (!nueva) interrumpir();
    cambiarVoz(nueva);
  };

  const preguntar = async (p: Pregunta, eco?: string, recienActivado = false) => {
    if (acceso.bloqueado && !recienActivado) {
      interrumpir();
      const e = acceso.estado;
      const motivo =
        e?.restantes === 0
          ? "Tu código ya usó todos sus mensajes."
          : e?.expira && new Date(e.expira) <= new Date()
            ? "Tu código venció."
            : null;
      setTurno(null);
      setSugerencias([]);
      setPedirCodigo({ motivo, pendiente: p });
      void decir(`${motivo ? `${motivo} ` : ""}Para responderte con IA necesito un código de acceso. Escríbelo abajo.`, "atento");
      return;
    }
    setPedirCodigo(null);
    interrumpir();
    ocupado.current = true;
    setCargando(true);
    setTurno(null);
    setSugerencias([]);
    setInforme(null);
    setFoto(null);
    setPantalla("respuesta");
    setAnimo("pensando");
    setDice(eco ? `Dijiste: «${eco}»` : "");
    setVisible(eco ? `Dijiste: «${eco}»` : "");
    setHilo((h) => [...h, { rol: "usuario", texto: p.mensaje }]);
    // Con skill se usa el orquestador (muestra la skill de atención); lo demás va al agente con memoria.
    const conMemoria = !p.skill && ses.listo;
    // La pregunta llega primero al Clasificador (en el siguiente cuadro: el globo ya está pintado).
    requestAnimationFrame(() => ordenar("clasificador", burbuja.current, "Clasificador: entiende la intención", "encima"));
    // Los minis trabajan con los modelos reales en paralelo a la respuesta (no gastan tokens).
    const pInforme: Promise<InformeMinis | null> = fetch("/api/asistente/minis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensaje: p.mensaje }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<InformeMinis>) : null))
      .catch(() => null);
    let respondio = false;
    void pInforme.then((inf) => {
      if (!inf) return;
      setInforme(inf);
      const h = hallazgos(inf).clasificador;
      // Solo mientras la respuesta no ha llegado: después el Clasificador ya volvió a su puesto.
      if (h && !respondio) ordenar("clasificador", burbuja.current, `Clasificador: ${h}`, "encima");
    });
    try {
      const res = await fetch("/api/asistente/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cabecerasAcceso() },
        body: JSON.stringify(
          conMemoria
            ? { mensaje: p.mensaje, modo: "agente", conversacion_id: ses.activo, usuario_id: ses.usuarioId }
            : { mensaje: p.mensaje, modo: p.modo, skill: p.skill ?? null },
        ),
      });
      const data = await res.json().catch(() => null);
      respondio = true;
      setCargando(false);
      recoger("clasificador");
      if (res.status === 403) {
        // Código faltante, vencido o sin mensajes: se pide uno y la pregunta queda pendiente.
        setHilo((h) => h.slice(0, -1));
        void acceso.refrescar();
        setPedirCodigo({ motivo: data?.error ?? null, pendiente: p });
        await decir(data?.error ?? "Necesito un código de acceso para responderte con IA.", "atento");
        return;
      }
      if (!res.ok || !data) {
        setHilo((h) => h.slice(0, -1));
        await decir(data?.error ?? "No pude conectarme con el asistente. Intenta de nuevo en un momento.", "confundido");
        return;
      }
      void acceso.refrescar(); // mensajes con IA restantes
      const t = data as Turno;
      const respuesta = limpiar(t.respuesta);
      setTurno(t);
      setHilo((h) => [...h, { rol: "asistente", texto: respuesta }]);
      ses.titular(p.mensaje); // solo se lista la conversación cuando la API respondió
      if (typeof t.mensajes_en_memoria === "number") setMemoria(t.mensajes_en_memoria);
      setRecuerdos(null);
      const inf = await Promise.race([pInforme, new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
      const servicioCaso = servicioDe(p.mensaje);
      if (servicioCaso || inf?.atencion?.siniestro) setCaso({ mensaje: p.mensaje, servicio: servicioCaso });
      const guia = inf ? sugerenciasMinis(inf, t, !!foto) : sugerenciasGuia(t);
      setSugerencias(guia);
      // Si los minis tardaron más que la respuesta, sus sugerencias reemplazan las de la guía al llegar.
      if (!inf) {
        void pInforme.then((tarde) => {
          if (tarde) setSugerencias((prev) => [...sugerenciasMinis(tarde, t, !!foto), ...prev.filter((x) => x.origen === "ia")].slice(0, 6));
        });
      }
      void pedirIdeas(t, guia, inf?.clasificador.seccion ?? undefined);
      void despacharTraza(t, inf);
      const completo = await decir(respuesta, t.recomendaciones.length ? "feliz" : "atento", paraVoz(respuesta, t));
      recoger();
      if (completo) await proponerSiguiente();
      ocupado.current = false;
    } catch {
      setCargando(false);
      setHilo((h) => h.slice(0, -1));
      await decir("Se perdió la conexión con el asistente. ¿Lo intentamos otra vez?", "confundido");
    } finally {
      ocupado.current = false;
    }
  };

  /** Pide a la API las preguntas que genera la IA para la sección y las suma a las de la guía. */
  const pedirIdeas = async (t: Turno, guia: Sugerencia[], seccion?: string) => {
    if (acceso.estado?.obligatorio) return; // con código, las ideas de la IA gastarían otro mensaje: bastan las de los minis
    setBuscandoIdeas(true);
    try {
      const res = await fetch(`/api/asistente/sugerencias?seccion=${encodeURIComponent(seccion ?? seccionDe(t))}`);
      const data = (await res.json().catch(() => null)) as { preguntas?: string[] } | null;
      const vistas = new Set(guia.map((s) => s.texto.toLowerCase()));
      const ia: Sugerencia[] = (data?.preguntas ?? [])
        .filter((q) => !vistas.has(q.toLowerCase()) && q.toLowerCase() !== t.respuesta.toLowerCase())
        .slice(0, 2)
        .map((q) => ({ texto: q, origen: "ia", accion: { mensaje: q, modo: "conocimiento" }, detalle: "Pregunta frecuente generada por la IA con la base pública" }));
      if (ia.length) setSugerencias((actuales) => [...actuales, ...ia].slice(0, 6));
    } finally {
      setBuscandoIdeas(false);
    }
  };

  /** Los agentes de la traza vuelan, en su orden, a trabajar sobre la respuesta, con lo que encontraron. */
  const despacharTraza = async (t: Turno, inf: InformeMinis | null) => {
    const dicho = inf ? hallazgos(inf) : {};
    const vistos = new Set<IdMini>(["clasificador"]);
    const turnos: [IdMini, string][] = [];
    for (const paso of t.traza) {
      const id = MINI_DE_AGENTE[paso.agente];
      if (!id || vistos.has(id)) continue;
      vistos.add(id);
      turnos.push([id, dicho[id] ?? paso.accion]);
    }
    // Lo que un mini encontró aunque el agente no lo haya llamado (p. ej. Atención ante un siniestro).
    for (const id of ["recomendador", "atencion"] as IdMini[]) {
      if (!vistos.has(id) && dicho[id]) turnos.push([id, dicho[id] as string]);
    }
    // De a uno sobre el globo (así sus etiquetas no se tapan): llega, trabaja y deja el puesto al siguiente.
    let anterior: IdMini | null = null;
    for (const [id, texto] of turnos.slice(0, 3)) {
      if (anterior) flota.current?.volver(anterior);
      ordenar(id, burbuja.current, `${MINIS[id].nombre}: ${texto}`, "encima");
      anterior = id;
      await new Promise((r) => setTimeout(r, 1400));
    }
  };

  /** Después de responder, Conocimiento lleva las sugerencias y Yelo propone la primera. */
  const proponerSiguiente = async () => {
    await new Promise((r) => setTimeout(r, 350));
    if (!cajaSugerencias.current) return;
    const boton = cajaSugerencias.current.querySelector<HTMLButtonElement>("button[data-origen]");
    const origen = (boton?.dataset.origen ?? "conocimiento") as IdMini | "ia" | "guia";
    const mini: IdMini = origen === "ia" || origen === "guia" ? "conocimiento" : origen;
    const primera = boton?.dataset.texto;
    ordenar(mini, boton ?? cajaSugerencias.current, `${MINIS[mini].nombre}: propone el siguiente paso`);
    if (primera) await susurrar(`Mi mini-robot ${MINIS[mini].nombre} te sugiere: ${primera}`);
    await new Promise((r) => setTimeout(r, 2200));
    recoger(mini);
  };

  /** «Contactar mi aseguradora»: parte de lo que Yelo ya sabe (perfil, foto, último mensaje). */
  const abrirContacto = async (preferida?: string) => {
    const ultimo = caso?.mensaje ?? [...hilo].reverse().find((m) => m.rol === "usuario")?.texto ?? "";
    const pista = [ultimo, foto?.plan.nombre ?? ""].join(" ");
    const servicio = caso?.servicio ?? servicioDe(pista) ?? (foto?.plan.tipo === "siniestro" ? (/tr[aá]nsito|veh[ií]culo|choque/i.test(foto.plan.nombre) ? "autos" : "hogar") : null);
    const relato = ultimo.trim().replace(/^./, (c) => c.toUpperCase());
    const resumen = `Hola, les escribo desde Yellow Data.${relato ? ` ${relato}` : ""}`.slice(0, 1000);
    let inicial: AseguradoraInfo | null = null;
    if (preferida) {
      const lista = (await fetch("/api/asistente/aseguradoras").then((r) => (r.ok ? r.json() : [])).catch(() => [])) as AseguradoraInfo[];
      inicial = lista.find((a) => a.id === preferida) ?? null;
    } else if (ses.usuarioId) {
      const [perfil, lista] = await Promise.all([
        fetch(`/api/asistente/perfil?usuario_id=${encodeURIComponent(ses.usuarioId)}`).then((r) => r.json()).catch(() => null),
        fetch("/api/asistente/aseguradoras").then((r) => (r.ok ? r.json() : [])).catch(() => []),
      ]);
      const nombre = (perfil?.hechos as Record<string, string> | undefined)?.aseguradora?.toLowerCase();
      if (nombre) inicial = (lista as AseguradoraInfo[]).find((a) => a.nombre.toLowerCase() === nombre) ?? null;
    }
    setContacto((c) => ({ clave: (c?.clave ?? 0) + 1, inicial, recordada: !!inicial && !preferida, servicio, resumen }));
    void decir(
      inicial
        ? `${preferida ? "Bien, con" : "Según lo que me contaste antes, tu seguro es con"} ${inicial.nombre}${preferida ? "" : ". Si cambió, toca «Cambiar»"}. ¿Qué necesitas resolver? Te llevo a su canal oficial.`
        : "¿Con qué aseguradora tienes tu seguro? Te llevo a su WhatsApp o a su línea oficial.",
    );
  };

  /** «¿Qué aseguradoras cubren esto?»: el caso buscado en las páginas de todas las aseguradoras. */
  const abrirComparacion = () => {
    const consulta = caso?.mensaje ?? [...hilo].reverse().find((m) => m.rol === "usuario")?.texto ?? "";
    if (!consulta) return elegir(OPCIONES[0]);
    interrumpir();
    setTurno(null);
    setSugerencias([]);
    setComparacion((c) => ({ clave: (c?.clave ?? 0) + 1, consulta }));
    setPantalla("comparar");
    void decir("Mi mini-robot Conocimiento está buscando tu caso en las páginas de las aseguradoras…", "pensando");
  };

  /** Desde la comparación: la persona dice que tiene seguro con esa aseguradora. */
  const contactarDesdeComparacion = (id: string) => {
    interrumpir();
    setPantalla("aseguradora");
    void abrirContacto(id);
  };

  /** Guarda la aseguradora en el perfil de largo plazo: el agente la extrae de la frase (nunca pólizas ni cédulas). */
  const recordarAseguradora = (a: AseguradoraInfo, servicio: ServicioCanal) => {
    if (!ses.listo) return;
    const linea = servicio === "general" || servicio === "pqr" ? "" : ` de ${SERVICIOS.find((x) => x.id === servicio)?.nombre.toLowerCase() ?? servicio}`;
    const mensaje = `Tengo mi seguro${linea} con ${a.nombre}.`;
    if (acceso.bloqueado) return; // recordar pasa por el agente (LLM): sin código no se guarda
    void fetch("/api/asistente/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...cabecerasAcceso() },
      body: JSON.stringify({ mensaje, modo: "agente", conversacion_id: ses.activo, usuario_id: ses.usuarioId }),
    })
      .then((r) => {
        if (r.ok) {
          ses.titular(mensaje);
          setRecuerdos(null);
        }
      })
      .catch(() => null);
  };

  const usarSugerencia = (s: Sugerencia) => {
    if (s.accion === "perfil") return elegir(OPCIONES[1]);
    if (s.accion === "foto") return elegir(OPCIONES[4]);
    if (s.accion === "aseguradora") return elegir(OPCIONES[2]);
    if (s.accion === "comparar") return abrirComparacion();
    void preguntar(s.accion);
  };

  const elegir = (o: (typeof OPCIONES)[number]) => {
    interrumpir();
    if (typeof o.destino !== "string") return void preguntar(o.destino);
    setPantalla(o.destino);
    setTurno(null);
    if (o.destino === "foto") {
      setFoto(null);
      void decir("Sube o arrastra la foto del daño, del choque o de lo que quieras asegurar. Las personas se difuminan antes de analizarla.");
    }
    if (o.destino === "temas") void decir("¿Sobre cuál seguro quieres saber?");
    if (o.destino === "aseguradora") void abrirContacto();
    if (o.destino === "perfil") {
      setPaso(0);
      setFrases([]);
      void decir(PERFIL[0].pregunta);
    }
    if (o.destino === "libre")
      void decir(hilo.length ? "Sigo con el hilo de lo que hablamos. ¿Qué más quieres saber?" : "Cuéntame. Escribe tu pregunta o toca el micrófono y háblame.");
  };

  /** Foto → ¿qué hago?: Siniestros la lleva a la API (YOLO26L + lectura de la escena) y Yelo explica. */
  const analizarFoto = async (archivo: File) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type)) return void decir("La foto debe ser JPG, PNG o WebP.", "confundido");
    if (archivo.size > 8 * 1024 * 1024) return void decir("La foto pesa más de 8 MB. Prueba con una más liviana.", "confundido");
    interrumpir();
    ocupado.current = true;
    setFoto(null);
    setSugerencias([]);
    setAnalizando(archivo.name);
    setAnimo("pensando");
    void decir("Mi mini-robot Siniestros está revisando la foto…", "pensando");
    ordenar("siniestros", zonaFoto.current, "Siniestros: detecta objetos con YOLO26L y difumina personas", "encima");
    try {
      const datos = new FormData();
      datos.append("archivo", archivo);
      const res = await fetch("/api/asistente/foto", { method: "POST", body: datos, headers: acceso.estado?.valido ? cabecerasAcceso() : {} });
      const r = (await res.json().catch(() => null)) as (FotoOut & { error?: string }) | null;
      setAnalizando(null);
      if (!res.ok || !r) {
        recoger();
        await decir(r?.error ?? "No pude analizar la foto. Intenta de nuevo.", "confundido");
        return;
      }
      setFoto(r);
      void acceso.refrescar(); // mensajes con IA restantes
      ordenar("siniestros", zonaFoto.current, `Siniestros: ${r.detecciones.length} objetos en ${Math.round(r.tiempo_inferencia_ms)} ms`, "encima");
      const siguiente: Sugerencia[] = [];
      if (r.plan.pregunta) {
        siguiente.push({ texto: r.plan.pregunta, origen: "siniestros", accion: { mensaje: r.plan.pregunta, modo: "conocimiento" }, detalle: r.plan.nombre });
      }
      if (r.plan.tipo === "siniestro") {
        siguiente.push({
          texto: "¿Por dónde reporto el siniestro?", origen: "atencion",
          accion: { mensaje: "¿Por qué canales reporto un siniestro y qué necesito?", modo: "conocimiento", skill: "respuesta-cliente" },
        });
        siguiente.push({ texto: "Contactar a mi aseguradora", origen: "atencion", accion: "aseguradora", detalle: "WhatsApp o línea oficial de tu aseguradora" });
      }
      for (const p of r.recomendaciones.slice(0, 2)) {
        siguiente.push({ texto: `¿Me sirve el ${p.nombre}?`, origen: "recomendador", accion: { mensaje: `¿Qué cubre el ${p.nombre}?`, modo: "conocimiento" }, detalle: p.razon });
      }
      if (r.plan.tipo === "siniestro") siguiente.sort((a, b) => Number(b.accion === "aseguradora") - Number(a.accion === "aseguradora"));
      setSugerencias(siguiente);
      // Sin código el análisis es gratis (solo YOLO). Si YOLO no reconoce la foto no se llama a Claude;
      // con código válido, Claude entiende la escena y responde.
      const texto =
        r.plan.tipo === "ninguno" && !r.respuesta && !r.aviso
          ? "Con el análisis local no reconocí qué muestra la foto. Cuéntame qué pasó y te digo qué hacer; las fotos difíciles de hogar las revisará un administrador."
          : r.plan.tipo === "siniestro" && !r.respuesta
            ? limpiar(`${r.escena?.descripcion ?? r.plan.nombre} Parece un siniestro (${r.plan.nombre.toLowerCase()}). ¿Tu seguro es con alguna aseguradora en particular? Elige la tuya y te llevo a su WhatsApp o a su línea oficial.`)
            : limpiar(r.respuesta?.texto ?? r.aviso ?? r.escena?.descripcion ?? r.plan.nombre);
      const completo = await decir(texto, r.plan.tipo === "siniestro" ? "atento" : "feliz", paraVoz(texto));
      recoger();
      if (completo && siguiente.length) await proponerSiguiente();
    } catch {
      setAnalizando(null);
      recoger();
      await decir("Se perdió la conexión mientras analizaba la foto.", "confundido");
    } finally {
      ocupado.current = false;
    }
  };

  const responderPerfil = (frase: string) => {
    const nuevas = [...frases, frase];
    setFrases(nuevas);
    if (paso + 1 < PERFIL.length) {
      setPaso(paso + 1);
      void decir(PERFIL[paso + 1].pregunta);
      return;
    }
    const descripcion = nuevas.join(", ");
    void preguntar({ mensaje: `¿Qué seguro me recomiendas? ${descripcion[0].toUpperCase()}${descripcion.slice(1)}.`, modo: "recomendador" });
  };

  const escucharte = async () => {
    if (voz.escuchando) return voz.dejarDeEscuchar();
    interrumpir();
    setDice("Te escucho…");
    setVisible("Te escucho…");
    setAnimo("escuchando");
    const oido = await voz.escuchar();
    if (oido) void preguntar({ mensaje: oido, modo: "auto" }, oido);
    else void decir("No te escuché bien. Toca el micrófono e inténtalo de nuevo, o escríbeme.", "confundido");
  };

  const volver = () => {
    interrumpir();
    setPantalla("menu");
    setTurno(null);
    void decir(hilo.length ? "Puedes seguir esta conversación o elegir una opción." : "¿Qué más quieres saber? Elige una opción.");
  };

  const tocarRobot = () => {
    if (!presentando && pantalla === "menu" && toques.current === 0 && vozActiva) {
      toques.current += 1;
      return void presentar();
    }
    toques.current += 1;
    const respuestas = ["¡Me haces cosquillas!", "Aquí sigo para ayudarte.", "¿Exploramos un seguro?"];
    if (!presentando && !cargando) void decir(respuestas[toques.current % respuestas.length], "feliz");
  };

  const enviarLibre = (e: React.FormEvent) => {
    e.preventDefault();
    const m = texto.trim();
    if (!m || cargando) return;
    setTexto("");
    void preguntar({ mensaje: m, modo: "auto" });
  };

  // Si la persona se queda quieta en el menú, Yelo vuela a una opción y la propone (máximo dos veces).
  const proponerRef = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    proponerRef.current = () => {
      if (ocupado.current || pantalla !== "menu" || propuestas.current >= 2) return;
      const p = PROPUESTAS[propuestas.current % PROPUESTAS.length];
      propuestas.current += 1;
      ocupado.current = true;
      setDestacado(p.id);
      ordenar(MINI_DE_OPCION[p.id], tarjetas.current[p.id]);
      void decir(p.frase, "saludando").then(() => {
        setDestacado(null);
        recoger(MINI_DE_OPCION[p.id]);
        ocupado.current = false;
      });
    };
  });
  React.useEffect(() => {
    if (pantalla !== "menu" || presentando || cargando) return;
    let espera = setTimeout(() => proponerRef.current(), 16000);
    const reiniciar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => proponerRef.current(), 16000);
    };
    window.addEventListener("pointerdown", reiniciar);
    window.addEventListener("keydown", reiniciar);
    window.addEventListener("scroll", reiniciar, { passive: true });
    return () => {
      clearTimeout(espera);
      window.removeEventListener("pointerdown", reiniciar);
      window.removeEventListener("keydown", reiniciar);
      window.removeEventListener("scroll", reiniciar);
    };
  }, [pantalla, presentando, cargando]);

  const ultimaPregunta = hilo.map((m) => m.rol).lastIndexOf("usuario");
  const anteriores = (turno || cargando) && ultimaPregunta >= 0 ? hilo.slice(0, ultimaPregunta) : hilo;
  const conVozHablando = vozActiva && voz.hablando;
  const leido = conVozHablando ? Math.min(voz.caracter, dice.length) : visible.length;

  return (
    <section ref={seccion} className="theme-navy relative overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_60%_at_28%_45%,rgb(94_230_224/0.10),transparent_70%)]" />
      <div className="relative mx-auto grid min-h-[calc(100svh-7rem)] max-w-6xl items-center gap-6 px-4 py-8 sm:px-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-10 md:py-14">
        {/* Robot y controles de voz */}
        <div className="relative flex flex-col items-center">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[38%] h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgb(120_150_210/0.28),transparent_68%)] md:h-96 md:w-96" />
          <div ref={casa} className="relative z-10 flex w-40 justify-center sm:w-52 md:w-64">
            <Robot
              animo={cargando ? "pensando" : voz.escuchando ? "escuchando" : animo}
              mirarA={mirarA}
              senalar={orden ? 1 : null}
              onToque={tocarRobot}
              className="h-auto w-full"
            />
          </div>
          <FlotaMinis ref={flota} casa={casa} libre={libre} />
          <p aria-live="polite" className="relative z-10 mt-1 h-5 text-xs text-muted-foreground">
            {orden && <span>Yelo ordena · {orden}</span>}
          </p>
          <div className="relative z-10 mt-4 flex flex-wrap items-center justify-center gap-2">
            {presentando ? (
              <button type="button" onClick={interrumpir} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-foreground hover:border-primary/60">
                <Square className="h-3.5 w-3.5" /> Detener
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  // La voz arranca dentro de este mismo clic: los navegadores lo exigen.
                  if (voz.puedeHablar) cambiarVoz(true);
                  void presentar();
                }}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" /> {voz.puedeHablar ? "Escuchar a Yelo" : "Ver lo que hace Yelo"}
              </button>
            )}
            {voz.puedeHablar && (
              <button
                type="button" onClick={activarVoz} aria-pressed={vozActiva}
                aria-label={vozActiva ? "Silenciar a Yelo" : "Activar la voz de Yelo"}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border text-foreground hover:border-primary/60"
              >
                {vozActiva ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            )}
            {voz.puedeHablar && (
              <button
                type="button" onClick={() => setPanelVoz((v) => !v)} aria-expanded={panelVoz} aria-controls="panel-voz"
                aria-label="Elegir la voz de Yelo"
                className={`flex h-9 w-9 items-center justify-center rounded-full border text-foreground ${panelVoz ? "border-primary/60 bg-primary/10" : "border-border hover:border-primary/60"}`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            )}
            {voz.puedeEscuchar && (
              <button
                type="button" onClick={() => void escucharte()} aria-pressed={voz.escuchando}
                aria-label={voz.escuchando ? "Dejar de escuchar" : "Hablarle a Yelo"}
                className={`flex h-9 w-9 items-center justify-center rounded-full border text-foreground ${voz.escuchando ? "border-[#5EE6E0] bg-[#5EE6E0]/15" : "border-border hover:border-primary/60"}`}
              >
                <Mic className="h-4 w-4" />
              </button>
            )}
          </div>
          {panelVoz && voz.puedeHablar && (
            <div id="panel-voz" className="relative z-10 mt-3 w-full max-w-xs space-y-3 rounded-2xl border border-border bg-card p-4 text-sm text-foreground">
              {voz.voces.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Tu navegador no tiene voces en español. En macOS se instalan en Ajustes del Sistema → Accesibilidad →
                  Contenido leído → Voz del sistema → Gestionar voces.
                </p>
              ) : (
                <label className="block">
                  <span className="mb-1 block text-xs text-muted-foreground">Voz ({voz.voces.length} en español)</span>
                  <select
                    value={voz.ajustes.nombre ?? ""}
                    onChange={(e) => voz.ajustar({ nombre: e.target.value })}
                    className="w-full rounded-lg border border-border bg-secondary px-2 py-1.5 text-sm text-foreground"
                  >
                    {voz.voces.map((v) => (
                      <option key={v.name} value={v.name} className="bg-[#14203d]">
                        {v.name} · {v.lang}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block">
                <span className="mb-1 flex justify-between text-xs text-muted-foreground">
                  Velocidad <span>{voz.ajustes.ritmo.toFixed(2)}</span>
                </span>
                <input
                  type="range" min={0.8} max={1.2} step={0.05} value={voz.ajustes.ritmo}
                  onChange={(e) => voz.ajustar({ ritmo: Number(e.target.value) })}
                  className="w-full accent-[#E3A62F]"
                />
              </label>
              <label className="block">
                <span className="mb-1 flex justify-between text-xs text-muted-foreground">
                  Tono <span>{voz.ajustes.tono.toFixed(2)}</span>
                </span>
                <input
                  type="range" min={0.8} max={1.2} step={0.05} value={voz.ajustes.tono}
                  onChange={(e) => voz.ajustar({ tono: Number(e.target.value) })}
                  className="w-full accent-[#E3A62F]"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  cambiarVoz(true);
                  void decir("Hola, soy Yelo. Así sueno con esta voz. ¿Te gusta?", "feliz");
                }}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
              >
                <Play className="h-3 w-3" /> Probar esta voz
              </button>
            </div>
          )}
        </div>

        {/* Diálogo y opciones */}
        <div className="min-w-0">
          {ses.listo && (
            <div className="mb-3 rounded-2xl border border-border bg-secondary/60 text-sm text-foreground">
              <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                <Brain className="h-4 w-4 text-[#5EE6E0]" aria-hidden />
                <label className="sr-only" htmlFor="hilo-activo">Conversación</label>
                <select
                  id="hilo-activo" value={ses.activo} onChange={(e) => cambiarConversacion(e.target.value)}
                  className="min-w-0 max-w-[14rem] flex-1 truncate rounded-lg border border-border bg-card px-2 py-1 text-xs text-foreground"
                >
                  {!ses.hilos.some((h) => h.id === ses.activo) && <option value={ses.activo}>Conversación nueva</option>}
                  {ses.hilos.map((h) => (
                    <option key={h.id} value={h.id} className="bg-[#14203d]">{h.titulo}</option>
                  ))}
                </select>
                <span className="text-xs text-muted-foreground" title="Mensajes guardados por el agente en su memoria de corto plazo (checkpointer)">
                  {memoria} {memoria === 1 ? "mensaje" : "mensajes"} en memoria
                </span>
                {acceso.estado?.obligatorio && acceso.estado.valido && typeof acceso.estado.restantes === "number" && (
                  <span
                    className="rounded-full border border-primary/40 px-2 py-0.5 text-[11px] text-primary"
                    title={acceso.estado.expira ? `Tu código vence ${new Date(acceso.estado.expira).toLocaleString("es-CO")}` : undefined}
                  >
                    {acceso.estado.restantes} con IA
                  </span>
                )}
                <span className="ml-auto flex items-center gap-1">
                  <button type="button" onClick={nuevaConversacion} title="Nueva conversación" aria-label="Nueva conversación"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-border hover:border-primary/60">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => void borrarConversacion()} disabled={!hilo.length} title="Borrar esta conversación de la memoria"
                    aria-label="Borrar esta conversación de la memoria"
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-border hover:border-primary/60 disabled:opacity-40">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => void verRecuerdos()} aria-expanded={!!recuerdos} title="Lo que Yelo recuerda de ti entre conversaciones (memoria de largo plazo)"
                    className={`rounded-full border px-2.5 py-1 text-xs ${recuerdos ? "border-[#5EE6E0]/60 bg-[#5EE6E0]/10" : "border-border hover:border-primary/60"}`}>
                    Recuerdos
                  </button>
                </span>
              </div>
              {recuerdos && (
                <div className="border-t border-border px-3 py-2 text-xs">
                  {Object.keys(recuerdos).length === 0 ? (
                    <p className="text-muted-foreground">Aún no recuerdo nada de ti. Cuéntame tu perfil y lo guardo para tus próximas conversaciones.</p>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {Object.entries(recuerdos).map(([k, v]) => (
                        <span key={k} className="rounded-full bg-[#5EE6E0]/10 px-2 py-0.5 text-[#5EE6E0]">{k}: {v}</span>
                      ))}
                      <button type="button" onClick={() => void olvidarme()} className="ml-auto text-muted-foreground underline hover:text-foreground">
                        Olvidar mis datos
                      </button>
                    </div>
                  )}
                </div>
              )}
              {anteriores.length > 0 && (
                <ol aria-label="Mensajes anteriores" className="max-h-44 space-y-1.5 overflow-y-auto border-t border-border px-3 py-2">
                  {anteriores.map((m, i) => (
                    <li key={i} ref={i === anteriores.length - 1 ? finHilo : undefined}
                      className={`max-w-[85%] rounded-xl px-3 py-1.5 text-xs leading-snug ${m.rol === "usuario" ? "ml-auto bg-primary/15 text-foreground" : "bg-card text-muted-foreground"}`}>
                      <span className="line-clamp-3">{limpiar(m.texto)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          <div ref={burbuja} aria-live="polite" className="relative rounded-3xl border border-border bg-card px-6 py-5 text-card-foreground shadow-xl">
            <span className="absolute -left-2 top-10 hidden h-4 w-4 rotate-45 border-b border-l border-border bg-card md:block" />
            {cargando && !dice ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Buscando en la información pública…
              </p>
            ) : (
              <p className="whitespace-pre-line text-[15px] leading-relaxed">
                <span>{dice.slice(0, leido)}</span>
                <span className={conVozHablando ? "text-muted-foreground" : "opacity-0"}>{dice.slice(leido) || "."}</span>
              </p>
            )}
            {cargando && dice && (
              <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando en la información pública…
              </p>
            )}

            {turno && !cargando && leido >= dice.length && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 space-y-3">
                {turno.recomendaciones.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-semibold text-primary">Te recomiendo</p>
                    <div className="flex flex-wrap gap-2">
                      {turno.recomendaciones.map((r) => (
                        <span key={r.product_id} title={r.razon || undefined} className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs">
                          {r.nombre}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {turno.fuentes.length > 0 && (
                  <div>
                    <p className="mb-1 text-xs font-semibold text-muted-foreground">Fuentes oficiales</p>
                    <ul className="space-y-1">
                      {turno.fuentes.slice(0, 4).map((f) => (
                        <li key={f}>
                          <a href={f} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                            {rutaCorta(f)} <ExternalLink className="h-3 w-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {informe && informe.conocimiento.paginas.some((pg) => !turno.fuentes.includes(pg.url)) && (
                  <div>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: MINIS.conocimiento.color }} />
                      Conocimiento también encontró
                    </p>
                    <ul className="space-y-1">
                      {informe.conocimiento.paginas.filter((pg) => !turno.fuentes.includes(pg.url)).map((pg) => (
                        <li key={pg.url}>
                          <a href={pg.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                            {pg.titulo} <ExternalLink className="h-3 w-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </motion.div>
            )}
          </div>

          {((pantalla === "respuesta" && !cargando && turno) || (pantalla === "foto" && foto)) && leido >= dice.length && (sugerencias.length > 0 || buscandoIdeas) && (
            <motion.div
              ref={cajaSugerencias}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 rounded-2xl border border-primary/30 bg-primary/[0.06] px-4 py-3"
            >
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Sparkles className="h-3.5 w-3.5" /> Tus mini-robots sugieren
                {buscandoIdeas && <Loader2 className="ml-1 h-3 w-3 animate-spin text-muted-foreground" aria-label="La IA está preparando más sugerencias" />}
              </p>
              <div className="flex flex-wrap gap-2">
                {sugerencias.map((sg) => (
                  <button
                    key={sg.texto}
                    type="button"
                    data-origen={sg.origen}
                    data-texto={sg.texto}
                    title={sg.detalle}
                    onClick={() => usarSugerencia(sg)}
                    onMouseEnter={(e) => enfocar(e.currentTarget)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1.5 text-left text-xs text-foreground transition-colors hover:border-primary/60"
                  >
                    {sg.origen !== "ia" && sg.origen !== "guia" && (
                      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: MINIS[sg.origen].color }} />
                    )}
                    {sg.texto}
                    {sg.origen !== "ia" && sg.origen !== "guia" && (
                      <span className="sr-only">(sugerida por {MINIS[sg.origen].nombre})</span>
                    )}
                    {sg.origen === "ia" && (
                      <span title="Sugerida por la IA a partir de la base pública" className="rounded-full bg-[#5EE6E0]/15 px-1.5 text-[10px] font-semibold text-[#5EE6E0]">IA</span>
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          <div className="mt-5">
            {/* Con un hilo guardado, se puede seguir esa conversación desde el menú (sin abrir otra). */}
            {pantalla === "menu" && hilo.length > 0 && !presentando && (
              <form onSubmit={enviarLibre} className="mb-3 rounded-2xl border border-[#5EE6E0]/40 bg-[#5EE6E0]/[0.06] p-2">
                <p className="px-2 pb-1.5 pt-0.5 text-xs font-semibold text-[#5EE6E0]">Seguir esta conversación</p>
                <div className="flex items-center gap-2">
                  <input
                    value={texto} maxLength={800} onChange={(e) => setTexto(e.target.value)}
                    onFocus={() => setAnimo("atento")}
                    placeholder="Yelo recuerda lo que hablaron: escribe tu siguiente pregunta"
                    aria-label="Siguiente pregunta en esta conversación"
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                  />
                  <button type="submit" disabled={!texto.trim() || cargando} aria-label="Enviar en esta conversación"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40">
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}
            <AnimatePresence mode="wait">
              {pantalla === "menu" && (
                <motion.ul key="menu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid gap-2.5 sm:grid-cols-2">
                  {OPCIONES.map((o) => {
                    const on = destacado === o.id;
                    return (
                      <li key={o.id}>
                        <button
                          ref={(el) => {
                            tarjetas.current[o.id] = el;
                          }}
                          type="button"
                          onClick={() => elegir(o)}
                          onMouseEnter={(e) => !presentando && enfocar(e.currentTarget)}
                          onMouseLeave={() => !presentando && enfocar(null)}
                          onFocus={(e) => !presentando && enfocar(e.currentTarget)}
                          onBlur={() => !presentando && enfocar(null)}
                          className={`flex w-full items-start gap-3 rounded-2xl border px-4 py-3 text-left text-foreground transition-[border-color,background-color,box-shadow] duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                            on
                              ? "border-primary bg-primary/12 shadow-[0_0_0_4px_rgb(227_166_47/0.18)]"
                              : "border-border bg-secondary hover:border-primary/50"
                          }`}
                        >
                          <o.icono className={`mt-0.5 h-5 w-5 shrink-0 ${on ? "text-primary" : "text-primary/80"}`} />
                          <span>
                            <span className="block text-sm font-semibold">{o.titulo}</span>
                            <span className="block text-xs text-muted-foreground">{o.ayuda}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </motion.ul>
              )}

              {pedirCodigo && (
                <CodigoAcceso
                  key="codigo"
                  activar={acceso.activar}
                  motivo={pedirCodigo.motivo}
                  alListo={() => {
                    const pendiente = pedirCodigo.pendiente;
                    setPedirCodigo(null);
                    if (pendiente) void preguntar(pendiente, undefined, true);
                    else void decir("Listo, código activado. ¿Qué quieres saber?", "feliz");
                  }}
                />
              )}

              {pantalla === "temas" && (
                <motion.div key="temas" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-wrap gap-2">
                  {TEMAS.map((t) => (
                    <button key={t.nombre} type="button" onClick={() => void preguntar({ mensaje: t.pregunta, modo: "conocimiento" })}
                      className="rounded-full border border-border bg-secondary px-4 py-2 text-sm text-foreground transition-colors hover:border-primary/60">
                      {t.nombre}
                    </button>
                  ))}
                </motion.div>
              )}

              {pantalla === "foto" && (
                <motion.div key="foto" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
                  <label
                    ref={zonaFoto}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const archivo = e.dataTransfer.files[0];
                      if (archivo && !analizando) void analizarFoto(archivo);
                    }}
                    className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center text-sm transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-primary ${
                      analizando ? "border-[#E86BD3]/70 bg-[#E86BD3]/[0.06]" : "border-border bg-secondary hover:border-primary/60"
                    }`}
                  >
                    <input
                      type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!analizando}
                      onChange={(e) => {
                        const archivo = e.target.files?.[0];
                        if (archivo) void analizarFoto(archivo);
                        e.target.value = "";
                      }}
                    />
                    {analizando ? (
                      <span className="flex items-center gap-2 text-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Analizando «{analizando}»…</span>
                    ) : (
                      <>
                        <Camera className="h-6 w-6 text-primary" aria-hidden />
                        <span className="font-semibold text-foreground">{foto ? "Analizar otra foto" : "Sube o arrastra una foto"}</span>
                        <span className="text-xs text-muted-foreground">JPG o PNG, hasta 8 MB. No subas fotos de documentos.</span>
                      </>
                    )}
                  </label>
                  {foto && <ResultadoFoto r={foto} />}
                </motion.div>
              )}

              {pantalla === "respuesta" && !cargando && caso && leido >= dice.length && (
                <motion.div
                  key="caso" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-[#FF8A5B]/40 bg-[#FF8A5B]/[0.06] px-4 py-3"
                >
                  <p className="text-sm font-semibold text-foreground">¿Ya tienes un seguro para esto?</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Lo que te expliqué sale de la información pública. Si cubre o no tu caso lo decide tu póliza, y eso solo te lo confirma tu aseguradora.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button" onClick={() => elegir(OPCIONES[2])}
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                    >
                      <Phone className="h-4 w-4" /> Sí, contactar a mi aseguradora
                    </button>
                    <button
                      type="button" onClick={abrirComparacion}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-4 py-2 text-sm text-foreground hover:border-primary/60"
                    >
                      <BookOpen className="h-4 w-4" /> No sé o no tengo: ver qué aseguradoras lo cubren
                    </button>
                  </div>
                </motion.div>
              )}

              {pantalla === "comparar" && comparacion && (
                <CoberturaMercado
                  key={comparacion.clave}
                  consulta={comparacion.consulta}
                  decir={(t) => void decir(t, "feliz")}
                  contactar={(o) => contactarDesdeComparacion(o.aseguradora)}
                  alListo={(el, n) => {
                    if (!n) return;
                    ordenar("conocimiento", el, `Conocimiento: ${n} aseguradoras con información`, "encima");
                    setTimeout(() => recoger("conocimiento"), 3500);
                  }}
                />
              )}

              {pantalla === "aseguradora" && contacto && (
                <ContactoAseguradora
                  key={contacto.clave}
                  inicial={contacto.inicial}
                  recordada={contacto.recordada}
                  servicioSugerido={contacto.servicio}
                  resumenInicial={contacto.resumen}
                  decir={(t) => void decir(t, "feliz")}
                  recordar={recordarAseguradora}
                  alListo={(el, nombre) => {
                    ordenar("atencion", el, `Atención: canales oficiales de ${nombre}`, "encima");
                    setTimeout(() => recoger("atencion"), 3500);
                  }}
                />
              )}

              {pantalla === "perfil" && (
                <motion.div key={`perfil-${paso}`} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }}>
                  <div className="mb-3 flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={PERFIL.length} aria-valuenow={paso + 1} aria-label="Preguntas del perfil">
                    {PERFIL.map((p, i) => (
                      <span key={p.clave} className={`h-1.5 flex-1 rounded-full ${i <= paso ? "bg-primary" : "bg-secondary"}`} />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {PERFIL[paso].opciones.map((o) => (
                      <button key={o.etiqueta} type="button" onClick={() => responderPerfil(o.frase)}
                        className="rounded-full border border-border bg-secondary px-4 py-2 text-sm text-foreground transition-colors hover:border-primary/60">
                        {o.etiqueta}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {(pantalla === "libre" || (pantalla === "respuesta" && !cargando)) && (
                <motion.form key="libre" onSubmit={enviarLibre} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-2 rounded-2xl border border-border bg-secondary p-2">
                  <input
                    ref={entrada} autoFocus={pantalla === "libre"} value={texto} maxLength={800} onChange={(e) => setTexto(e.target.value)}
                    onFocus={() => setAnimo("atento")}
                    placeholder={hilo.length ? "Sigue preguntando: Yelo recuerda esta conversación" : "Ej.: ¿El seguro de hogar cubre inundaciones?"}
                    aria-label="Tu pregunta para Yelo"
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground"
                  />
                  <button type="submit" disabled={!texto.trim() || cargando} aria-label="Enviar pregunta"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40">
                    <Send className="h-4 w-4" />
                  </button>
                </motion.form>
              )}
            </AnimatePresence>

            {pantalla !== "menu" && (
              <div className="mt-4 flex flex-wrap gap-4">
                <button type="button" onClick={volver} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                  <ArrowLeft className="h-4 w-4" /> Volver a las opciones
                </button>
                {pantalla === "respuesta" && !cargando && (
                  <button type="button" onClick={() => entrada.current?.focus()} className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
                    <MessageCircle className="h-4 w-4" /> Preguntar algo más
                  </button>
                )}
              </div>
            )}
            <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground">
              Proyecto académico con información pública: Yelo no reemplaza a un asesor. La voz y el dictado los pone tu
              navegador; no escribas ni digas datos personales.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

const PLANES: Record<FotoOut["plan"]["tipo"], string> = {
  siniestro: "Siniestro: qué hacer ahora",
  asegurar: "Un bien que puedes asegurar",
  documento: "Documento: no se procesa",
  ninguno: "Sin una situación de seguros clara",
};

/** Foto ya difuminada por la API con las cajas de YOLO26L y el plan que propone el asistente. */
function ResultadoFoto({ r }: { r: FotoOut }) {
  const lado = Math.max(r.ancho, r.alto);
  const grosor = Math.max(2, Math.round(lado / 300));
  const letra = Math.max(14, Math.round(lado / 45));
  return (
    <div className="grid gap-3 rounded-2xl border border-border bg-card p-3 text-card-foreground sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <figure>
        {r.imagen_jpeg_b64 ? (
          <svg viewBox={`0 0 ${r.ancho} ${r.alto}`} role="img" aria-label={`Foto con ${r.detecciones.length} objetos detectados`} className="h-auto w-full rounded-xl">
            <image href={`data:image/jpeg;base64,${r.imagen_jpeg_b64}`} width={r.ancho} height={r.alto} />
            {r.detecciones.map((d, i) => {
              const { x_min, y_min, x_max, y_max } = d.caja;
              const texto = `${d.etiqueta} ${pct(d.confianza)}`;
              return (
                <g key={`${d.clase}-${i}`}>
                  <rect x={x_min} y={y_min} width={x_max - x_min} height={y_max - y_min} fill="none" stroke="#E86BD3" strokeWidth={grosor} />
                  <rect x={x_min} y={Math.max(0, y_min - letra * 1.4)} width={texto.length * letra * 0.6} height={letra * 1.4} fill="#E86BD3" />
                  <text x={x_min + 4} y={Math.max(letra, y_min - letra * 0.35)} fontSize={letra} fill="#0B1530" fontWeight={600}>{texto}</text>
                </g>
              );
            })}
          </svg>
        ) : (
          <div className="flex aspect-video items-center justify-center rounded-xl bg-secondary text-xs text-muted-foreground">Sin vista previa</div>
        )}
        <figcaption className="mt-1.5 text-[11px] text-muted-foreground">
          YOLO26L: {Math.round(r.tiempo_inferencia_ms)} ms · personas difuminadas: {r.personas_difuminadas}
        </figcaption>
      </figure>
      <div className="space-y-2 text-sm">
        <p className="font-semibold text-foreground">{PLANES[r.plan.tipo]}</p>
        <p className="text-muted-foreground">{r.plan.nombre}</p>
        {r.escena && <p className="text-xs text-muted-foreground">Escena: {r.escena.descripcion} (confianza {r.escena.confianza})</p>}
        {r.aviso && <p className="rounded-lg bg-[#FF8A5B]/10 px-2 py-1 text-xs text-[#FF8A5B]">{r.aviso}</p>}
        {r.detecciones.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Objetos detectados">
            {r.detecciones.map((d, i) => (
              <li key={`${d.clase}-${i}`} className="rounded-full border border-[#E86BD3]/40 px-2 py-0.5 text-xs">
                {d.etiqueta} · {pct(d.confianza)}
              </li>
            ))}
          </ul>
        )}
        {r.respuesta && r.respuesta.fuentes.length > 0 && (
          <ul className="space-y-1">
            {r.respuesta.fuentes.slice(0, 3).map((u) => (
              <li key={u}>
                <a href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                  {rutaCorta(u)} <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
