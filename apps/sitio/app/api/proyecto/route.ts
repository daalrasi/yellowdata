import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Métricas del proyecto del curso para el panel de /casos, leídas en vivo del repositorio público de
 * GitHub: specs, ADR, skills, subagentes, commits, PR fusionadas y aprobadas, y revisiones por persona.
 *
 * Se guardan 10 minutos en memoria (1 minuto si GitHub no respondió) para no pasar del límite de la
 * API sin autenticar. Con GITHUB_TOKEN (opcional, en yellowdata.env) el límite es mayor.
 */

const REPO = "anakmedina08/advanced-ai-lab";
const RAMA = "develop";
const PERSONAS = [
  { login: "daalrasi", nombre: "Daniel Silva" },
  { login: "anakmedina08", nombre: "Katherine Medina" },
];
const CACHE_MS = 10 * 60 * 1000;
const CACHE_FALLO_MS = 60 * 1000;

export interface MetricasProyecto {
  repo: string;
  rama: string;
  specs: number | null;
  adrs: number | null;
  skills: number | null;
  subagentes: number | null;
  commits: number | null;
  prs_fusionadas: number | null;
  prs_aprobadas: number | null;
  personas: { login: string; nombre: string; prs: number | null; revisiones: number | null }[];
  actualizado: string;
}

type Cache = { datos: MetricasProyecto; ts: number; ok: boolean };
const g = globalThis as unknown as { __metricasProyecto?: Cache };

async function gh(ruta: string): Promise<Response | null> {
  try {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "yellowdata-panel",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const res = await fetch(`https://api.github.com${ruta}`, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** Cuántas entradas de una carpeta del repositorio cumplen el filtro. */
async function contar(carpeta: string, filtro: (x: { name: string; type: string }) => boolean): Promise<number | null> {
  const res = await gh(`/repos/${REPO}/contents/${carpeta}?ref=${RAMA}`);
  const lista = res ? ((await res.json().catch(() => null)) as { name: string; type: string }[] | null) : null;
  return Array.isArray(lista) ? lista.filter(filtro).length : null;
}

/** Total de PR que cumplen una búsqueda de GitHub. */
async function prs(q: string): Promise<number | null> {
  const res = await gh(`/search/issues?per_page=1&q=${encodeURIComponent(`repo:${REPO} is:pr ${q}`)}`);
  const datos = res ? ((await res.json().catch(() => null)) as { total_count?: number } | null) : null;
  return typeof datos?.total_count === "number" ? datos.total_count : null;
}

/** Commits de la rama: con per_page=1, el número de la última página es el total. */
async function commits(): Promise<number | null> {
  const res = await gh(`/repos/${REPO}/commits?sha=${RAMA}&per_page=1`);
  if (!res) return null;
  const ultima = /[?&]page=(\d+)>;\s*rel="last"/.exec(res.headers.get("link") ?? "");
  return ultima ? Number(ultima[1]) : 1;
}

export async function GET() {
  const cache = g.__metricasProyecto;
  if (cache && Date.now() - cache.ts < (cache.ok ? CACHE_MS : CACHE_FALLO_MS)) {
    return NextResponse.json(cache.datos, { headers: { "Cache-Control": "no-store" } });
  }
  const [specs, adrs, skills, subagentes, nCommits, fusionadas, aprobadas, ...porPersona] = await Promise.all([
    contar("openspec/specs", (x) => x.type === "dir"),
    contar("docs/decisiones", (x) => /^ADR-\d+/.test(x.name)),
    contar(".claude/skills", (x) => x.type === "dir"),
    contar(".claude/agents", (x) => x.name.endsWith(".md")),
    commits(),
    prs("is:merged"),
    prs("is:merged review:approved"),
    ...PERSONAS.flatMap((p) => [prs(`is:merged author:${p.login}`), prs(`reviewed-by:${p.login}`)]),
  ]);
  const datos: MetricasProyecto = {
    repo: REPO,
    rama: RAMA,
    specs,
    adrs,
    skills,
    subagentes,
    commits: nCommits,
    prs_fusionadas: fusionadas,
    prs_aprobadas: aprobadas,
    personas: PERSONAS.map((p, i) => ({ ...p, prs: porPersona[2 * i], revisiones: porPersona[2 * i + 1] })),
    actualizado: new Date().toISOString(),
  };
  g.__metricasProyecto = { datos, ts: Date.now(), ok: specs !== null || nCommits !== null };
  return NextResponse.json(datos, { headers: { "Cache-Control": "no-store" } });
}
