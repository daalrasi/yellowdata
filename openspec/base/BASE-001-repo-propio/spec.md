# BASE-001 · Repo propio de Yellowdata en GitHub

> Story points: **3** · Responsable: Daniel Silva

## Problema
El motor de agentes (API, YOLO, RAG, recomendador) vive en `advanced-ai-lab`, el repo del curso compartido con Katherine, y el sitio en `daalrasi/yellowdata` (GitLab). Las demos de Yellowdata dependen de un repo que no controla Daniel.

## Requisitos
- **R1** Un solo repo en GitHub, cuenta de Daniel, con `apps/sitio/`, `motor/`, `sectores/`, `deploy/` y `openspec/`.
- **R2** `motor/` DEBE salir de `advanced-ai-lab` (develop, `903f4f4`) sin las piezas solo del curso: kanban, `/proyecto` (sustentación), Streamlit y frontend React.
- **R3** Se conserva la licencia MIT a nombre de Daniel Silva y Katherine Medina.
- **R4** El repo arranca sin secretos ni datos generados (`data/`, `.env`).
- **R5** Ramas permanentes: `main` y `develop`.

## Criterios de aceptación
- **AC1** · `cd motor && uv run pytest` pasa con cobertura ≥ 85 % y `ruff` sin errores.
- **AC2** · `cd apps/sitio && npm run lint && npx tsc --noEmit && npm run build` pasa.
- **AC3** · El primer push a GitHub deja verde `.github/workflows/ci.yml`.
- **AC4** · `daalrasi/yellowdata` y `advanced-ai-lab` quedan intactos.
