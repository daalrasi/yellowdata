# Paquetes por sector

Cada sector es una carpeta con lo que necesita su demo:

| Archivo | Para qué |
|---|---|
| `sector.json` | Nombre, fuentes públicas, intenciones y fragmentos fijados del modo local |
| corpus | Texto público en fragmentos. El sitio lo lee de `apps/sitio/data/sectores/<sector>/corpus.json`, que genera `apps/sitio/scripts/corpus-desde-gold.mjs` |
| datos sintéticos | Clientes, pólizas o casos inventados para las demos (sin datos reales de personas) |

Seguros es el primer sector y la plantilla de los demás.
