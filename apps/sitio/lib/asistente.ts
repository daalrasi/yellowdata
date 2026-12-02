/**
 * Contratos y utilidades del chat del Asistente Seguros Bolívar.
 * El front habla con las rutas /api/asistente/*, que reenvían a la API FastAPI del repositorio
 * advanced-ai-lab (ASSISTANT_API_URL). Los tipos replican los modelos Pydantic de view/schemas.py.
 */

export type Modo = "auto" | "conocimiento" | "recomendador" | "clasificador" | "agente";

export interface Paso {
  agente: string;
  accion: string;
  detalle: string;
  ms: number;
}

export interface Recomendacion {
  product_id: string;
  nombre: string;
  linea: string;
  razon: string;
}

export interface Turno {
  respuesta: string;
  intencion: string;
  confianza: number;
  herramienta: string;
  seccion?: string | null;
  perfil?: Record<string, string | boolean>;
  fuentes: string[];
  recomendaciones: Recomendacion[];
  skill?: string | null;
  traza: Paso[];
  /** Solo en modo agente: salida estructurada RespuestaAgente. */
  confianza_etiqueta?: "alta" | "media" | "baja";
  requiere_asesor?: boolean;
  /** Solo en modo agente: mensajes guardados en el checkpointer para esta conversación. */
  mensajes_en_memoria?: number;  /** "en-vivo": respondió la API con agentes; "local": búsqueda en la base pública del sitio, sin LLM. */
  origen?: "en-vivo" | "local";
}

/** Mensaje guardado en la memoria del agente (agente.historial). */
export interface MensajeHilo {
  rol: "usuario" | "asistente";
  texto: string;
}

export interface SkillInfo {
  nombre: string;
  descripcion: string;
  licencia?: string | null;
}

export interface ChatRequest {
  mensaje: string;
  modo: Modo;
  skill?: string | null;
  cliente_id?: string | null;
  conversacion_id?: string | null;
  usuario_id?: string | null;
}

/** Ids de conversación y usuario que acepta la API. */
export const ID_SEGURO = /^[A-Za-z0-9_-]{6,64}$/;

/** URL base de la API FastAPI (sin barra final) o null si no está configurada. */
export function assistantApiUrl(): string | null {
  const url = process.env.ASSISTANT_API_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

/** Límite de uso por IP en memoria del proceso: protege el saldo de tokens del equipo. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = Number(process.env.ASSISTANT_RATE_LIMIT ?? 15);
const g = globalThis as unknown as { __chatHits?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__chatHits ??= new Map());

export function allowRequest(ip: string, now: number = Date.now()): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_REQUESTS) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

/* ---------------- JSON-RPC 2.0 hacia la API FastAPI (POST /rpc) ---------------- */

export class RpcError extends Error {
  constructor(
    public code: number,
    message: string,
    public data?: unknown,
  ) {
    super(message);
  }
}

let rpcId = 0;

/** Encabezado con el código de acceso para lo que gasta tokens (SPEC-072). */
export const CODIGO_HEADER = "X-Codigo-Acceso";
const CODIGO_VALIDO = /^[A-Za-z0-9 -]{4,40}$/;

/** El código que mandó el navegador, si tiene forma de código (nunca se registra en logs). */
export function codigoDe(request: Request): string | undefined {
  const c = request.headers.get(CODIGO_HEADER)?.trim();
  return c && CODIGO_VALIDO.test(c) ? c : undefined;
}

/** Llama un método JSON-RPC 2.0 y devuelve `result`, o lanza RpcError con el código del estándar. */
export async function rpc<T>(
  api: string,
  method: string,
  params: Record<string, unknown>,
  timeoutMs = 90_000,
  codigo?: string,
): Promise<T> {
  const res = await fetch(`${api}/rpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(codigo ? { [CODIGO_HEADER]: codigo } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", method, params, id: ++rpcId }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await res.json().catch(() => null);
  if (!body || body.jsonrpc !== "2.0") throw new RpcError(-32603, "Respuesta RPC inválida.");
  if (body.error) {
    const detalle = Array.isArray(body.error.data) ? body.error.data[0]?.mensaje : null;
    throw new RpcError(body.error.code, String(detalle ?? body.error.message).replace(/^Value error, /, ""), body.error.data);
  }
  return body.result as T;
}

/** Código JSON-RPC → estado HTTP para el navegador. */
export function httpStatus(code: number): number {
  if (code === -32602 || code === -32600) return 422;
  if (code === -32601 || code === -32001) return 404;
  if (code === -32002) return 503;
  if (code === -32003) return 403; // código de acceso faltante, vencido o agotado (SPEC-072)
  return 500;
}

export interface TurnoAgente {
  conversacion_id: string;
  salida: {
    respuesta: string;
    fuentes: string[];
    intencion: string;
    confianza: "alta" | "media" | "baja";
    productos_recomendados: string[];
    requiere_asesor: boolean;
  };
  pasos: { tool: string; argumentos: Record<string, unknown>; resultado: string }[];
  fuentes_descartadas: string[];
  mensajes_en_memoria: number;
}

const CONFIANZA = { alta: 0.9, media: 0.6, baja: 0.3 } as const;

/** Tool del agente → agente de la traza (así cada mini-robot sabe cuándo le toca). */
const AGENTE_DE_TOOL: Record<string, string> = {
  clasificar_intencion: "clasificador",
  buscar_conocimiento: "conocimiento",
  recomendar_seguros: "recomendador",
};

/** Adapta la salida estructurada del agente al formato de turno que pinta el chat. */
export function turnoDesdeAgente(t: TurnoAgente): Turno {
  const traza: Paso[] = t.pasos.map((p) => ({
    agente: AGENTE_DE_TOOL[p.tool] ?? "tool",
    accion: p.tool,
    detalle: Object.entries(p.argumentos)
      .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
      .join(", "),
    ms: 0,
  }));
  traza.push({
    agente: "memoria",
    accion: "checkpoint SQLite",
    detalle: `${t.mensajes_en_memoria} mensajes en la conversación${t.fuentes_descartadas.length ? ` · ${t.fuentes_descartadas.length} fuente(s) no verificadas descartadas` : ""}`,
    ms: 0,
  });
  return {
    respuesta: t.salida.respuesta,
    intencion: t.salida.intencion,
    confianza: CONFIANZA[t.salida.confianza],
    confianza_etiqueta: t.salida.confianza,
    herramienta: "agente",
    fuentes: t.salida.fuentes,
    recomendaciones: t.salida.productos_recomendados.map((nombre, i) => ({
      product_id: `agente-${i}`,
      nombre,
      linea: "recomendado",
      razon: "",
    })),
    requiere_asesor: t.salida.requiere_asesor,
    mensajes_en_memoria: t.mensajes_en_memoria,
    traza,
  };
}

/* ---- Informe de los mini-robots: datos reales de la base pública, sin gastar tokens ---- */

export interface PaginaOficial {
  titulo: string;
  url: string;
  seccion: string;
}

export interface ProductoSugerido {
  product_id: string;
  nombre: string;
  linea: string;
  razon: string;
}

/** Lo que encontró cada mini para un mensaje (POST /api/asistente/minis). */
export interface InformeMinis {
  clasificador: {
    intencion: string;
    confianza: number;
    seccion: string | null;
    perfil: Record<string, string | boolean>;
    senales: string[];
  };
  conocimiento: { modo: string; paginas: PaginaOficial[] };
  recomendador: { clientes_similares: number; productos: ProductoSugerido[] } | null;
  atencion: { siniestro: boolean; paginas: PaginaOficial[] } | null;
}

/* ---- Foto → ¿qué hago? (POST /fotos de la API: YOLO26L local + lectura de la escena) ---- */

export interface Deteccion {
  clase: string;
  etiqueta: string;
  confianza: number;
  caja: { x_min: number; y_min: number; x_max: number; y_max: number };
}

export interface FotoOut {
  tiempo_inferencia_ms: number;
  ancho: number;
  alto: number;
  personas_difuminadas: number;
  detecciones: Deteccion[];
  escena: { situacion: string; descripcion: string; confianza: string; contiene_documento: boolean } | null;
  plan: { tipo: "siniestro" | "asegurar" | "documento" | "ninguno"; nombre: string; pregunta: string | null; paginas: string[] };
  aviso: string | null;
  respuesta: { texto: string; fuentes: string[] } | null;
  recomendaciones: ProductoSugerido[];
  imagen_jpeg_b64?: string | null;
}

/** Texto generado por la API con fuentes (POST /resumen y /faq). */
export interface GuiaOut {
  texto: string;
  fuentes: string[];
}

/* ---- Canales oficiales por aseguradora y servicio (SPEC-070: mercado.aseguradoras / mercado.canales) ---- */

export interface AseguradoraInfo {
  id: string;
  nombre: string;
  sitio: string | null;
  activo: boolean;
  documentos: number;
}

export type ServicioCanal = "autos" | "soat" | "hogar" | "salud" | "vida" | "arl" | "pqr" | "general";

export interface TelefonoCanal {
  tipo: "linea_corta" | "linea_nacional" | "fijo" | "celular";
  valor: string;
  marcar: string; // URI tel: lista para el botón
  especifico: boolean; // true si la aseguradora la publica para ese servicio
  fuente: string | null;
}

export interface CanalesOut {
  aseguradora: string;
  nombre: string;
  servicio: ServicioCanal;
  whatsapp: { numero: string; enlace: string; especifico: boolean; fuente: string | null } | null;
  telefonos: TelefonoCanal[];
  sitio: string | null;
}

/** Lo más cercano que una aseguradora publica sobre el caso (mercado.comparar, SPEC-069). */
export interface OfertaMercado {
  aseguradora: string;
  nombre: string;
  titulo: string;
  url: string;
  texto: string;
}
export interface ComparacionOut {
  consulta: string;
  ofertas: OfertaMercado[];
}

/** ¿Con qué aseguradora está la persona? (POST /aseguradoras/identificar, SPEC-071). Nunca trae el texto leído. */
export interface IdentificacionOut {
  aseguradora: string | null;
  confianza: "alta" | "media" | "baja" | "ninguna";
  servicio: ServicioCanal | null;
  candidatas: { id: string; nombre: string; sitio: string | null; senales: ("nombre" | "dominio" | "coincidencia")[] }[];
  leido: boolean;
}

/** ¿Sirve el código de acceso? (GET /acceso/estado, SPEC-072). */
export interface AccesoEstado {
  obligatorio: boolean;
  valido: boolean;
  expira?: string;
  restantes?: number;
  motivo?: string;
}
