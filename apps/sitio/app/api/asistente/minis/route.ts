import { NextResponse } from "next/server";
import { tecnologia } from "@/lib/agent-events";
import {
  allowRequest,
  assistantApiUrl,
  clientIp,
  rpc,
  type InformeMinis,
  type PaginaOficial,
  type ProductoSugerido,
} from "@/lib/asistente";

export const dynamic = "force-dynamic";

/**
 * Informe de los mini-robots para un mensaje, con los modelos y datos reales del repositorio
 * (ninguno llama al LLM, así que no gasta tokens):
 * - Clasificador → clasificador.clasificar: intención, sección, perfil y señales.
 * - Conocimiento → conocimiento.buscar: páginas oficiales del corpus Gold (BM25 + vectores), solo de la
 *   sección que detectó el clasificador; si hay recomendación, la página oficial de cada producto.
 * - Recomendador → recomendador.por_perfil: top-k por clientes similares, si hay perfil.
 * - Atención     → si el mensaje habla de un siniestro: «Canales de atención» y la de indemnizaciones.
 */

const SINIESTRO = /\b(choqu|choc|accident|siniestr|robar|robo|me robaron|hurt|inund|incendi|da[ñn]o|golpe|reclam|grua|grúa)/i;

interface Clasificacion {
  intencion: string;
  confianza: number;
  seccion: string | null;
  perfil: Record<string, string | boolean>;
  senales: string[];
}

interface Fragmento {
  titulo: string;
  url: string;
  seccion: string;
}

/** Sección del corpus de cada línea del catálogo (para buscar la página oficial del producto). */
const SECCION_DE_LINEA: Record<string, string> = {
  movilidad: "movilidad",
  hogar: "hogar_y_mascotas",
  mascotas: "hogar_y_mascotas",
  vida: "vida_y_ahorro",
  salud: "salud",
};

/** Una página por URL y por título, en el orden del buscador. */
function paginas(fragmentos: Fragmento[], max: number): PaginaOficial[] {
  const vistas = new Set<string>();
  const salida: PaginaOficial[] = [];
  for (const f of fragmentos) {
    const titulo = f.titulo.split(" | ")[0].replace(/\s*\([^)]*\)\s*$/, "").trim();
    const url = f.url.split("#")[0];
    if (vistas.has(url) || vistas.has(titulo.toLowerCase())) continue;
    vistas.add(url);
    vistas.add(titulo.toLowerCase());
    salida.push({ titulo, url, seccion: f.seccion });
    if (salida.length === max) break;
  }
  return salida;
}

const SIN_VALOR = new Set(["seguro", "seguros", "quiero", "necesito", "tengo", "tiene", "sobre", "informacion", "ayuda", "puedo"]);

function raices(texto: string): Set<string> {
  const limpio = texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return new Set((limpio.match(/[a-z0-9]{5,}/g) ?? []).filter((p) => !SIN_VALOR.has(p)));
}

/** Sin sección confiable, una página solo cuenta si su título comparte una palabra con la pregunta. */
function coincideConLaPregunta(f: Fragmento, mensaje: string): boolean {
  const pregunta = raices(mensaje);
  for (const p of raices(f.titulo)) if (pregunta.has(p)) return true;
  return false;
}

/** El perfil del clasificador, solo con los campos que acepta recomendador.por_perfil. */
function perfilRecomendador(p: Record<string, string | boolean>) {
  const salida: Record<string, string | boolean> = {};
  if (typeof p.vehiculo === "string" && ["ninguno", "carro", "moto", "electrico"].includes(p.vehiculo)) salida.vehiculo = p.vehiculo;
  if (typeof p.vivienda === "string" && ["propia", "arrendada", "familiar"].includes(p.vivienda)) salida.vivienda = p.vivienda;
  if (typeof p.tiene_mascota === "boolean") salida.tiene_mascota = p.tiene_mascota;
  if (typeof p.tiene_credito === "boolean") salida.tiene_credito = p.tiene_credito;
  return salida;
}

export async function POST(request: Request) {
  const api = assistantApiUrl();
  if (!api) return NextResponse.json({ error: "Falta ASSISTANT_API_URL." }, { status: 503 });
  // Contador aparte del chat: estas consultas no usan el LLM.
  if (!allowRequest(`minis:${clientIp(request)}`)) return NextResponse.json({ error: "Límite alcanzado." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { mensaje?: unknown } | null;
  const mensaje = typeof body?.mensaje === "string" ? body.mensaje.trim() : "";
  if (!mensaje || mensaje.length > 800) return NextResponse.json({ error: "Mensaje inválido." }, { status: 422 });

  try {
    const c = await rpc<Clasificacion>(api, "clasificador.clasificar", { mensaje }, 10_000);
    const siniestro = SINIESTRO.test(mensaje);
    const perfil = perfilRecomendador(c.perfil ?? {});
    const quiereRecomendacion = c.intencion === "recomendacion" || Object.keys(perfil).length >= 2;
    const seccion = c.seccion && c.confianza >= 0.6 ? c.seccion : undefined;
    const consulta = mensaje.slice(0, 300);

    const buscar = (q: string, k: number, sec?: string) =>
      rpc<{ modo: string; fragmentos: Fragmento[] }>(api, "conocimiento.buscar", { consulta: q.slice(0, 300), k, ...(sec ? { seccion: sec } : {}) }, 15_000);

    const [busqueda, porSeccion, reco, atencion] = await Promise.all([
      rpc<{ modo: string; fragmentos: Fragmento[] }>(api, "conocimiento.buscar", { consulta, k: 10 }, 15_000),
      seccion
        ? rpc<{ modo: string; fragmentos: Fragmento[] }>(api, "conocimiento.buscar", { consulta, k: 6, seccion }, 15_000).catch(() => null)
        : Promise.resolve(null),
      quiereRecomendacion
        ? rpc<{ clientes_similares: number; recomendaciones: ProductoSugerido[] }>(
            api, "recomendador.por_perfil", { ...perfil, k: 3 }, 10_000,
          ).catch(() => null)
        : Promise.resolve(null),
      siniestro
        ? Promise.all([
            buscar("canales de atención asistencia 24 horas", 3, "canales_y_servicio"),
            buscar("reembolsos e indemnizaciones", 2, "canales_y_servicio"),
          ])
            .then(([a, b]) => ({ fragmentos: [...a.fragmentos, ...b.fragmentos] }))
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    // Con recomendación, Conocimiento trae la página oficial de cada producto sugerido.
    const deProductos = reco?.recomendaciones.length
      ? (
          await Promise.all(
            reco.recomendaciones.map((r) => buscar(r.nombre, 4, SECCION_DE_LINEA[r.linea]).catch(() => null)),
          )
        ).flatMap((b) => {
          // La página general antes que la variante para clientes Davivienda.
          const f = b?.fragmentos.find((x) => x.seccion !== "seguros_davivienda") ?? b?.fragmentos[0];
          return f ? [f] : [];
        })
      : [];
    // Si el clasificador está seguro de la sección, solo páginas de esa sección (menos ruido).
    const generales = seccion
      ? busqueda.fragmentos.filter((f) => f.seccion === seccion)
      : busqueda.fragmentos.filter((f) => coincideConLaPregunta(f, mensaje));

    // Primero lo de la sección que detectó el clasificador; luego el resto del buscador.
    const informe: InformeMinis = {
      clasificador: { ...c, perfil },
      conocimiento: { modo: busqueda.modo, paginas: paginas([...deProductos, ...(porSeccion?.fragmentos ?? []), ...generales], 3) },
      recomendador: reco ? { clientes_similares: reco.clientes_similares, productos: reco.recomendaciones } : null,
      atencion: siniestro ? { siniestro, paginas: paginas(atencion?.fragmentos ?? [], 2) } : null,
    };
    await Promise.all([
      tecnologia("clasificador", "intención y sección", `${c.intencion} · ${Math.round(c.confianza * 100)} %`),
      tecnologia("conocimiento", `búsqueda ${busqueda.modo}`, `${informe.conocimiento.paginas.length} páginas oficiales`),
      ...(reco ? [tecnologia("recomendador", "clientes similares", `${reco.clientes_similares} similares`)] : []),
    ]);
    return NextResponse.json(informe);
  } catch {
    return NextResponse.json({ error: "La API no respondió." }, { status: 502 });
  }
}
