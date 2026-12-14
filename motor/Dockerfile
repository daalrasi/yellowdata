# syntax=docker/dockerfile:1
# Imagen multi-stage y CPU del motor de agentes de Yellowdata.
#   Etapa 1 (builder): resuelve dependencias con uv desde uv.lock (con herramientas de build).
#   Etapa 2 (runtime): solo Python + el .venv ya armado + el código; sin uv, sin cachés.
# Los datos (data/) NO van en la imagen: el contenido es de Seguros Bolívar y se monta como volumen.

# ---------- Etapa 1: builder ----------
# Imágenes base fijadas por digest del índice multi-arch (SEC-003 R6); Dependabot (docker) las actualiza.
# python:3.13-slim (Debian trixie) y uv 0.13.1, la misma versión de uv que la CI (setup-uv en ci.yml).
FROM python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7 AS builder
COPY --from=ghcr.io/astral-sh/uv:0.13.1@sha256:4a1f3666816dafadd20ceb71eac9a7d56d7ef30279f7d64048519ab901ada336 /uv /uvx /bin/
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0
WORKDIR /app

# Dependencias primero (capa cacheable: solo cambia si cambia el lock).
# Visión (SPEC-081): `--extra vision` instala ultralytics y la variante CPU de PyTorch, que están en
# uv.lock (índice explícito de PyTorch CPU en pyproject.toml, ERR-009). Nada se instala fuera del lock:
# así la CI audita lo mismo que llega a la imagen. Los pesos (yolo26l.pt) no van en la imagen: viven
# en data/modelos.
COPY pyproject.toml uv.lock README.md LICENSE ./
RUN uv sync --frozen --no-dev --extra vision --no-install-project

# Código del paquete (editable: config.py ubica data/ relativo a /app)
COPY src/ src/
RUN uv sync --frozen --no-dev --extra vision

# ---------- Etapa 2: runtime ----------
FROM python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7 AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/app/.venv/bin:$PATH" \
    LLM_PROVIDER=ollama
# Tesseract (OCR local) para identificar la aseguradora en un recibo o carátula (SPEC-071);
# libgl1 y libglib2.0-0 los pide OpenCV, que usa YOLO (SPEC-081)
# `apt-get upgrade` aplica los parches de seguridad de Debian publicados después de la imagen base
# (openssl, libc, libzstd...), para que el escaneo de Trivy (ERR-009) no dependa de qué tan reciente sea.
# `pip` sale de la imagen final: nada se instala en ejecución, y sus librerías empaquetadas
# (msgpack, urllib3...) son superficie de ataque sin uso.
RUN apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-spa libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/python3.13/site-packages/pip /usr/local/lib/python3.13/site-packages/pip-*.dist-info \
        /usr/local/bin/pip /usr/local/bin/pip3 /usr/local/bin/pip3.13
RUN useradd --create-home appuser
WORKDIR /app

COPY --from=builder /app/.venv /app/.venv
COPY src/ src/
COPY scripts/ scripts/
COPY evaluacion/ evaluacion/
COPY .claude/skills/ .claude/skills/
RUN mkdir -p data/raw data/silver data/gold && chown -R appuser data evaluacion

USER appuser
# El producto es la API; el sitio web (web/) es otro servicio.
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["sb", "api", "--host", "0.0.0.0", "--port", "8000"]
