#!/usr/bin/env node
/**
 * Sincroniza las tareas del OpenSpec con un tablero de GitHub Projects (Por hacer → Haciendo → Hecho).
 *
 *   node scripts/tablero.mjs AGR-002 BASE-003     # specs concretas
 *   node scripts/tablero.mjs --todas              # todas las specs
 *   node scripts/tablero.mjs AGR-002 --simular    # muestra qué haría, sin tocar GitHub
 *
 * Fuente de verdad: los tasks.md. Convención de estado en cada línea de tarea:
 *   - [ ] T1 …   → Por hacer      - [~] T1 …   → Haciendo      - [x] T1 …   → Hecho
 * Cada tarea es un issue «[ID] Tn texto» con etiquetas «tablero» y el ID de la spec. Una tarea hecha
 * cierra su issue. Requiere `gh` con sesión y permiso de proyectos: `gh auth refresh -s project`.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OPENSPEC = path.join(RAIZ, "openspec");
const TITULO_TABLERO = "Yellowdata";
const ESTADOS = { " ": "Por hacer", "~": "Haciendo", x: "Hecho", X: "Hecho" };
// Opciones por defecto de un proyecto nuevo de GitHub, por si no se renombran.
const EQUIVALENTES = { "Por hacer": ["Por hacer", "Todo"], Haciendo: ["Haciendo", "In Progress"], Hecho: ["Hecho", "Done"] };

const args = process.argv.slice(2);
const simular = args.includes("--simular");
const todas = args.includes("--todas");
const pedidas = args.filter((a) => !a.startsWith("--"));

/** Lee todas las tareas de los tasks.md del OpenSpec. */
export function leerTareas(base = OPENSPEC) {
  const tareas = [];
  const recorrer = (dir) => {
    for (const nombre of readdirSync(dir)) {
      const ruta = path.join(dir, nombre);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (nombre === "tasks.md") {
        const carpeta = path.basename(dir);
        const id = carpeta.match(/^([A-Z]+-\d{3})/)?.[1];
        if (!id) continue;
        const area = path.relative(base, dir).split(path.sep).slice(0, -1).join("/");
        for (const linea of readFileSync(ruta, "utf8").split("\n")) {
          const m = linea.match(/^- \[([ xX~])\] (T[\w.]+) (.+)$/);
          if (!m) continue;
          const resp = m[3].match(/\(([^()]*)\)\s*$/)?.[1] ?? "";
          tareas.push({ spec: id, area, num: m[2], texto: m[3].trim(), estado: ESTADOS[m[1]], responsable: resp,
            titulo: `[${id}] ${m[2]} ${m[3].replace(/\s*\([^()]*\)\s*$/, "").trim()}`.slice(0, 250) });
        }
      }
    }
  };
  recorrer(base);
  return tareas;
}

const gh = (...a) => execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const ghJson = (...a) => JSON.parse(gh(...a) || "null");

function main() {
  if (!todas && pedidas.length === 0) {
    console.error("Indica specs (p. ej. AGR-002) o --todas. Agrega --simular para probar sin tocar GitHub.");
    process.exit(1);
  }
  const tareas = leerTareas().filter((t) => todas || pedidas.includes(t.spec));
  if (tareas.length === 0) return console.log("No hay tareas para esas specs.");
  if (simular) {
    for (const t of tareas) console.log(`${t.estado.padEnd(9)} ${t.titulo}`);
    return console.log(`\n${tareas.length} tareas (simulación: no se tocó GitHub).`);
  }

  const repo = ghJson("repo", "view", "--json", "nameWithOwner,owner").nameWithOwner;
  const owner = repo.split("/")[0];

  // Tablero: se reutiliza el que se llame «Yellowdata» o se crea.
  const proyectos = ghJson("project", "list", "--owner", owner, "--format", "json", "--limit", "100").projects ?? [];
  let proyecto = proyectos.find((p) => p.title === TITULO_TABLERO);
  if (!proyecto) {
    proyecto = ghJson("project", "create", "--owner", owner, "--title", TITULO_TABLERO, "--format", "json");
    gh("project", "link", String(proyecto.number), "--owner", owner, "--repo", repo);
    console.log(`Tablero creado: ${proyecto.url}`);
  }
  const campos = ghJson("project", "field-list", String(proyecto.number), "--owner", owner, "--format", "json").fields;
  const status = campos.find((f) => f.name === "Status");
  const opcion = (estado) => status.options.find((o) => EQUIVALENTES[estado].includes(o.name))?.id;
  const items = ghJson("project", "item-list", String(proyecto.number), "--owner", owner, "--format", "json", "--limit", "1000").items ?? [];
  const itemPorUrl = new Map(items.filter((i) => i.content?.url).map((i) => [i.content.url, i]));

  // Etiquetas e issues existentes.
  for (const t of new Set(["tablero", ...tareas.map((x) => x.spec)])) {
    try { gh("label", "create", t, "--repo", repo, "--color", t === "tablero" ? "0e8a16" : "fbca04"); } catch { /* ya existe */ }
  }
  const issues = ghJson("issue", "list", "--repo", repo, "--label", "tablero", "--state", "all", "--limit", "1000", "--json", "number,title,state,url");
  const porClave = new Map(issues.map((i) => [i.title.match(/^\[[A-Z]+-\d{3}\] T[\w.]+/)?.[0], i]));

  for (const t of tareas) {
    const clave = `[${t.spec}] ${t.num}`;
    let issue = porClave.get(clave);
    const cuerpo = `Tarea **${t.num}** de la spec **${t.spec}** (\`openspec/${t.area}/\`).\n\nResponsable: ${t.responsable || "—"}\n\nEstado sincronizado desde \`tasks.md\` por \`scripts/tablero.mjs\`; cámbialo allí, no aquí.`;
    if (!issue) {
      const url = gh("issue", "create", "--repo", repo, "--title", t.titulo, "--body", cuerpo, "--label", `tablero,${t.spec}`);
      issue = { url, state: "OPEN", title: t.titulo };
      console.log(`+ ${t.titulo}`);
    } else if (issue.title !== t.titulo) {
      gh("issue", "edit", issue.url, "--title", t.titulo);
    }
    if (t.estado === "Hecho" && issue.state === "OPEN") gh("issue", "close", issue.url, "--reason", "completed");
    if (t.estado !== "Hecho" && issue.state === "CLOSED") gh("issue", "reopen", issue.url);

    let item = itemPorUrl.get(issue.url);
    if (!item) item = ghJson("project", "item-add", String(proyecto.number), "--owner", owner, "--url", issue.url, "--format", "json");
    const op = opcion(t.estado);
    if (op && item.status !== t.estado) {
      gh("project", "item-edit", "--id", item.id, "--project-id", proyecto.id, "--field-id", status.id, "--single-select-option-id", op);
    }
    console.log(`${t.estado.padEnd(9)} ${clave}`);
  }
  // Tareas que ya no existen en el tasks.md de una spec sincronizada: su issue se cierra como «no planeado».
  const vigentes = new Set(tareas.map((t) => `[${t.spec}] ${t.num}`));
  const specs = new Set(tareas.map((t) => t.spec));
  for (const [clave, issue] of porClave) {
    const spec = clave?.match(/^\[([A-Z]+-\d{3})\]/)?.[1];
    if (spec && specs.has(spec) && !vigentes.has(clave) && issue.state === "OPEN") {
      gh("issue", "close", issue.url, "--reason", "not planned", "--comment", "La tarea ya no está en el tasks.md de su spec.");
      console.log(`- ${clave} cerrada (ya no está en la spec)`);
    }
  }
  console.log(`\nListo: ${tareas.length} tareas sincronizadas en «${TITULO_TABLERO}».`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) main();
