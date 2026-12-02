#!/usr/bin/env node
/**
 * Genera el corpus del modo local de un sector a partir de los fragmentos gold del repo de la API.
 *
 *   node scripts/corpus-desde-gold.mjs <ruta/chunks.jsonl> <sector>
 *
 * Solo copia texto público ya publicado (título, sección, URL y texto de cada fragmento). El sitio lo
 * usa cuando la API en vivo está apagada: búsqueda BM25 en el servidor Next.js, sin modelos ni costo.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const [, , origen, sector = "seguros"] = process.argv;
if (!origen) {
  console.error("Uso: node scripts/corpus-desde-gold.mjs <chunks.jsonl> [sector]");
  process.exit(1);
}

const fragmentos = readFileSync(origen, "utf8")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l))
  .map((c) => ({
    id: String(c.chunk_id),
    titulo: String(c.title ?? "").trim(),
    seccion: String(c.section ?? "").trim(),
    ruta: String(c.breadcrumb ?? "").trim(),
    url: String(c.url ?? "").trim(),
    texto: String(c.text ?? "").replace(/\s+\n/g, "\n").trim(),
  }))
  .filter((c) => c.texto.length >= 40 && c.url.startsWith("https://"));

const destino = path.join("data", "sectores", sector);
mkdirSync(destino, { recursive: true });
const salida = path.join(destino, "corpus.json");
writeFileSync(
  salida,
  JSON.stringify({ sector, generado: new Date().toISOString().slice(0, 10), fragmentos }, null, 0) + "\n",
);
console.log(`${fragmentos.length} fragmentos → ${salida}`);
