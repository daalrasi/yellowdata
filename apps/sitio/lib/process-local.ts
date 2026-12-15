/**
 * Respuesta local del bot «Paso a paso» (BASE-003 R3: ninguna variable es obligatoria).
 *
 * Sin OPENROUTER_API_KEY, /api/chat responde con esto en vez de un error: busca por palabras
 * en los 7 pasos de PROCESS_STEPS y devuelve el más parecido, o el resumen de todos. Sin LLM,
 * sin red y sin costo, igual que el modo local del asistente de seguros (lib/local/).
 */
import { PROCESS_STEPS } from "@/lib/process-steps";

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Palabras que no distinguen un paso de otro.
const VACIAS = new Set([
  "como", "cual", "cuales", "cuando", "cuanto", "cuanta", "donde", "para", "porque", "pasa", "puedo", "puede",
  "quien", "quiero", "sobre", "tiene", "tengo", "toma", "voy", "hay", "con", "del", "los", "las", "una", "uno",
  "que", "por", "mas", "este", "esta", "ese", "esa", "mis", "sus", "son", "ser", "mi", "me", "si", "no", "se",
  "lo", "le", "el", "la", "de", "en", "es", "un", "al", "y", "o", "a",
]);

const palabras = (s: string) =>
  sinTildes(s)
    .split(/[^a-z0-9ñ]+/)
    .filter((p) => p.length > 2 && !VACIAS.has(p))
    // raíz simple (5 letras): «entregan» y «entregamos», «propuestas» y «propuesta» coinciden
    .map((p) => p.slice(0, 5));

const TEXTOS = PROCESS_STEPS.map((paso) => new Set(palabras(`${paso.title} ${paso.title} ${paso.description}`)));

const CIERRE = "Para ver tu caso concreto, escríbenos por el formulario de contacto o por WhatsApp.";

export function responderProcesoLocal(pregunta: string): string {
  const buscadas = [...new Set(palabras(pregunta))];
  const puntajes = TEXTOS.map((texto) => buscadas.filter((p) => texto.has(p)).length);
  const mejor = Math.max(0, ...puntajes);

  if (mejor === 0) {
    const resumen = PROCESS_STEPS.map((paso, i) => `${i + 1}. ${paso.title}`).join("\n");
    return `Así trabajamos con nuestros clientes, en siete pasos:\n${resumen}\n\nPregúntame por cualquiera de ellos. ${CIERRE}`;
  }

  const i = puntajes.indexOf(mejor);
  const paso = PROCESS_STEPS[i];
  return `Paso ${i + 1} · ${paso.title}: ${paso.description}\n\n${CIERRE}`;
}
