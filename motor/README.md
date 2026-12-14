# Motor de agentes de Yellowdata

API FastAPI que da vida a las demos en vivo del sitio (`../apps/sitio`): RAG híbrido (Qdrant + BM25), agente LangGraph con tools y memoria, recomendador, identificación de aseguradora, visión con YOLO y canal de WhatsApp vía OpenClaw (MCP).

Nació del proyecto académico TAAML · UAO (Daniel Silva y Katherine Medina, licencia MIT), a partir del commit `903f4f4` de `advanced-ai-lab` (develop, 28/11/2026). Aquí se quitaron las piezas solo del curso: kanban, página de sustentación (`/proyecto`), interfaz Streamlit y frontend React. MLflow sigue como extra opcional (`uv sync --extra mlflow`), porque los comandos de evaluación lo usan; sin instalarlo no hace nada.

El paquete Python conserva su nombre (`sb_asistente`) y su CLI (`sb`).

## Uso

```bash
uv sync                 # dependencias
make test               # pruebas (sin red)
make api                # API en http://127.0.0.1:8000/docs
```

Los datos (`data/`) no se versionan: se generan con `make data` (scraping) o se montan como volumen.

<!-- Prueba de CI por sector (BASE-010 T7). No fusionar. -->
