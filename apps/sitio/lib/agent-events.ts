/**
 * Almacén de eventos de agentes para el panel en vivo de /casos.
 *
 * Los hooks de Claude Code del repositorio (scripts/agent_events.py) y la CI envían eventos ya
 * saneados; aquí se vuelven a validar (lista blanca de campos y largo máximo) antes de guardarlos.
 * Se guardan en memoria (los últimos MAX) y en un archivo JSONL para sobrevivir reinicios.
 */
import { appendFile, mkdir, readFile } from "fs/promises";
import path from "path";

export interface AgentEvent {
  ts: string;
  evento: string;
  agente: string;
  sesion?: string;
  herramienta?: string;
  comando?: string;
  archivo?: string;
  rama?: string;
  ok?: boolean;
}

const MAX = 200;
const FIELDS = ["ts", "evento", "agente", "sesion", "herramienta", "comando", "archivo", "rama"] as const;
const STORE_FILE = path.join(process.env.AGENT_EVENTS_DIR ?? path.join(process.cwd(), ".data"), "agent-events.jsonl");
const PRIVATE = /(^|\/)(data\/|\.env)/;

type Store = { events: AgentEvent[]; loaded: boolean };
const g = globalThis as unknown as { __agentEvents?: Store };
const store: Store = (g.__agentEvents ??= { events: [], loaded: false });

/** Valida y recorta un evento recibido; devuelve null si no es aceptable. */
export function cleanEvent(input: unknown): AgentEvent | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of FIELDS) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) out[key] = value.trim().slice(0, 120);
  }
  if (typeof raw.ok === "boolean") out.ok = raw.ok;
  if (!out.evento || !out.agente) return null;
  if (typeof out.archivo === "string" && PRIVATE.test(out.archivo)) delete out.archivo;
  if (!out.ts || Number.isNaN(Date.parse(out.ts as string))) out.ts = new Date().toISOString();
  return out as unknown as AgentEvent;
}

async function load(): Promise<void> {
  if (store.loaded) return;
  store.loaded = true;
  try {
    const lines = (await readFile(STORE_FILE, "utf-8")).trim().split("\n").slice(-MAX);
    store.events = lines.map((l) => cleanEvent(JSON.parse(l))).filter((e): e is AgentEvent => e !== null);
  } catch {
    store.events = [];
  }
}

export async function addEvent(event: AgentEvent): Promise<void> {
  await load();
  store.events.push(event);
  if (store.events.length > MAX) store.events.splice(0, store.events.length - MAX);
  try {
    await mkdir(path.dirname(STORE_FILE), { recursive: true });
    await appendFile(STORE_FILE, JSON.stringify(event) + "\n", "utf-8");
  } catch {
    // Sin disco escribible el panel sigue funcionando con la memoria del proceso.
  }
}

export async function latestEvents(limit = 120): Promise<AgentEvent[]> {
  await load();
  return store.events.slice(-limit);
}

/** Evento de una tecnología del producto en ejecución. Nunca lleva texto del usuario ni rompe la petición. */
export async function tecnologia(agente: string, herramienta: string, comando?: string, ok = true): Promise<void> {
  try {
    await addEvent({ ts: new Date().toISOString(), evento: "Tecnologia", agente, herramienta, ...(comando ? { comando } : {}), ok });
  } catch {
    // el panel es informativo: si falla, la respuesta al usuario sigue igual
  }
}

/** Conteos del panel: cuántas veces se usó cada agente, herramienta, comando y job de CI. */
export interface ResumenEventos {
  desde: string | null;
  total: number;
  porEvento: Record<string, number>;
  porAgente: Record<string, number>;
  porHerramienta: Record<string, number>;
  porComando: Record<string, number>;
  ci: Record<string, { ok: number; falla: number }>;
  /** Hora del último evento por clave ("agente:yolo26l", "herramienta:buscar_conocimiento", "ci:deploy"…). */
  ultimo: Record<string, string>;
}

const g2 = globalThis as unknown as { __resumenEventos?: { datos: ResumenEventos; ts: number } };

/** Resume todo el historial guardado (archivo JSONL; si no hay disco, la memoria). Caché de 15 s. */
export async function resumenEventos(): Promise<ResumenEventos> {
  const cache = g2.__resumenEventos;
  if (cache && Date.now() - cache.ts < 15_000) return cache.datos;
  await load();
  let eventos: AgentEvent[] = store.events;
  try {
    const lineas = (await readFile(STORE_FILE, "utf-8")).trim().split("\n");
    eventos = lineas
      .map((l) => {
        try {
          return cleanEvent(JSON.parse(l));
        } catch {
          return null;
        }
      })
      .filter((e): e is AgentEvent => e !== null);
  } catch {
    // sin archivo: se resume lo que hay en memoria
  }
  const r: ResumenEventos = { desde: eventos[0]?.ts ?? null, total: eventos.length, porEvento: {}, porAgente: {}, porHerramienta: {}, porComando: {}, ci: {}, ultimo: {} };
  const sumar = (m: Record<string, number>, k?: string) => {
    if (k) m[k] = (m[k] ?? 0) + 1;
  };
  for (const e of eventos) {
    sumar(r.porEvento, e.evento);
    sumar(r.porAgente, e.agente);
    sumar(r.porHerramienta, e.herramienta);
    sumar(r.porComando, e.comando);
    r.ultimo[`evento:${e.evento}`] = e.ts;
    r.ultimo[`agente:${e.agente}`] = e.ts;
    if (e.herramienta) r.ultimo[`herramienta:${e.herramienta}`] = e.ts;
    if (e.comando) r.ultimo[`comando:${e.comando}`] = e.ts;
    if (e.evento === "CI" && e.herramienta) {
      const job = e.herramienta.startsWith("build") ? "build" : e.herramienta;
      const c = (r.ci[job] ??= { ok: 0, falla: 0 });
      if (e.ok === false) c.falla++;
      else c.ok++;
      r.ultimo[`ci:${job}`] = e.ts;
    }
  }
  g2.__resumenEventos = { datos: r, ts: Date.now() };
  return r;
}
