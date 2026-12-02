"use client";

/**
 * Grafo vivo del producto (como la vista de grafo de Obsidian, pero con ejecución real):
 * canales → Yelo → las 20 tools del agente → servicios, más el pipeline de GitLab por commit.
 *
 * Cada nodo se enciende con eventos reales de /api/agent-events que publican el chat web, las
 * fotos, el MCP que usa OpenClaw (WhatsApp) y la CI. Los eventos nunca traen texto del usuario.
 * AgenticFlow le pasa los mismos eventos que ya consulta cada pocos segundos.
 */

export interface EventoPanel {
  ts: string;
  evento: string;
  agente: string;
  herramienta?: string;
  comando?: string;
  rama?: string;
  ok?: boolean;
}

const C = {
  canal: "#8ab4f8",
  yelo: "#f0a93c",
  tool: "#9cc3ff",
  servicio: "#f4a6c0",
  memoria: "#c4b5fd",
  ok: "#7fd1ae",
  falla: "#f28b82",
  texto: "#d6dbe4",
  fondo: "#141a24",
};

/** Las 20 tools `@tool` del agente (src/sb_asistente), en el orden en que se pintan. */
export const TOOLS = [
  "clasificar_intencion",
  "buscar_conocimiento",
  "search_knowledge",
  "citar_fuente",
  "recomendar_seguros",
  "listar_productos",
  "comparar_aseguradoras",
  "identificar_aseguradora",
  "canales_aseguradora",
  "escalar_a_humano",
  "analizar_foto",
  "leer_documento",
  "checklist_siniestro",
  "guia_tramite",
  "explicar_termino",
  "consultar_datos",
  "guardar_perfil",
  "ver_perfil",
  "olvidar_datos",
  "estado_codigo_acceso",
] as const;

const ES_TOOL = new Set<string>(TOOLS);

/** Los mini-robots publican con su nombre; aquí se traducen a la tool que hace ese trabajo. */
const TOOL_DE_AGENTE: Record<string, string> = {
  clasificador: "clasificar_intencion",
  conocimiento: "buscar_conocimiento",
  recomendador: "recomendar_seguros",
  yolo26l: "analizar_foto",
};

/** Tools que consultan la base de conocimiento (RAG) o la visión local. */
const SERVICIO_DE_TOOL: Record<string, "rag" | "yolo"> = {
  buscar_conocimiento: "rag",
  search_knowledge: "rag",
  citar_fuente: "rag",
  analizar_foto: "yolo",
};

const ETAPAS = [
  { id: "lint", detalle: "ruff" },
  { id: "test", detalle: "pytest ≥ 85 %" },
  { id: "build", detalle: "imagen → Registry" },
  { id: "deploy", detalle: "SSH + healthcheck" },
] as const;

const ACTIVO_MS = 20_000; // un nodo queda encendido 20 s después de su evento
const CI_RECIENTE_MS = 120_000;

function toolDe(e: EventoPanel): string | null {
  if (e.herramienta && ES_TOOL.has(e.herramienta)) return e.herramienta;
  return TOOL_DE_AGENTE[e.agente] ?? null;
}

function etapaDe(job?: string): string | null {
  if (!job) return null;
  if (job.startsWith("build")) return "build";
  return job === "lint" || job === "test" || job === "deploy" ? job : null;
}

const Nodo = ({
  x,
  y,
  w,
  h,
  color,
  on,
  titulo,
  sub,
  chico,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  on: boolean;
  titulo: string;
  sub?: string;
  chico?: boolean;
}) => (
  <g>
    {on && (
      <rect
        x={x - w / 2 - 5}
        y={y - h / 2 - 5}
        width={w + 10}
        height={h + 10}
        rx={10}
        fill={color}
        opacity={0.2}
        className="motion-safe:animate-pulse"
      />
    )}
    <rect
      x={x - w / 2}
      y={y - h / 2}
      width={w}
      height={h}
      rx={chico ? 5 : 8}
      fill={C.fondo}
      stroke={color}
      strokeOpacity={on ? 1 : 0.35}
      strokeWidth={on ? 1.6 : 1}
    />
    <text
      x={x}
      y={sub ? y - 3 : y + (chico ? 3.5 : 4)}
      textAnchor="middle"
      fill={on ? color : C.texto}
      fillOpacity={on ? 1 : 0.7}
      fontSize={chico ? 10.5 : 12.5}
      fontWeight={chico ? 400 : 600}
    >
      {titulo}
    </text>
    {sub && (
      <text x={x} y={y + 13} textAnchor="middle" fill={C.texto} fillOpacity={0.55} fontSize={10}>
        {sub}
      </text>
    )}
  </g>
);

const Arista = ({ d, color, on }: { d: string; color: string; on: boolean }) => (
  <path d={d} fill="none" stroke={on ? color : "#ffffff"} strokeOpacity={on ? 0.9 : 0.07} strokeWidth={on ? 1.6 : 1} />
);

// Posiciones (viewBox 1000 × 570)
const WEB = { x: 80, y: 170 };
const WA = { x: 80, y: 275 };
const YELO = { x: 255, y: 222 };
const MEMORIA = { x: 255, y: 330 };
const LANGSMITH = { x: 255, y: 395 };
const SERV = {
  llm: { x: 875, y: 95, titulo: "LLM", sub: "DeepSeek" },
  rag: { x: 875, y: 175, titulo: "RAG", sub: "BM25 + vectores" },
  yolo: { x: 875, y: 255, titulo: "YOLO26L", sub: "visión local" },
  vision: { x: 875, y: 335, titulo: "Claude", sub: "visión · con código" },
} as const;

function posTool(i: number) {
  return { x: i < 10 ? 450 : 615, y: 62 + (i % 10) * 30 };
}

export default function GrafoVivo({ events, now }: { events: EventoPanel[]; now: number }) {
  const recientes = events.filter((e) => e.ts && now - Date.parse(e.ts) < ACTIVO_MS);
  const tec = recientes.filter((e) => e.evento === "Tecnologia");

  const toolsOn = new Set(tec.map(toolDe).filter((t): t is string => t !== null));
  const waOn = tec.some((e) => e.agente === "whatsapp");
  const webOn =
    recientes.some((e) => e.evento === "Chat") || tec.some((e) => e.agente !== "whatsapp" && e.agente !== "langsmith");
  const on = {
    yelo: webOn || waOn,
    memoria: tec.some((e) => e.agente === "memoria"),
    langsmith: tec.some((e) => e.agente === "langsmith"),
    rag: [...toolsOn].some((t) => SERVICIO_DE_TOOL[t] === "rag"),
    llm: recientes.some((e) => e.evento === "Chat") || waOn,
    yolo: toolsOn.has("analizar_foto"),
    vision: tec.some((e) => e.agente === "claude-vision"),
  };

  // CI: el último resultado de cada etapa y el commit más reciente.
  const ci = events.filter((e) => e.evento === "CI" && e.agente === "gitlab-ci");
  const ultimoCI = ci[ci.length - 1];
  const etapa = new Map<string, EventoPanel>();
  for (const e of ci) {
    const id = etapaDe(e.herramienta);
    if (id) etapa.set(id, e);
  }
  const deploy = etapa.get("deploy");

  return (
    <div className="mt-6 rounded-md border p-3 sm:p-4" style={{ borderColor: `${C.servicio}99` }}>
      <p className="flex flex-wrap justify-between gap-2" style={{ color: C.servicio }}>
        <span className="font-semibold">PRODUCTO EN EJECUCIÓN · grafo vivo</span>
        <span className="text-[#d6dbe4]/60">
          {recientes.length ? `${recientes.length} eventos en los últimos 20 s` : "esperando una pregunta, una foto o un commit"}
        </span>
      </p>
      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox="0 0 1000 570"
          className="w-full min-w-[720px]"
          role="img"
          aria-label="Grafo de canales, agente, tools, servicios y pipeline; los nodos se encienden con eventos reales"
        >
          {/* encabezados de columna */}
          {[
            { x: 80, t: "canales" },
            { x: 255, t: "agente" },
            { x: 532, t: "20 tools · @tool + Pydantic" },
            { x: 875, t: "servicios" },
          ].map((c) => (
            <text key={c.t} x={c.x} y={26} textAnchor="middle" fill={C.texto} fillOpacity={0.45} fontSize={11}>
              {c.t}
            </text>
          ))}

          {/* aristas, detrás de los nodos */}
          <Arista d={`M${WEB.x + 60},${WEB.y} L${YELO.x - 65},${YELO.y - 8}`} color={C.canal} on={webOn} />
          <Arista d={`M${WA.x + 60},${WA.y} L${YELO.x - 65},${YELO.y + 8}`} color={C.canal} on={waOn} />
          <Arista d={`M${YELO.x},${YELO.y + 28} L${MEMORIA.x},${MEMORIA.y - 20}`} color={C.memoria} on={on.memoria} />
          <Arista d={`M${MEMORIA.x},${MEMORIA.y + 20} L${LANGSMITH.x},${LANGSMITH.y - 20}`} color={C.memoria} on={on.langsmith} />
          <Arista
            d={`M${YELO.x},${YELO.y - 28} C ${YELO.x} -80, 820 -45, ${SERV.llm.x},${SERV.llm.y - 23}`}
            color={C.servicio}
            on={on.llm}
          />
          {TOOLS.map((t, i) => {
            const p = posTool(i);
            const activo = toolsOn.has(t);
            const servicio = SERVICIO_DE_TOOL[t];
            return (
              <g key={`a-${t}`}>
                <Arista d={`M${YELO.x + 65},${YELO.y} L${p.x - 75},${p.y}`} color={C.tool} on={activo} />
                {activo && servicio && (
                  <Arista d={`M${p.x + 75},${p.y} L${SERV[servicio].x - 70},${SERV[servicio].y}`} color={C.servicio} on />
                )}
              </g>
            );
          })}
          {on.vision && (
            <Arista d={`M${SERV.yolo.x},${SERV.yolo.y + 24} L${SERV.vision.x},${SERV.vision.y - 24}`} color={C.servicio} on />
          )}

          {/* nodos */}
          <Nodo {...WEB} w={120} h={46} color={C.canal} on={webOn} titulo="Web" sub="chat Yellowdata" />
          <Nodo {...WA} w={120} h={46} color={C.canal} on={waOn} titulo="WhatsApp" sub="OpenClaw → MCP" />
          <Nodo {...YELO} w={130} h={56} color={C.yelo} on={on.yelo} titulo="Yelo" sub="LangGraph · ReAct" />
          <Nodo {...MEMORIA} w={130} h={40} color={C.memoria} on={on.memoria} titulo="Memoria" sub="checkpointer" />
          <Nodo {...LANGSMITH} w={130} h={40} color={C.memoria} on={on.langsmith} titulo="LangSmith" sub="trazas" />
          {TOOLS.map((t, i) => (
            <Nodo key={t} {...posTool(i)} w={150} h={22} color={C.tool} on={toolsOn.has(t)} titulo={t} chico />
          ))}
          {(Object.keys(SERV) as (keyof typeof SERV)[]).map((k) => (
            <Nodo key={k} x={SERV[k].x} y={SERV[k].y} w={140} h={46} color={C.servicio} on={on[k]} titulo={SERV[k].titulo} sub={SERV[k].sub} />
          ))}

          {/* pipeline de GitLab por commit */}
          <text x={60} y={455} fill={C.texto} fillOpacity={0.55} fontSize={11}>
            {`CI/CD · GitLab${ultimoCI?.comando ? ` · último commit ${ultimoCI.comando}` : " · esperando el próximo commit"}`}
          </text>
          {ETAPAS.map((s, i) => {
            const x = 130 + i * 185;
            const e = etapa.get(s.id);
            const color = e ? (e.ok === false ? C.falla : C.ok) : C.texto;
            const vivo = !!e && now - Date.parse(e.ts) < CI_RECIENTE_MS;
            return (
              <g key={s.id}>
                <Arista d={`M${x + 70},515 L${x + 115},515`} color={C.ok} on={!!e && e.ok !== false} />
                <Nodo
                  x={x}
                  y={515}
                  w={140}
                  h={48}
                  color={color}
                  on={vivo}
                  titulo={s.id}
                  sub={e ? `${e.ok === false ? "falló" : "ok"} · ${s.detalle}` : s.detalle}
                />
              </g>
            );
          })}
          <Nodo
            x={875}
            y={515}
            w={170}
            h={48}
            color={deploy ? (deploy.ok === false ? C.falla : C.ok) : C.texto}
            on={!!deploy && deploy.ok !== false && now - Date.parse(deploy.ts) < CI_RECIENTE_MS}
            titulo="Droplet · DigitalOcean"
            sub={deploy ? (deploy.ok === false ? "sin cambios" : "healthy · Caddy HTTPS") : "Docker · Caddy HTTPS"}
          />
        </svg>
      </div>
      <p className="mt-2 text-[11px] text-[#d6dbe4]/50">
        Cada nodo se enciende 20 s con un evento real: preguntas del chat, mensajes de WhatsApp (OpenClaw → MCP), fotos y
        el pipeline de GitLab. Sin texto del usuario.
      </p>
    </div>
  );
}
