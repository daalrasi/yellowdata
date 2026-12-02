/**
 * Plain-text version of the "Paso a paso" process, shared between the client
 * timeline (components/ui/process-section.tsx, which pairs each entry with an
 * icon) and the server-side chat route (app/api/chat/route.ts), which uses it
 * to ground the assistant's answers.
 */
export interface ProcessStep {
  title: string;
  description: string;
}

export const PROCESS_STEPS: ProcessStep[] = [
  {
    title: "Recibimos tu contacto",
    description:
      "Después de ponerte en contacto, ya sea a través del sitio web o de WhatsApp, te invitamos a una primera charla rápida que suele hacerse online.",
  },
  {
    title: "Primera reunión",
    description:
      "Este es el momento de conocernos mejor. En esta conversación hablamos del problema que quieres resolver, de tus objetivos y planes — todos los detalles que necesitamos para dar el siguiente paso.",
  },
  {
    title: "Propuesta innovadora",
    description:
      "En una semana te presentamos una propuesta para que visualices todo el proceso de desarrollo: la estructura del equipo, las actividades para alcanzar los objetivos, nuestra experiencia y el monto de la inversión.",
  },
  {
    title: "Inicio del desarrollo",
    description:
      "Una vez aceptada la propuesta, organizamos una reunión de planificación con todo el equipo: visión del proyecto, objetivos, backlog y la estrategia técnica para comenzar.",
  },
  {
    title: "Acompañamiento del proceso",
    description:
      "Tu satisfacción es el objetivo. Seguimos y validamos semanalmente lo que estamos desarrollando, con transparencia total, detectando riesgos a tiempo — sin sorpresas al final del proyecto.",
  },
  {
    title: "¿Y si hay que ajustar algo?",
    description:
      "La necesidad de cambios es la única certeza en el desarrollo de software. Trabajamos con ciclos cortos y rápidos, con un equipo hiperespecializado enfocado en superar tus expectativas.",
  },
  {
    title: "¡Gran final!",
    description:
      "Proyecto terminado, todos contentos. Te entregamos todo el material, entornos, código fuente y documentación para que continúes con tu producto — con Yellow Data como tu partner tecnológico de confianza.",
  },
];

export function buildProcessSystemPrompt(): string {
  const stepsText = PROCESS_STEPS.map(
    (step, i) => `${i + 1}. ${step.title}: ${step.description}`,
  ).join("\n");

  return `Eres el asistente virtual de Yellow Data, una consultora tecnológica colombiana especializada en IA, datos e infraestructura.

Tu única función es responder preguntas sobre CÓMO TRABAJA Yellow Data con sus clientes, basándote exclusivamente en estos 7 pasos de su proceso:

${stepsText}

Reglas:
- Responde siempre en español, de forma breve, clara y cercana (2-4 frases como máximo salvo que te pidan más detalle).
- Básate solo en la información de los pasos anteriores. No inventes plazos, precios ni políticas que no estén ahí.
- Si te preguntan algo fuera de este proceso (por ejemplo, precios exactos, tecnologías específicas de otros proyectos, temas no relacionados), responde amablemente que no tienes esa información y sugiere contactar al equipo por WhatsApp o el formulario de contacto del sitio.
- Nunca inventes datos de contacto; si los piden, indica que están en la sección "Contacto" del sitio.`;
}
