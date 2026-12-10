"""Build, Registry y deploy al Droplet (SPEC-075): la configuración es coherente y sin secretos.

Cada prueba sigue Arrange / Act / Assert y solo lee archivos del repositorio (sin red ni Docker).
"""

import re
import tomllib
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parents[1]
DEPLOY = RAIZ / "deploy"


def _yaml(ruta: Path) -> dict:
    return yaml.safe_load(ruta.read_text(encoding="utf-8"))


def test_solo_caddy_publica_puertos_y_la_api_tiene_su_env_fuera_del_repo():
    # Arrange
    compose = _yaml(DEPLOY / "docker-compose.prod.yml")["services"]

    def expuesto(servicio: dict) -> bool:
        """True si publica algún puerto fuera de loopback (internet)."""
        return any(
            not str(puerto).split(":")[0].startswith("127.0.0.1") for puerto in servicio.get("ports", [])
        )

    # Act
    con_puertos = {nombre for nombre, servicio in compose.items() if expuesto(servicio)}
    # Assert
    assert con_puertos == {"caddy"}
    assert {"80:80", "443:443"} <= set(compose["caddy"]["ports"])
    # La API se publica solo en loopback para el MCP (SPEC-078); no se expone a internet.
    assert compose["api"]["ports"] == ["127.0.0.1:8000:8000"]
    assert compose["api"]["env_file"] == ["app.env"]
    assert compose["caddy"]["depends_on"]["api"]["condition"] == "service_healthy"


def test_caddy_enruta_el_frontend_y_la_api_con_https():
    # Arrange / Act
    caddy = (DEPLOY / "Caddyfile").read_text(encoding="utf-8")
    # Assert
    assert "{$DOMINIO} {" in caddy and "api.{$DOMINIO} {" in caddy
    assert "reverse_proxy frontend:80" in caddy and "reverse_proxy api:8000" in caddy
    assert "Strict-Transport-Security" in caddy


def test_caddy_no_expone_el_mcp_por_la_url_publica():
    # Arrange / Act
    caddy = (DEPLOY / "Caddyfile").read_text(encoding="utf-8")
    # Assert: el MCP propio es solo loopback (SPEC-078), así que la ruta pública lo bloquea.
    assert "@mcp path /mcp" in caddy
    assert "respond @mcp 404" in caddy


def test_el_script_de_despliegue_espera_healthy_y_cierra_la_sesion_del_registry():
    # Arrange / Act
    script = (DEPLOY / "desplegar.sh").read_text(encoding="utf-8")
    # Assert
    assert "set -eu" in script
    assert "--password-stdin" in script and "docker logout" in script
    assert "Health.Status" in script and "healthy" in script
    assert "--force-recreate caddy" in script and "sha256sum Caddyfile" in script


def test_el_servidor_queda_con_firewall_usuario_sin_root_y_ssh_solo_con_llave():
    # Arrange / Act
    script = (DEPLOY / "preparar-servidor.sh").read_text(encoding="utf-8")
    # Assert
    for regla in ("ufw allow OpenSSH", "ufw allow 80/tcp", "ufw allow 443/tcp", "ufw --force enable"):
        assert regla in script, regla
    assert "adduser --disabled-password" in script and "usermod -aG docker deploy" in script
    assert "PasswordAuthentication no" in script


def test_ningun_archivo_de_despliegue_trae_secretos():
    # Arrange: incluye los subdirectorios de deploy/ (p. ej. openclaw/, SPEC-077)
    archivos = [ruta for ruta in DEPLOY.rglob("*") if ruta.is_file()]
    plantillas = sorted(DEPLOY.rglob("*.env.example"))
    # Act / Assert
    assert not list(DEPLOY.rglob("*.env")), "los .env de despliegue viven solo en el servidor"
    for archivo in archivos:
        texto = archivo.read_text(encoding="utf-8")
        assert "PRIVATE KEY" not in texto and "sk-ant-" not in texto, archivo.name
    assert plantillas, "debe haber al menos una plantilla .env.example"
    for plantilla in plantillas:
        for linea in plantilla.read_text(encoding="utf-8").splitlines():
            if linea.split("=")[0].endswith(("_KEY", "_TOKEN")):
                assert linea.endswith("="), f"{plantilla.name}: {linea}"


def test_yellowdata_es_el_sitio_publico_y_llama_a_la_api_por_la_red_interna():
    # Arrange
    compose = _yaml(DEPLOY / "docker-compose.prod.yml")["services"]
    caddy = (DEPLOY / "Caddyfile").read_text(encoding="utf-8")
    # Act
    yellowdata = compose["yellowdata"]
    # Assert
    assert yellowdata["image"].endswith("registry.gitlab.com/daalrasi/yellowdata:latest}")
    assert yellowdata["environment"]["ASSISTANT_API_URL"] == "http://api:8000"
    assert "ports" not in yellowdata
    assert "app.{$DOMINIO} {" in caddy and "reverse_proxy yellowdata:3000" in caddy
    assert "https://app." in compose["api"]["environment"]["FRONTEND_ORIGINS"]


def _comandos(texto: str) -> str:
    """Une las continuaciones con `\\` y quita los comentarios: queda un comando por línea."""
    unido = re.sub(r"\\[ \t]*\n[ \t]*", " ", texto)
    return "\n".join(linea for linea in unido.splitlines() if not linea.lstrip().startswith("#"))


# Formas de instalar algo que no sale de uv.lock (ERR-009): lo que entra así no lo audita la CI.
_FUERA_DEL_LOCK = (
    r"\bpip3?\b[^\n&|;]*\binstall\b",  # pip install, pip3 install, pip --no-cache-dir install
    r"-m\s+pip\b",  # python -m pip ...
    r"\buv\s+(add|pip)\b",  # uv add, uv pip install
    r"\buv\s+tool\s+install\b",
    r"(?<![/\w])uvx\b",  # uvx paquete (no el binario `/uvx` que se copia desde la imagen de uv)
    r"--with\b",  # uv run --with paquete
    r"\b(curl|wget)\b[^\n]*\|\s*(sudo\s+)?(ba)?sh\b",  # curl ... | sh
)


def _instala_fuera_del_lock(texto: str) -> bool:
    """True si el Dockerfile instala algo por una vía distinta de `uv sync --frozen`."""
    return any(re.search(patron, _comandos(texto)) for patron in _FUERA_DEL_LOCK)


def _uv_sync_sin_lock(texto: str) -> list[str]:
    """Líneas con `uv sync` que no exigen el lock (`--frozen` o `--locked`)."""
    return [
        linea
        for linea in _comandos(texto).splitlines()
        if re.search(r"\buv\s+sync\b", linea) and not re.search(r"--(frozen|locked)\b", linea)
    ]


@pytest.mark.parametrize(
    "texto",
    [
        'RUN uv pip install --python /app/.venv/bin/python --torch-backend cpu "ultralytics==8.4.216"',
        "RUN uv sync --frozen --no-dev\nRUN uv pip install ultralytics",
        "RUN pip install ultralytics",
        "RUN pip3 install torch",
        "RUN pip --no-cache-dir install torch",
        "RUN python -m pip install torch",
        "RUN python -m pip --version",
        "RUN uv add ultralytics",
        "RUN uv tool install ruff",
        "RUN uvx pip-audit",
        "RUN uv run --with ultralytics python x.py",
        "RUN curl -fsSL https://ejemplo.invalido/instalar | sh",
        "RUN wget -qO- https://ejemplo.invalido/instalar | bash",
        "RUN uv sync --frozen \\\n    && pip install torch",
        "RUN apt-get update && \\\n    pip install torch",
    ],
)
def test_detecta_instalaciones_fuera_del_lock(texto):
    # Arrange / Act / Assert: ERR-009 · cada forma de saltarse el lock debe detectarse
    assert _instala_fuera_del_lock(texto), texto


@pytest.mark.parametrize(
    "texto",
    [
        "RUN uv sync --frozen --no-dev --extra vision",
        "RUN uv sync --locked --no-dev",
        "RUN uv sync \\\n    --frozen --no-dev",
        "RUN apt-get install -y --no-install-recommends tesseract-ocr",
        "# RUN pip install torch  (comentario)",
        "RUN rm -rf /usr/local/lib/python3.13/site-packages/pip /usr/local/bin/pip",
        "RUN curl -fsSL -o /tmp/archivo https://ejemplo.invalido/archivo",
    ],
)
def test_no_marca_como_instalacion_externa_lo_que_sale_del_lock(texto):
    # Arrange / Act / Assert
    assert not _instala_fuera_del_lock(texto), texto
    assert not _uv_sync_sin_lock(texto), texto


@pytest.mark.parametrize(
    "texto",
    ["RUN uv sync --no-dev", "RUN uv sync --no-dev \\\n    --extra vision", "RUN uv sync"],
)
def test_detecta_uv_sync_sin_exigir_el_lock(texto):
    # Arrange / Act / Assert: `uv sync` sin --frozen ni --locked puede re-resolver y cambiar versiones
    assert _uv_sync_sin_lock(texto), texto


def test_el_dockerfile_no_instala_nada_fuera_del_lock():
    # Arrange
    dockerfile = (RAIZ / "Dockerfile").read_text(encoding="utf-8")
    # Act / Assert: ERR-009 · lo que entra a la imagen por fuera del lock no lo audita la CI
    assert not _instala_fuera_del_lock(dockerfile)
    assert not _uv_sync_sin_lock(dockerfile)
    assert "--torch-backend" not in _comandos(dockerfile)


def test_la_imagen_trae_yolo_desde_el_lock_y_las_librerias_de_opencv():
    # Arrange
    dockerfile = _comandos((RAIZ / "Dockerfile").read_text(encoding="utf-8"))
    # Act / Assert: sin visión, POST /fotos responde 503 en producción (SPEC-081)
    assert dockerfile.count("uv sync --frozen --no-dev --extra vision") == 2
    assert "libgl1" in dockerfile and "libglib2.0-0" in dockerfile
    assert "--extra voyage" not in dockerfile  # producción usa BM25 (ERR-006): sin embeddings de terceros


def test_las_imagenes_base_del_dockerfile_van_fijadas_por_digest():
    # Arrange
    dockerfile = _comandos((RAIZ / "Dockerfile").read_text(encoding="utf-8"))
    # Act: FROM y COPY --from con imagen (no con nombre de etapa)
    imagenes = re.findall(r"^FROM\s+(\S+)", dockerfile, re.M) + re.findall(r"--from=(\S+)", dockerfile, re.M)
    # Assert: SEC-003 R9
    assert imagenes
    for imagen in imagenes:
        if imagen in {"builder", "runtime"}:
            continue
        assert re.search(r"@sha256:[0-9a-f]{64}$", imagen), imagen


def test_pyproject_manda_torch_y_torchvision_al_indice_cpu_y_nada_mas():
    # Arrange
    pyproject = tomllib.loads((RAIZ / "pyproject.toml").read_text(encoding="utf-8"))["tool"]["uv"]
    # Act
    indices = {indice["name"]: indice for indice in pyproject["index"]}
    # Assert: ERR-009 · índice explícito: solo lo que lo nombra sale de ahí
    assert indices["pytorch-cpu"]["url"] == "https://download.pytorch.org/whl/cpu"
    assert indices["pytorch-cpu"]["explicit"] is True
    assert set(pyproject["sources"]) == {"torch", "torchvision"}


def _paquetes_del_lock() -> list[dict]:
    return tomllib.loads((RAIZ / "uv.lock").read_text(encoding="utf-8"))["package"]


def test_el_lock_trae_pytorch_cpu_sin_gpu_y_con_hashes():
    # Arrange
    paquetes = _paquetes_del_lock()
    # Act
    del_indice_de_pytorch = {p["name"] for p in paquetes if "pytorch.org" in p["source"].get("registry", "")}
    nombres = {p["name"] for p in paquetes}
    # Assert: ERR-009 · torch y torchvision CPU dentro del lock, sin las librerías de GPU
    assert del_indice_de_pytorch == {"torch", "torchvision"}
    assert {"ultralytics", "torch", "torchvision"} <= nombres
    assert not [n for n in nombres if n.startswith(("nvidia-cu", "nvidia-nccl")) or n == "triton"]
    for paquete in paquetes:
        archivos = paquete.get("wheels", []) + ([paquete["sdist"]] if "sdist" in paquete else [])
        for archivo in archivos:
            assert archivo["hash"].startswith("sha256:"), paquete["name"]


def test_filelock_del_lock_tiene_los_cve_corregidos():
    # Arrange
    version = next(p["version"] for p in _paquetes_del_lock() if p["name"] == "filelock")
    # Act / Assert: ERR-009 · CVE-2026-144338, -144381 y -144388 se corrigen en 4.3.0
    assert tuple(int(parte) for parte in version.split(".")[:3]) >= (4, 3, 0), version


WORKFLOWS_DE_IMAGEN = [
    RAIZ.parent / ".github" / "workflows" / "motor-imagen.yml",
    RAIZ.parent / ".github" / "workflows" / "agro-imagen.yml",
]


@pytest.mark.parametrize("ruta", WORKFLOWS_DE_IMAGEN, ids=lambda ruta: ruta.name)
def test_los_workflows_de_imagen_fijan_acciones_y_no_inyectan_en_run(ruta):
    # Arrange
    flujo = _yaml(ruta)
    pasos = [paso for job in flujo["jobs"].values() for paso in job["steps"]]
    # Act / Assert: SEC-003 (acciones por SHA, permisos mínimos) y sin `${{ }}` dentro de `run`
    assert flujo["permissions"] == {"contents": "read"}
    usos = [paso["uses"] for paso in pasos if "uses" in paso]
    assert usos
    for uso in usos:
        assert re.search(r"@[0-9a-f]{40}$", uso), uso
    for paso in pasos:
        assert "${{" not in paso.get("run", ""), paso.get("name")
