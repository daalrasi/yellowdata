# Yellowdata

Sitio de Yellowdata ([yellowdata.com.co](https://yellowdata.com.co)) y el motor de agentes que da vida a sus demos de IA por sector.

```
yellowdata/
├── apps/
│   ├── sitio/  yellowdata.com.co: vitrina y demos de todos los sectores (Next.js)
│   └── <sector>/  plataformas de marca blanca, solo cuando un operador real las usa
├── motor/      Motor de agentes de las demos (FastAPI: RAG, LangGraph, recomendador, YOLO, WhatsApp)
├── sectores/   Paquete de cada sector: corpus, datos sintéticos, prompts y tools
├── deploy/     Demo en vivo agendada: compose y scripts demo arriba/abajo
├── openspec/   Specs por área: base, seguridad y cada sector (openspec/project.md)
├── AGENTS.md   Reglas para asistentes de IA
├── CLAUDE.md   Rol de líder y flujo de agentes en Claude Code (.claude/agents/)
└── .github/    CI y espejo hacia GitLab (pipeline y Container Registry)
```

## Cómo funciona

- **Modo local (siempre):** el sitio vive en Hostinger (Web App de Node.js) y responde con la base pública de cada sector, sin LLM y sin costo.
- **Modo en vivo (por agenda):** durante una demo se enciende una máquina con el motor. El sitio detecta que la API responde (`/health`) y pasa a usar los agentes completos. Al terminar, la máquina se apaga y el sitio vuelve al modo local.

## Desarrollo local

```bash
docker compose up --build      # motor en :8000 y sitio en :3000
```

O por separado: `cd motor && make api` y `cd apps/sitio && npm run dev` (con `ASSISTANT_API_URL=http://127.0.0.1:8000`).

## Repositorios

GitHub es el principal. Cada push a `main` o `develop` se copia a GitLab (`.github/workflows/espejo-gitlab.yml`), donde el pipeline construye las imágenes `motor` y `sitio` y las publica en el Container Registry.

## Licencia

MIT. El motor nació del proyecto académico TAAML · UAO de Daniel Silva y Katherine Medina.
