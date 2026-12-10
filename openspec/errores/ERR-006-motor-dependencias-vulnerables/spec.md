# ERR-006 · Dependencias de Python del motor con vulnerabilidades conocidas

> Severidad: **alta** · Responsable: Daniel Silva · Origen: revisión de seguridad de ERR-001 T7 (`pip-audit` agregado a la CI) sobre `motor/` · Relacionada con SEC-003 y SEC-008 · Lección: L-001 y L-006

## Síntoma
`pip-audit` sobre las dependencias de producción de `motor/` encuentra 8 avisos en 4 paquetes:

```
uv export --frozen --no-dev --no-emit-project --format requirements-txt | uvx pip-audit@2.10.1 --disable-pip --no-deps
```

| Paquete | Versión | Avisos | Corregido en |
|---|---|---|---|
| `chromadb` | 1.5.9 | PYSEC-2026-311 (GHSA-f4j7-r4q5-qw2c), PYSEC-2026-3813 (GHSA-2wm9-hf6c-p5cr), PYSEC-2026-3814 (GHSA-36p7-vc44-83pf), PYSEC-2026-3815 (GHSA-xph7-9rjv-w5fr) | no hay versión corregida |
| `lxml-html-clean` | 0.4.5 | CVE-2026-141555 | 0.4.7 |
| `opentelemetry-api` | 1.45.1 | CVE-2026-126360 | 1.45.2 |
| `soupsieve` | 3.0.4 | CVE-2026-126190 | 4.0.0 |

Los avisos de `chromadb` atacan su servidor HTTP (ejecución remota con `trust_remote_code`, acceso entre tenants por IDOR). `lxml-html-clean` llega por `trafilatura` → `justext` → `lxml[html-clean]`; `soupsieve` por `beautifulsoup4`; `opentelemetry-api` es transitiva.

## Impacto y severidad
Alta. El motor corre en el Droplet durante las demos y procesa texto externo (scraping, preguntas de usuarios). `lxml-html-clean` y `soupsieve` están en la ruta de limpieza de HTML del scraping. El uso real de Chroma es solo embebido (sin servidor HTTP), así que los avisos de `chromadb` no son explotables hoy, pero no existe versión corregida y la dependencia sigue en la imagen y en la CI.

## Causa raíz
1. El motor no auditaba sus dependencias de Python: la CI solo auditaba npm (ERR-001), así que nada fallaba cuando aparecía un aviso.
2. Se conservaba una dependencia de respaldo sin uso real: Chroma como almacén vectorial alterno, cuando el almacén principal es Qdrant embebido. Esa dependencia añade superficie de ataque y no tiene parche.

## Corrección
- Quitar `chromadb` y `langchain-chroma` (código, configuración, Makefile, docs, skills y pruebas). Queda solo Qdrant (decisión de Daniel); sin Qdrant, el recuperador queda en BM25.
- Quitar también Voyage (`langchain-voyageai`, extra `voyage`, `--extra voyage` del Dockerfile y sus variables de entorno): por decisión de Daniel, **producción usa solo BM25 en el sector seguros** (ver «Decisión»).
- Subir `lxml-html-clean` a ≥ 0.4.7, `opentelemetry-api` a ≥ 1.45.2 y `soupsieve` a ≥ 4.0.0 con `uv lock --upgrade-package`, verificando que `beautifulsoup4`, `trafilatura` y las pruebas de scraping siguen en verde.

## Decisión: producción usa BM25
Producción (Droplet sin Ollama) responde con BM25 sin vectores, **por decisión y no por accidente**. Razones: el modo local del sitio ya usa BM25; el corpus de seguros es pequeño y BM25 lo cubre bien; Voyage implicaba una llave, un costo y enviar el texto a un tercero, y Chroma no tiene versión corregida. Qdrant con Ollama queda solo para desarrollo y experimentos (`make index`, `sb rag evaluar`). El modo que devuelve la API es la etiqueta fija `BM25` (antes «solo BM25 (falta el índice: make index)», que sonaba a error); con Qdrant disponible sigue siendo `híbrido (BM25 + Qdrant)`. Reintroducir vectores en producción exige una spec nueva.

## Control preventivo
- `pip-audit` sobre producción en la CI del motor (agregado en ERR-001 T7): falla con cualquier aviso.
- Prueba `motor/tests/test_dependencias.py` que falla si `chromadb`, `langchain-chroma`, `langchain-voyageai` o `voyageai` aparecen en `pyproject.toml` o en `uv.lock`.

## Lección portable
L-006: las dependencias de respaldo sin uso son superficie de ataque; quítalas. Refuerza L-001.

## Seguridad
Cadena de suministro (SEC-003) y verificación continua (SEC-008); reduce superficie del servicio (SEC-009). La corrección elimina un componente con RCE e IDOR sin parche. No se escriben secretos ni datos personales; las pruebas usan datos sintéticos.

## Criterios de aceptación
- **AC1** · `pip-audit` sobre las dependencias de producción del motor sale con código 0 y 0 avisos.
- **AC2** · No queda ninguna referencia a `chroma` en `motor/` salvo el historial de specs (`grep -ri chroma motor/` sin resultados, excluyendo `.venv`).
- **AC3** · `ruff check`, `ruff format --check` y `pytest` con cobertura ≥ 85 % en verde; el RAG sigue funcionando con Qdrant y con BM25 solo.
- **AC4** · Demostración de que el control falla: reintroducir `chromadb` en `pyproject.toml` (o en el lock) hace fallar `test_dependencias.py`.

## Origen
Aparece en la revisión de seguridad de ERR-001 T7, al agregar `pip-audit` a la CI (diciembre de 2026), con `chromadb` 1.5.9.
