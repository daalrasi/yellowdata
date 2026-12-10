# Plan · ERR-006

1. **Quitar Chroma.** Reemplazar el índice Chroma (`model/rag/indice.py`) y sus usos:
   - `motor/pyproject.toml`: borrar `chromadb` y `langchain-chroma`; `uv lock`.
   - `model/rag/indice.py`, `model/rag/__init__.py`, `model/rag/hibrido.py` (el protocolo de base vectorial queda solo para Qdrant y dobles de prueba).
   - `config.py` (`VECTOR_DIR`, `VECTOR_COLLECTION` si solo los usa Chroma), `controller/agente.py:151-163` (sin Qdrant → solo BM25), `view/dependencias.py:70`, `model/agente.py` (docstring), `view/cli.py` (subcomando `rag indexar`; conservar `rag buscar` y `rag evaluar` sobre Qdrant).
   - `motor/Makefile` (`make rag`: quitar o apuntar a `sb index` de Qdrant), `motor/.gitignore` (`data/vector/`), `scripts/comparar_recuperacion.py`, README, docs y skills de `motor/.claude/skills` (p. ej. `operar-asistente`).
   - Pruebas: `tests/test_rag.py` (índice Chroma), `tests/test_rag_qdrant_agente.py` (caso «sin Qdrant ni Chroma» → «sin Qdrant»).
2. **Subir transitivas:** `uv lock --upgrade-package lxml-html-clean --upgrade-package opentelemetry-api --upgrade-package soupsieve`; revisar el diff del lock (solo esos paquetes y lo que arrastren).
3. **Verificar:** `cd motor && uv run ruff check . && uv run ruff format --check . && uv run pytest` (cobertura ≥ 85 %), y `pip-audit` (comando del síntoma) con código 0.
4. **Control:** `tests/test_dependencias.py` que lee `pyproject.toml` y `uv.lock` (con `tomllib`) y falla si aparece `chromadb` o `langchain-chroma`; confirmar que el paso `pip-audit` de la CI sigue activo.
5. **Lección** L-006 en `~/.claude/skills/registrar-error/lecciones.md`.
6. **Revisión** con `revisor-seguridad`; corregir hallazgos.
7. **Demostrar AC4** sin rama ni push: reintroducir `chromadb` en un `pyproject.toml` temporal fuera del repo, o probar la función de la prueba contra un lock sembrado; anotar la evidencia al final de este plan.

## Decisiones
- Se quita Chroma en vez de esperar un parche: no hay versión corregida y no se usa como almacén principal.
- Qdrant embebido es el único almacén; sin él el agente degrada a BM25 (ya soportado).
- Las transitivas se suben con `--upgrade-package` para no mover el resto del lock.

## Riesgos
- Reindexar: quien tuviera `data/vector/` local puede borrarlo (no se versionaba).
- `soupsieve` 4.0.0 es un salto mayor: la batería de scraping y limpieza lo cubre; si rompe, reportar antes de fijar con `<4`.
- Código o docs con alusiones a Chroma que queden sin tocar: lo detecta AC2 (`grep`).

## Evidencia AC4
Sin rama ni push: copia temporal de `tests/`, `src/`, `pyproject.toml` y `uv.lock` en el scratchpad (borrada al terminar).

- Copia limpia: `pytest tests/test_dependencias.py` -> `6 passed`.
- Copia con `chromadb>=1.5` en `dependencies`, un paquete `chromadb` sembrado en `uv.lock` y un `src/.../malo.py` con `trust_remote_code=True` -> `2 failed, 4 passed` (fallan el control del lock/pyproject y el de `src/`):

```
ERR-006: dependencia sin parche o sin uso real: ['pyproject.toml: chromadb', 'uv.lock: chromadb']
assert ['src/sb_asistente/malo.py: trust_remote_code\\s*=\\s*True'] == []
```

Las otras 4 pruebas comprueban la función de detección con datos sembrados (Chroma, nombres normalizados, Voyage y extras/grupos/`tool.uv`). El archivo `tests/test_dependencias.py` nombra `chromadb` a propósito: es el único lugar de `motor/` donde puede aparecer.

## Evidencia de la corrección (T1 a T3)
- `uv.lock`: se quitan 31 paquetes (`chromadb`, `langchain-chroma` y su cadena: `onnxruntime`, `kubernetes`, `typer`, `rich`, `uvloop`, etc.). Suben: `lxml-html-clean` 0.4.5 -> 0.4.7, `opentelemetry-api` 1.45.1 -> 1.45.3, `opentelemetry-sdk` 1.45.1 -> 1.45.3, `opentelemetry-semantic-conventions` 0.66b1 -> 0.66b3, `soupsieve` 3.0.4 -> 4.1.4. No se agrega nada.
- `uv sync --frozen`, `ruff check`, `ruff format --check` en verde; `pytest --cov --cov-fail-under=85`: 2076 passed, 3 skipped (mlflow opcional, ya omitidas antes), cobertura 93,35 %.
- `pip-audit` (comando de la CI): `No known vulnerabilities found`.
- Decisiones: `make rag` queda como alias de `make index` (Qdrant); `sb rag indexar` se elimina; `sb rag buscar` y `evaluar` siguen con Qdrant o solo BM25; `VECTOR_DIR` y `VECTOR_COLLECTION` se quitan y `data/vector/` sale de `.gitignore`.

## Hallazgos de la revisión de seguridad (T6)
- **SEC-003 (media):** `astral-sh/setup-uv` queda con `version: "0.13.1"` (el uv de local) y el SHA de la acción se mantiene. Riesgo residual aceptado: `pip-audit` no usa un lock con hashes; `uvx pip-audit@2.10.1` está fijado por versión y se audita desde `uv export --frozen`, que ya sale del lock.
- **SEC-008 (media):** `ci.yml` agrega `schedule: cron "0 11 * * 1"` (lunes, 6 a. m. Colombia) para detectar CVE nuevos sin que cambie el lock; el job `e2e` no corre en el cron (`if: github.event_name != 'schedule'`). **Tarea de Daniel:** marcar los checks «Motor (Ruff + Pytest)» y «Sitio (lint, tipos, pruebas y build)» como requeridos en la protección de `main` y `develop`.
- **Baja:** `test_dependencias.py` normaliza nombres (PEP 503), revisa extras, grupos y `tool.uv.dev/override/constraint-dependencies`, y busca los patrones en `src/` y `scripts/`; tiene casos sembrados (`ChromaDB`, `langchain_chroma`, `langchain.chroma`, extras, grupos y `tool.uv`).
- **SEC-007:** al faltar Qdrant, `recuperador_por_defecto` registra `logger.warning("Qdrant no disponible: %s", type(exc).__name__)` (sin la ruta) y el `modo` es la etiqueta fija; hay prueba con una ruta sembrada.
- **Código muerto:** se quitan `model/rag/embeddings.py`, `EMBEDDINGS_PROVIDER(S)`, `EMBEDDINGS_MODEL` y `VOYAGE_MODEL` (Qdrant usa `model/llm/vector_store.py` con `EMBEDDING_MODEL`, sin pasar por ellos), su prueba y las variables de `.env.example` y `deploy/app.env.example`.
- **Nuevo error:** el hallazgo previo de fuga de detalles se registra aparte como ERR-007.

## Cierre: producción solo con BM25 (decisión de Daniel)
- **Por qué:** el modo local del sitio ya usa BM25, el corpus de seguros es pequeño, y Voyage implica llave, costo y enviar texto a un tercero. Qdrant con Ollama queda solo para desarrollo y experimentos.
- **Cambios:** se quita el extra `voyage` (`langchain-voyageai`) de `pyproject.toml`, `--extra voyage` del `Dockerfile` y se adapta `tests/test_despliegue.py` (ahora afirma que el Dockerfile no lo trae). El lock pierde `langchain-voyageai`, `voyageai`, `aiolimiter`, `hf-xet`, `huggingface-hub`, `tokenizers` y `tqdm`; no sube ni agrega nada.
- **Etiqueta:** sin Qdrant el modo es la constante `MODO_BM25 = "BM25"` (en `controller/agente.py`), no un mensaje de error; las pruebas lo afirman.
- **Control:** `test_dependencias.py` también falla con `langchain-voyageai` o `voyageai`, y el mensaje dice que solo vuelven con una spec posterior que lo justifique.
- **Nota para Daniel:** la plantilla `deploy/app.env.example` ya no pide `VOYAGE_API_KEY`, `VOYAGE_MODEL` ni `EMBEDDINGS_PROVIDER`. Si la variable de CI `ENV_PRODUCCION` todavía los trae (el repo no la contiene, solo la referencia `deploy/desplegar.sh`), conviene borrar `VOYAGE_API_KEY` de ese secreto y revocar la llave en Voyage. No se tocaron los secretos.
- **Fuera de alcance:** `apps/sitio/components/casos/herramientas-vivo.tsx` aún lista «Voyage» como herramienta del sitio, y `motor/workspace/bitacora.md` conserva su historial; no se tocaron.
