"""Build, Registry y deploy al Droplet (SPEC-075): la configuración es coherente y sin secretos.

Cada prueba sigue Arrange / Act / Assert y solo lee archivos del repositorio (sin red ni Docker).
"""

import copy
import re
import subprocess
import tomllib
from pathlib import Path
from types import SimpleNamespace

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


_DIGEST = r"@sha256:[0-9a-f]{64}$"
_NOMBRE_DE_DOCKERFILE = re.compile(
    r"(^|/)(dockerfile([.-][^/]*)?|[^/]*\.dockerfile|containerfile([.-][^/]*)?|[^/]*\.containerfile)$", re.I
)


def _dockerfiles_del_repo() -> list[Path]:
    """Todo Dockerfile o Containerfile del repositorio, descubierto con git (ERR-011).

    Incluye los versionados y los nuevos sin ignorar (`--others --exclude-standard`), para que uno recién
    creado quede cubierto antes del commit sin tocar la prueba. Sin importar mayúsculas: `dockerfile`,
    `Dockerfile.prod`, `Dockerfile-agro`, `api.Dockerfile`, `Containerfile`.
    """
    salida = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=RAIZ.parent,
        capture_output=True,
        check=True,
    ).stdout.decode("utf-8")
    rutas = {Path(RAIZ.parent, r) for r in salida.split("\0") if r and _NOMBRE_DE_DOCKERFILE.search(r)}
    return sorted(
        ruta for ruta in rutas if ruta.is_file()
    )  # `git ls-files` aún lista lo borrado sin confirmar


def _imagenes_de(texto: str) -> list[str]:
    """Imágenes de un Dockerfile con los ARG resueltos: FROM, COPY --from y RUN --mount=...from=.

    Las referencias a etapas previas, a `scratch` y a un índice de etapa se descartan. Si la imagen sale de
    un ARG se usa su valor por defecto; un ARG sin valor deja la referencia sin resolver.
    """
    comandos = _comandos(texto)
    valores = dict(re.findall(r"^ARG\s+(\w+)=(\S+)", comandos, re.M | re.I))
    etapas, referencias = set(), []
    for linea in comandos.splitlines():
        desde = re.match(r"FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?\s*$", linea, re.I)
        if desde:
            referencias.append(desde.group(1))
            if desde.group(2):
                etapas.add(desde.group(2).lower())
        elif re.match(r"COPY\s", linea, re.I):
            referencias += re.findall(r"--from=(\S+)", linea)
        elif re.match(r"RUN\s", linea, re.I):
            referencias += re.findall(r"--mount=[^\s]*?\bfrom=([^,\s]+)", linea)
    externas = []
    for referencia in referencias:
        resuelta = re.sub(
            r"\$\{(\w+)\}|\$(\w+)", lambda m: valores.get(m.group(1) or m.group(2), m.group(0)), referencia
        )
        if resuelta.lower() in etapas or resuelta.isdigit() or resuelta.lower() == "scratch":
            continue
        externas.append(resuelta)
    return externas


def _imagenes_sin_digest(texto: str) -> list[str]:
    """Imágenes externas que no van fijadas por digest (ERR-011, SEC-003 R6)."""
    return [imagen for imagen in _imagenes_de(texto) if not re.search(_DIGEST, imagen)]


def test_se_descubren_los_dockerfile_del_motor_y_del_sitio():
    # Arrange / Act
    rutas = {ruta.relative_to(RAIZ.parent).as_posix() for ruta in _dockerfiles_del_repo()}
    # Assert: si el descubrimiento devolviera una lista vacía, la prueba de digest pasaría sin comprobar nada
    assert {"motor/Dockerfile", "apps/sitio/Dockerfile"} <= rutas


@pytest.mark.parametrize(
    "nombre",
    [
        "Dockerfile",
        "dockerfile",
        "DOCKERFILE",
        "sub/Dockerfile.prod",
        "sub/Dockerfile-agro",
        "sub/api.Dockerfile",
        "Containerfile",
        "sub/containerfile.dev",
    ],
)
def test_el_descubrimiento_reconoce_cada_nombre_de_dockerfile(nombre):
    # Arrange / Act / Assert: ERR-011 · un nombre que la prueba no reconozca queda sin revisar
    assert _NOMBRE_DE_DOCKERFILE.search(nombre), nombre


@pytest.mark.parametrize("nombre", ["src/Containers.py", "docs/dockerize.md", "Makefile"])
def test_el_descubrimiento_no_confunde_otros_archivos(nombre):
    # Arrange / Act / Assert
    assert not _NOMBRE_DE_DOCKERFILE.search(nombre), nombre


@pytest.mark.parametrize(
    "ruta", _dockerfiles_del_repo(), ids=lambda ruta: ruta.relative_to(RAIZ.parent).as_posix()
)
def test_toda_imagen_base_de_todo_dockerfile_va_fijada_por_digest(ruta):
    # Arrange / Act / Assert: SEC-003 R6, ERR-011 · la etiqueta cambia sin que cambie el repo
    assert _imagenes_sin_digest(ruta.read_text(encoding="utf-8")) == []


def test_las_tres_etapas_del_sitio_usan_el_mismo_digest():
    # Arrange
    texto = (RAIZ.parent / "apps" / "sitio" / "Dockerfile").read_text(encoding="utf-8")
    # Act
    bases = [
        re.sub(r"\s+AS\s+\S+$", "", linea, flags=re.I) for linea in re.findall(r"^FROM\s.*$", texto, re.M)
    ]
    # Assert: ERR-011 · deps, build y runtime salen de la misma imagen (Dependabot las cambia juntas)
    assert len(bases) == 3
    assert len(set(bases)) == 1, bases


_SHA = "@sha256:" + "a" * 64


@pytest.mark.parametrize(
    "texto",
    [
        "FROM node:22-alpine AS deps",
        f"FROM node:22-alpine{_SHA} AS deps\nFROM node:22-alpine AS runtime",
        f"FROM node:22-alpine{_SHA} AS build\nCOPY --from=ghcr.io/astral-sh/uv:0.9 /uv /bin/uv",
        f"ARG BASE=node:22-alpine\nFROM ${{BASE}}{_SHA}x",
        "ARG BASE\nFROM ${BASE}",
        "ARG BASE=node:22-alpine\nFROM $BASE",
        f"FROM --platform=linux/amd64 node:22-alpine AS deps\nFROM node:22-alpine{_SHA}",
        "FROM node:22-alpine@sha256:abc123 AS deps",
        "from node:22-alpine AS deps",  # minúsculas
        f"FROM node:22-alpine{_SHA} AS build\nRUN --mount=type=bind,from=busybox:1,target=/b ls /b",
        f"FROM node:22-alpine{_SHA}\nRUN --mount=from=ghcr.io/astral-sh/uv:0.9,source=/uv,target=/uv /uv",
        f"arg BASE=node:22-alpine\nFROM ${{BASE}}{_SHA}x",
    ],
)
def test_detecta_una_imagen_base_sin_digest(texto):
    # Arrange / Act / Assert: ERR-011 · cada forma de dejar una base por etiqueta debe detectarse
    assert _imagenes_sin_digest(texto), texto


@pytest.mark.parametrize(
    "texto",
    [
        f"FROM node:22-alpine{_SHA} AS deps\nFROM node:22-alpine{_SHA} AS runtime",
        f"FROM node:22-alpine{_SHA} AS build\nFROM build AS final\nCOPY --from=build /a /b",
        f"FROM node:22-alpine{_SHA} AS build\nFROM node:22-alpine{_SHA}\nCOPY --from=0 /a /b",
        f"ARG BASE=node:22-alpine{_SHA}\nFROM ${{BASE}} AS deps",
        f"FROM --platform=linux/amd64 node:22-alpine{_SHA} AS deps",
        f"FROM scratch\nCOPY --from=ghcr.io/astral-sh/uv:0.9{_SHA} /uv /bin/uv",
        f"# FROM node:22-alpine (comentario)\nFROM node:22-alpine{_SHA}",
        f"from node:22-alpine{_SHA} as build\nrun --mount=type=bind,from=build,target=/b ls /b",
        f"FROM node:22-alpine{_SHA}\nRUN --mount=from=uv:0.9{_SHA},source=/uv,target=/uv /uv",
    ],
)
def test_no_marca_como_sin_digest_lo_que_esta_fijado_ni_las_etapas_previas(texto):
    # Arrange / Act / Assert
    assert _imagenes_sin_digest(texto) == [], texto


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
    RAIZ.parent / ".github" / "workflows" / "ci.yml",  # BASE-010 fase 2: también por SHA y sin inyección
    RAIZ.parent / ".github" / "workflows" / "sitio-paquete.yml",  # BASE-003 T7: paquete de Hostinger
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


def test_ci_no_usa_pull_request_target_y_cambios_tiene_permisos_minimos():
    # Arrange: PyYAML lee la clave `on` como True
    flujo = _yaml(RAIZ.parent / ".github" / "workflows" / "ci.yml")
    # Act
    disparadores = flujo.get("on", flujo.get(True))
    cambios = flujo["jobs"]["cambios"]
    # Assert: BASE-010 fase 2 · pull_request_target correría código del PR con secretos y escritura
    assert "pull_request_target" not in disparadores
    assert "pull_request" in disparadores
    assert cambios["permissions"] == {"contents": "read", "pull-requests": "read"}
    assert "if" not in cambios
    assert "if" not in flujo["jobs"]["secretos"]


def test_la_auditoria_de_python_de_la_ci_pasa_por_el_script_de_excepciones():
    # Arrange (ERR-010): el paso conserva el export del lock y el sed de +cpu, y decide el script
    flujo = _yaml(RAIZ.parent / ".github" / "workflows" / "ci.yml")
    paso = next(
        p for p in flujo["jobs"]["motor"]["steps"] if p.get("name") == "Auditar dependencias de Python"
    )
    run = paso["run"]
    # Assert: pide JSON y se lo pasa al script; solo tolera el código 1 de pip-audit
    assert "uv export --frozen --no-dev --extra vision" in run and "+cpu" in run
    assert "-f json -o /tmp/auditoria.json" in run
    assert re.search(
        r"scripts/auditar_dependencias\.py\s+/tmp/auditoria\.json\s+--requisitos\s+/tmp/requisitos\.txt", run
    )
    assert "set -eo pipefail" in run
    assert '[ "$codigo" -gt 1 ]' in run and "[ ! -s /tmp/auditoria.json ]" in run
    # Assert: nada apaga ni esconde la auditoría, y sin inyección de contexto
    assert "--ignore-vuln" not in run and "|| true" not in run and "continue-on-error" not in paso
    assert "${{" not in run
    # Assert: el script y las excepciones existen donde la CI los busca (working-directory: motor)
    assert (RAIZ / "scripts" / "auditar_dependencias.py").is_file()
    assert (RAIZ / "auditoria-excepciones.toml").is_file()


def test_ningun_workflow_ni_gitlab_ignora_avisos_de_pip_audit_a_mano():
    # Arrange: los riesgos aceptados viven en auditoria-excepciones.toml, con motivo y vencimiento
    archivos = [*(RAIZ.parent / ".github" / "workflows").glob("*.yml"), RAIZ.parent / ".gitlab-ci.yml"]
    # Act / Assert
    for archivo in archivos:
        assert "--ignore-vuln" not in archivo.read_text(encoding="utf-8"), archivo.name


GITLAB_CI = RAIZ.parent / ".gitlab-ci.yml"
MOTOR_IMAGEN = RAIZ.parent / ".github" / "workflows" / "motor-imagen.yml"
AGRO_IMAGEN = RAIZ.parent / ".github" / "workflows" / "agro-imagen.yml"


def _trivy_de_github(flujo: dict, job: str) -> tuple[str, str]:
    """(versión, SHA256) del paso de Trivy de un job de GitHub Actions."""
    paso = next(p for p in flujo["jobs"][job]["steps"] if "Trivy" in p.get("name", ""))
    return paso["env"]["VERSION"], paso["env"]["SHA256"]


_CLAVES_QUE_UN_HIJO_NO_REDEFINE = (
    "script",
    "before_script",
    "after_script",
    "image",
    "services",
    "allow_failure",
)


def _job_efectivo(ci: dict, nombre: str, visitados: tuple[str, ...] = ()) -> dict:
    """Job con lo heredado por `extends` ya aplicado (el propio gana sobre lo heredado)."""
    assert nombre not in visitados, f"ciclo de extends en {nombre}"
    job = ci[nombre]
    padres = job.get("extends", [])
    efectivo: dict = {}
    for padre in [padres] if isinstance(padres, str) else padres:
        efectivo |= _job_efectivo(ci, padre, (*visitados, nombre))
    return efectivo | job


def _lineas_del_job(job: dict) -> list[str]:
    """Comandos del job en el orden en que corren: before_script, script y after_script."""
    return [str(c) for clave in ("before_script", "script", "after_script") for c in job.get(clave, [])]


def _jobs_que_publican(ci: dict) -> dict[str, dict]:
    """Jobs (no plantillas) que hacen `docker push`, propio o heredado con extends."""
    jobs = {
        nombre: _job_efectivo(ci, nombre)
        for nombre, job in ci.items()
        if isinstance(job, dict) and not nombre.startswith(".") and ("script" in job or "extends" in job)
    }
    return {n: j for n, j in jobs.items() if any("docker push" in linea for linea in _lineas_del_job(j))}


def _problemas_de_gitlab(ci: dict, flujos_github: dict[str, tuple[dict, str]]) -> list[str]:
    """Incumplimientos del escaneo de las imágenes en .gitlab-ci.yml (ERR-009, ERR-011).

    Todo job que publica una imagen, propio o heredado de la plantilla, debe construirla, escanearla con
    Trivy (`--exit-code 1`) y solo entonces hacer el primer push.
    """
    problemas = []
    publicadores = _jobs_que_publican(ci)
    if not publicadores:
        return ["ningún job de .gitlab-ci.yml hace docker push (¿cambió la estructura del archivo?)"]
    for nombre, job in publicadores.items():
        # Una línea física por elemento: el escaneo puede venir en un bloque de varias líneas
        lineas = [linea for item in _lineas_del_job(job) for linea in item.splitlines()]
        script = [linea for item in job.get("script", []) for linea in str(item).splitlines()]
        # `docker push` solo en el script: before_script aún no escaneó y after_script corre aunque falle
        for clave in ("before_script", "after_script"):
            if any("docker push" in str(c) for c in job.get(clave, [])):
                problemas.append(
                    f"{nombre}: `docker push` en {clave}; solo se permite en script, tras el escaneo"
                )
        pushes = [i for i, linea in enumerate(script) if "docker push" in linea]
        escaneos = [
            i for i, linea in enumerate(script) if re.search(r"trivy image\b.*--exit-code 1\b", linea)
        ]
        builds = [i for i, linea in enumerate(script) if "docker build" in linea]
        if not pushes or not escaneos or escaneos[0] > pushes[0]:
            problemas.append(f"{nombre}: falta `trivy image ... --exit-code 1` antes del primer docker push")
        elif not builds or builds[0] > escaneos[0]:
            problemas.append(f"{nombre}: el escaneo debe ir después del docker build de la misma imagen")
        else:
            # Se publica lo que se escaneó: el primer push es la imagen escaneada y todo push es de `$IMAGEN:`
            # con una etiqueta que el build creó
            etiquetas = {e for i in builds for e in re.findall(r'-t "([^"]+)"', script[i])}
            escaneada = (re.findall(r'"([^"]+)"', script[escaneos[0]]) or ["(sin imagen entre comillas)"])[-1]
            objetivos = [re.fullmatch(r'docker push "(\$IMAGEN:[^"]+)"', script[i]) for i in pushes]
            if not all(objetivos):
                problemas.append(f'{nombre}: todo push debe ser `docker push "$IMAGEN:<etiqueta>"`')
            else:
                objetivos = [o.group(1) for o in objetivos]
                if objetivos[0] != escaneada:
                    problemas.append(f"{nombre}: el primer push ({objetivos[0]}) no es la imagen escaneada")
                if set(objetivos) - etiquetas:
                    problemas.append(f"{nombre}: se publica una etiqueta que el build no creó")
        # Un job que hereda la plantilla no puede redefinir nada de lo que protege el escaneo
        if "extends" in ci[nombre]:
            for clave in _CLAVES_QUE_UN_HIJO_NO_REDEFINE:
                if clave in ci[nombre]:
                    problemas.append(f"{nombre}: redefine `{clave}` en lugar de heredarlo de la plantilla")
        # El escaneo no puede fallar sin que falle el job
        if "allow_failure" in yaml.safe_dump(job):
            problemas.append(f"{nombre}: allow_failure dejaría pasar un escaneo en rojo")
        # Trivy corre desde una carpeta vacía y sin variables TRIVY_*; con vulnerabilidades y secretos
        bloque = next((str(i) for i in job.get("script", []) if "trivy image" in str(i)), "")
        orden = [bloque.find(marca) for marca in ('cd "$(mktemp -d)"', 'unset "$v"', "trivy image")]
        if min(orden) < 0 or orden != sorted(orden) or "TRIVY_" not in bloque:
            problemas.append(f"{nombre}: Trivy debe correr desde una carpeta vacía y tras quitar las TRIVY_*")
        if "vuln,secret" not in bloque or not re.search(r"\*\) escaneres=vuln,secret ;;", bloque):
            problemas.append(f"{nombre}: el escaneo debe incluir secretos (solo el motor puede ir con vuln)")
        if '--scanners "$escaneres"' not in bloque or len(re.findall(r"escaneres=", bloque)) != 2:
            problemas.append(f"{nombre}: los escáneres deben salir de un único `case` (motor y el resto)")
        # Versión y checksum literales, iguales a los de GitHub
        texto = "\n".join(lineas)
        literal = re.search(r'echo "([0-9a-f]+)\s+/tmp/trivy\.tgz"', texto)
        if not literal or not re.fullmatch(r"[0-9a-f]{64}", literal.group(1)):
            problemas.append(f"{nombre}: el SHA256 literal de Trivy no tiene 64 hex")
        for archivo, (flujo, job_github) in flujos_github.items():
            version, sha256 = _trivy_de_github(flujo, job_github)
            if literal and re.fullmatch(r"[0-9a-f]{64}", literal.group(1)) and literal.group(1) != sha256:
                problemas.append(f"{nombre}: el SHA256 de Trivy no coincide con {archivo}")
            if f"/download/v{version}/trivy_{version}_Linux-64bit.tar.gz" not in texto:
                problemas.append(f"{nombre}: la versión de Trivy no coincide con {archivo}")
        # Nada que se pueda apagar o cambiar con una variable de pipeline o de proyecto
        if re.search(r"ESCANEAR|\bif \[|\bTRIVY_[A-Z_]+=", yaml.safe_dump(job)) or any(
            str(clave).startswith("TRIVY_") for clave in job.get("variables", {})
        ):
            problemas.append(f"{nombre}: el escaneo depende de una variable o de un condicional")
    # La plantilla tampoco publica fuera de su script
    for clave in ("before_script", "after_script"):
        if any("docker push" in str(c) for c in ci[".imagen"].get(clave, [])):
            problemas.append(f".imagen: `docker push` en {clave}")
    # Imágenes del ejecutor por digest
    for imagen in [ci[".imagen"]["image"], *ci[".imagen"]["services"]]:
        if not re.search(_DIGEST, imagen):
            problemas.append(f"imagen sin digest: {imagen}")
    return problemas


def _flujos_de_trivy() -> dict[str, tuple[dict, str]]:
    return {
        "motor-imagen.yml": (_yaml(MOTOR_IMAGEN), "motor-imagen"),
        "agro-imagen.yml": (_yaml(AGRO_IMAGEN), "imagen"),
    }


def test_gitlab_escanea_toda_imagen_antes_de_publicarla_sin_depender_de_variables():
    # Arrange
    ci = _yaml(GITLAB_CI)
    # Act / Assert: ERR-009 y ERR-011 · las variables de proyecto ganan sobre las del YAML: van literales
    assert {"motor", "sitio"} <= set(_jobs_que_publican(ci))
    assert _problemas_de_gitlab(ci, _flujos_de_trivy()) == []


def _sin_escaneo(ci: dict) -> None:
    ci[".imagen"]["script"] = [linea for linea in ci[".imagen"]["script"] if "trivy image" not in linea]


def _escaneo_despues_del_push(ci: dict) -> None:
    ci[".imagen"]["script"].sort(key=lambda linea: "trivy image" in linea)


def _escaneo_antes_del_build(ci: dict) -> None:
    ci[".imagen"]["script"].sort(key=lambda linea: "docker build" in linea)


def _escaneo_condicionado(ci: dict) -> None:
    ci[".imagen"]["variables"]["ESCANEAR_IMAGEN"] = "1"
    ci[".imagen"]["script"] = [
        linea.replace("/tmp/trivy image", 'if [ "$ESCANEAR_IMAGEN" = 1 ]; then /tmp/trivy image')
        for linea in ci[".imagen"]["script"]
    ]


def _escaneo_sin_exit_code(ci: dict) -> None:
    ci[".imagen"]["script"] = [x.replace("--exit-code 1", "--exit-code 0") for x in ci[".imagen"]["script"]]


def _sha_corto(ci: dict) -> None:
    ci[".imagen"]["script"] = [
        re.sub(r'echo "[0-9a-f]{64}', 'echo "abc123', x) for x in ci[".imagen"]["script"]
    ]


def _sha_distinto(ci: dict) -> None:
    ci[".imagen"]["script"] = [
        re.sub(r'echo "[0-9a-f]{64}', 'echo "' + "0" * 64, x) for x in ci[".imagen"]["script"]
    ]


def _version_distinta(ci: dict) -> None:
    ci[".imagen"]["script"] = [
        x.replace("v0.77.0/trivy_0.77.0", "v0.1.0/trivy_0.1.0") for x in ci[".imagen"]["script"]
    ]


def _job_redefine_script_sin_escanear(ci: dict) -> None:
    ci["sitio"]["script"] = [
        'docker build -t "$CI_REGISTRY_IMAGE/sitio" apps/sitio',
        'docker push "$CI_REGISTRY_IMAGE/sitio"',
    ]


def _job_nuevo_que_hereda_y_redefine_el_script(ci: dict) -> None:
    ci["agro"] = {
        "extends": ".imagen",
        "script": ["docker build -t x .", "/tmp/trivy image --exit-code 1 x", "docker push x"],
    }


def _job_suelto_que_publica_sin_escanear(ci: dict) -> None:
    ci["otro"] = {"stage": "build", "script": ["docker build -t x .", "docker push x"]}


def _job_que_publica_en_after_script(ci: dict) -> None:
    ci["otro"] = {"stage": "build", "script": ["docker build -t x ."], "after_script": ["docker push x"]}


def _reemplaza_en_el_script(ci: dict, viejo: str, nuevo: str) -> None:
    script = [str(x) for x in ci[".imagen"]["script"]]
    assert any(viejo in x for x in script), viejo  # la mutación debe aplicar a algo real
    ci[".imagen"]["script"] = [x.replace(viejo, nuevo) for x in script]


def _push_en_after_script_de_la_plantilla(ci: dict) -> None:
    ci[".imagen"]["after_script"].append('docker push "$IMAGEN:$CI_COMMIT_SHORT_SHA"')


def _push_en_before_script_de_la_plantilla(ci: dict) -> None:
    ci[".imagen"]["before_script"].append('docker push "$IMAGEN:$CI_COMMIT_SHORT_SHA"')


def _hijo_con_before_script(ci: dict) -> None:
    ci["sitio"]["before_script"] = ["true"]


def _hijo_con_after_script(ci: dict) -> None:
    ci["sitio"]["after_script"] = ["true"]


def _hijo_con_otra_image(ci: dict) -> None:
    ci["sitio"]["image"] = "docker:28@sha256:" + "0" * 64


def _hijo_con_otros_services(ci: dict) -> None:
    ci["sitio"]["services"] = ["docker:28-dind@sha256:" + "0" * 64]


def _hijo_con_allow_failure(ci: dict) -> None:
    ci["sitio"]["allow_failure"] = True


def _plantilla_con_allow_failure(ci: dict) -> None:
    ci[".imagen"]["allow_failure"] = True


def _push_de_otra_imagen(ci: dict) -> None:
    _reemplaza_en_el_script(ci, 'docker push "$IMAGEN:$CI_COMMIT_SHORT_SHA"', 'docker push "otro/registro:x"')


def _push_de_una_etiqueta_que_no_se_construyo(ci: dict) -> None:
    ci[".imagen"]["script"].append('docker push "$IMAGEN:latest"')


def _escaneo_de_otra_etiqueta(ci: dict) -> None:
    _reemplaza_en_el_script(ci, '"$IMAGEN:$CI_COMMIT_SHORT_SHA")', '"$IMAGEN:$CI_COMMIT_REF_SLUG")')


def _escaneo_sin_quitar_las_trivy(ci: dict) -> None:
    _reemplaza_en_el_script(ci, 'unset "$v"', "true")


def _escaneo_sin_carpeta_vacia(ci: dict) -> None:
    _reemplaza_en_el_script(ci, 'cd "$(mktemp -d)"', "cd .")


def _escaneo_antes_de_quitar_las_trivy(ci: dict) -> None:
    _reemplaza_en_el_script(ci, "/tmp/trivy image", "/tmp/trivy image --config trivy.yaml")
    ci[".imagen"]["script"] = [
        x.replace('cd "$(mktemp -d)"', '/tmp/trivy image x; cd "$(mktemp -d)"')
        for x in ci[".imagen"]["script"]
    ]


def _escaneo_solo_vulnerabilidades(ci: dict) -> None:
    _reemplaza_en_el_script(ci, "*) escaneres=vuln,secret", "*) escaneres=vuln")


def _variable_trivy_en_el_job(ci: dict) -> None:
    ci["sitio"]["variables"]["TRIVY_SEVERITY"] = "LOW"


def _exporta_trivy_en_el_script(ci: dict) -> None:
    _reemplaza_en_el_script(ci, "case ", "export TRIVY_EXIT_CODE=0\ncase ")


def _imagen_sin_digest(ci: dict) -> None:
    ci[".imagen"]["image"] = "docker:28"


def _servicio_sin_digest(ci: dict) -> None:
    ci[".imagen"]["services"] = ["docker:28-dind"]


@pytest.mark.parametrize(
    "rompe",
    [
        _sin_escaneo,
        _escaneo_despues_del_push,
        _escaneo_antes_del_build,
        _escaneo_condicionado,
        _escaneo_sin_exit_code,
        _sha_corto,
        _sha_distinto,
        _version_distinta,
        _job_redefine_script_sin_escanear,
        _job_nuevo_que_hereda_y_redefine_el_script,
        _job_suelto_que_publica_sin_escanear,
        _job_que_publica_en_after_script,
        _push_en_after_script_de_la_plantilla,
        _push_en_before_script_de_la_plantilla,
        _hijo_con_before_script,
        _hijo_con_after_script,
        _hijo_con_otra_image,
        _hijo_con_otros_services,
        _hijo_con_allow_failure,
        _plantilla_con_allow_failure,
        _push_de_otra_imagen,
        _push_de_una_etiqueta_que_no_se_construyo,
        _escaneo_de_otra_etiqueta,
        _escaneo_sin_quitar_las_trivy,
        _escaneo_sin_carpeta_vacia,
        _escaneo_antes_de_quitar_las_trivy,
        _escaneo_solo_vulnerabilidades,
        _variable_trivy_en_el_job,
        _exporta_trivy_en_el_script,
        _imagen_sin_digest,
        _servicio_sin_digest,
    ],
    ids=lambda f: f.__name__.strip("_"),
)
def test_detecta_un_escaneo_de_gitlab_debilitado(rompe):
    # Arrange: copia del .gitlab-ci.yml real con un debilitamiento
    ci = copy.deepcopy(_yaml(GITLAB_CI))
    rompe(ci)
    # Act / Assert
    assert _problemas_de_gitlab(ci, _flujos_de_trivy()), rompe.__name__


# --- «Imagen Agro» (ERR-011): publicar solo desde main o una etiqueta v*, y nada de credenciales fuera ---

_EVENTOS_Y_REFS = [
    ("push", "refs/heads/main", True),
    ("push", "refs/tags/v1.2.3", True),
    ("push", "refs/heads/develop", False),
    ("push", "refs/heads/v1-experimento", False),  # una rama que empieza por v no es una etiqueta
    ("push", "refs/tags/prueba", False),
    ("schedule", "refs/heads/main", False),
    ("pull_request", "refs/pull/154/merge", False),
    ("workflow_dispatch", "refs/heads/main", False),
]


def _evalua_condicion(condicion: str, evento: str, ref: str) -> bool:
    """Evalúa un `if:` de Actions con la gramática mínima que usa el repo (==, &&, ||, startsWith)."""
    assert re.fullmatch(r"[\w\s.'()=&|,/-]+", condicion), (
        f"condición fuera de la gramática admitida: {condicion}"
    )
    python = condicion.replace("&&", " and ").replace("||", " or ")
    contexto = {"github": SimpleNamespace(event_name=evento, ref=ref), "startsWith": str.startswith}
    return bool(eval(python, {"__builtins__": {}}, contexto))  # noqa: S307 · texto del propio repo, validado arriba


def _problemas_de_publicacion_de_agro(flujo: dict) -> list[str]:
    """Incumplimientos de ERR-011 en agro-imagen.yml: solo main y v* publican; develop y el horario no."""
    problemas = []
    disparadores = flujo.get("on", flujo.get(True))
    if "develop" not in disparadores["push"]["branches"] or "main" not in disparadores["push"]["branches"]:
        problemas.append("el push debe correr en main y en develop")
    if "paths" in disparadores["push"]:
        problemas.append("el push no debe filtrar por paths: dejaría main sin construir")
    if not disparadores.get("schedule"):
        problemas.append("falta el horario semanal")
    imagen, publicar = flujo["jobs"]["imagen"], flujo["jobs"]["publicar"]
    # El job `publicar` y los pasos que guardan y suben el artefacto comparten la misma condición estricta
    condiciones = {"publicar": publicar.get("if", "")}
    for paso in imagen["steps"]:
        guarda = "docker save" in paso.get("run", "") or "upload-artifact" in paso.get("uses", "")
        if guarda:
            condiciones[paso.get("name") or paso["uses"]] = paso.get("if", "")
    if len(condiciones) != 3:
        problemas.append("faltan los pasos que guardan y suben el artefacto, o el job publicar")
    for donde, condicion in condiciones.items():
        for evento, ref, debe in _EVENTOS_Y_REFS:
            try:
                resultado = _evalua_condicion(condicion, evento, ref) if condicion else True
            except (AssertionError, SyntaxError, NameError, TypeError):
                problemas.append(f"{donde}: condición ilegible: {condicion!r}")
                break
            if resultado != debe:
                problemas.append(f"{donde}: con {evento} en {ref} {'debe' if debe else 'no debe'} correr")
    # Las credenciales y el environment del Registry viven solo en `publicar`
    if "secrets." in yaml.safe_dump(imagen) or "environment" in imagen:
        problemas.append("el job imagen no debe usar secretos ni el environment del Registry")
    if "registry-agro" not in str(publicar.get("environment")):
        problemas.append("publicar debe usar el environment registry-agro")
    return problemas


def test_agro_solo_publica_desde_main_o_etiquetas_v():
    # Arrange / Act / Assert: ERR-011 · en develop y por horario construye y escanea, pero nunca publica
    assert _problemas_de_publicacion_de_agro(_yaml(AGRO_IMAGEN)) == []


def _publicar_en_cualquier_push(flujo: dict) -> None:
    flujo["jobs"]["publicar"]["if"] = "github.event_name == 'push'"


def _publicar_tambien_en_develop(flujo: dict) -> None:
    flujo["jobs"]["publicar"]["if"] = (
        "github.event_name == 'push' && (github.ref == 'refs/heads/main' "
        "|| github.ref == 'refs/heads/develop' || startsWith(github.ref, 'refs/tags/v'))"
    )


def _publicar_sin_condicion(flujo: dict) -> None:
    del flujo["jobs"]["publicar"]["if"]


def _publicar_con_el_horario(flujo: dict) -> None:
    flujo["jobs"]["publicar"]["if"] = (
        "github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/tags/v')"
    )


def _publicar_con_condicion_negada(flujo: dict) -> None:
    flujo["jobs"]["publicar"]["if"] = "!(github.ref == 'refs/heads/develop')"


def _subir_artefacto_en_cualquier_push(flujo: dict) -> None:
    for paso in flujo["jobs"]["imagen"]["steps"]:
        if "upload-artifact" in paso.get("uses", ""):
            paso["if"] = "github.event_name == 'push'"


def _guardar_imagen_sin_condicion(flujo: dict) -> None:
    for paso in flujo["jobs"]["imagen"]["steps"]:
        if "docker save" in paso.get("run", ""):
            del paso["if"]


def _secreto_fuera_de_publicar(flujo: dict) -> None:
    flujo["jobs"]["imagen"]["steps"][0]["env"] = {"TOKEN": "${{ secrets.GITLAB_REGISTRY_TOKEN }}"}


def _push_con_paths(flujo: dict) -> None:
    flujo["on"]["push"]["paths"] = ["apps/sitio/**"]


def _sin_push_a_develop(flujo: dict) -> None:
    flujo["on"]["push"]["branches"] = ["main"]


def _sin_horario(flujo: dict) -> None:
    del flujo["on"]["schedule"]


@pytest.mark.parametrize(
    "rompe",
    [
        _publicar_en_cualquier_push,
        _publicar_tambien_en_develop,
        _publicar_sin_condicion,
        _publicar_con_el_horario,
        _publicar_con_condicion_negada,
        _subir_artefacto_en_cualquier_push,
        _guardar_imagen_sin_condicion,
        _secreto_fuera_de_publicar,
        _push_con_paths,
        _sin_push_a_develop,
        _sin_horario,
    ],
    ids=lambda f: f.__name__.strip("_"),
)
def test_detecta_una_publicacion_de_agro_mas_permisiva(rompe):
    # Arrange: copia del workflow real; PyYAML lee la clave `on` como True
    flujo = copy.deepcopy(_yaml(AGRO_IMAGEN))
    if True in flujo:
        flujo["on"] = flujo.pop(True)
    rompe(flujo)
    # Act / Assert
    assert _problemas_de_publicacion_de_agro(flujo), rompe.__name__


# --- Escaneo de Trivy en los workflows de GitHub (ERR-011): quitarlo o cegarlo hace fallar una prueba ---

# (archivo, job que construye y escanea, job que publica o None)
_FLUJOS_CON_ESCANEO = {
    "agro": (AGRO_IMAGEN, "imagen", "publicar"),
    "motor": (MOTOR_IMAGEN, "motor-imagen", None),
}
_HERRAMIENTAS_DE_NODE = ("npm", "npx", "corepack", "yarn", "yarnpkg")


def _paso_de_trivy(job: dict) -> dict | None:
    return next((p for p in job["steps"] if "Trivy" in p.get("name", "")), None)


def _problemas_del_escaneo_de_github(flujo: dict, job_escaneo: str, job_publicar: str | None) -> list[str]:
    """Incumplimientos del escaneo de Trivy y de sus permisos en un workflow de imagen (ERR-011)."""
    problemas = []
    job = flujo["jobs"][job_escaneo]
    paso = _paso_de_trivy(job)
    if paso is None:
        return ["falta el paso de Trivy"]
    run = paso.get("run", "")
    # Falla con HIGH o CRITICAL, y nada lo esconde
    if not re.search(r"--exit-code 1\b", run):
        problemas.append("Trivy sin `--exit-code 1`")
    severidad = re.search(r"--severity\s+(\S+)", run)
    if not severidad or set(severidad.group(1).split(",")) != {"HIGH", "CRITICAL"}:
        problemas.append("Trivy debe fallar con HIGH y CRITICAL")
    if "|| true" in run or "||true" in run:
        problemas.append("Trivy con `|| true`")
    if paso.get("continue-on-error") or job.get("continue-on-error"):
        problemas.append("continue-on-error en el escaneo o en su job")
    # Binario con versión, checksum y solo por HTTPS
    if "sha256sum -c" not in run or not paso.get("env", {}).get("SHA256"):
        problemas.append("Trivy sin verificación de checksum")
    if "--proto '=https'" not in run:
        problemas.append("curl de Trivy sin `--proto '=https'`")
    # Carpeta vacía, sin variables TRIVY_*, y Trivy llamado por su ruta absoluta
    marcas = ['vacio="$(mktemp -d)"', 'unset "$v"', 'cd "$vacio"', '"$trivy" image']
    posiciones = [run.find(m) for m in marcas]
    if min(posiciones) < 0 or posiciones != sorted(posiciones):
        problemas.append("Trivy debe correr desde una carpeta vacía y tras quitar las variables TRIVY_*")
    # Ningún checkout deja credenciales en el repositorio local
    for p in job["steps"]:
        if (
            "actions/checkout" in p.get("uses", "")
            and p.get("with", {}).get("persist-credentials") is not False
        ):
            problemas.append("checkout sin `persist-credentials: false`")
    # Permisos mínimos en el workflow y en cada job
    if flujo.get("permissions") != {"contents": "read"}:
        problemas.append("los permisos del workflow deben ser solo contents: read")
    for nombre, j in flujo["jobs"].items():
        if "permissions" in j and not set(j["permissions"].items()) <= {("contents", "read")}:
            problemas.append(f"el job {nombre} pide más permisos que contents: read")
    # Secretos: solo en el job que publica
    fuera_de_publicar = {k: v for k, v in flujo.items() if k != "jobs"} | {
        n: j for n, j in flujo["jobs"].items() if n != job_publicar
    }
    if "secrets." in yaml.safe_dump(fuera_de_publicar):
        problemas.append("hay un secreto fuera del job que publica")
    if job_publicar is None:
        return problemas
    # Solo el flujo de agro: comprobación de npm y orden escanear -> guardar -> subir -> publicar
    pasos = job["steps"]
    posicion_trivy = pasos.index(paso)
    npm = [
        i
        for i, p in enumerate(pasos)
        if "command -v" in p.get("run", "") and all(h in p["run"] for h in _HERRAMIENTAS_DE_NODE)
    ]
    if not npm or "exit" not in pasos[npm[0]]["run"]:
        problemas.append("falta el paso que comprueba que la imagen no trae npm, npx, corepack ni yarn")
    guardan = [
        i
        for i, p in enumerate(pasos)
        if "docker save" in p.get("run", "") or "upload-artifact" in p.get("uses", "")
    ]
    if len(guardan) != 2 or min(guardan) < posicion_trivy:
        problemas.append("guardar y subir la imagen debe ir después de escanearla con Trivy")
    needs = flujo["jobs"][job_publicar].get("needs")
    if job_escaneo not in ([needs] if isinstance(needs, str) else needs or []):
        problemas.append(f"{job_publicar} debe depender de {job_escaneo} (needs)")
    return problemas


@pytest.mark.parametrize("clave", sorted(_FLUJOS_CON_ESCANEO))
def test_los_workflows_de_imagen_escanean_con_trivy_sin_poder_cegarlo(clave):
    # Arrange
    ruta, job, publicar = _FLUJOS_CON_ESCANEO[clave]
    # Act / Assert: ERR-011 · carpeta vacía, sin TRIVY_*, falla con HIGH y CRITICAL, permisos mínimos
    assert _problemas_del_escaneo_de_github(_yaml(ruta), job, publicar) == []


def _reemplaza_en_trivy(flujo: dict, job: str, viejo: str, nuevo: str) -> None:
    paso = _paso_de_trivy(flujo["jobs"][job])
    assert viejo in paso["run"], viejo  # la mutación debe aplicar a algo real
    paso["run"] = paso["run"].replace(viejo, nuevo)


def _trivy_sin_exit_code(f, j, p):
    _reemplaza_en_trivy(f, j, "--exit-code 1", "--exit-code 0")


def _trivy_sin_high(f, j, p):
    _reemplaza_en_trivy(f, j, "--severity HIGH,CRITICAL", "--severity CRITICAL")


def _trivy_sin_critical(f, j, p):
    _reemplaza_en_trivy(f, j, "--severity HIGH,CRITICAL", "--severity HIGH")


def _trivy_con_or_true(f, j, p):
    paso = _paso_de_trivy(f["jobs"][j])
    paso["run"] = paso["run"].rstrip("\n") + " || true\n"


def _trivy_con_continue_on_error(f, j, p):
    _paso_de_trivy(f["jobs"][j])["continue-on-error"] = True


def _job_con_continue_on_error(f, j, p):
    f["jobs"][j]["continue-on-error"] = True


def _trivy_sin_carpeta_vacia(f, j, p):
    _reemplaza_en_trivy(f, j, 'cd "$vacio"', "true")


def _trivy_sin_quitar_las_variables(f, j, p):
    _reemplaza_en_trivy(f, j, 'unset "$v"', "true")


def _trivy_sin_checksum(f, j, p):
    _reemplaza_en_trivy(f, j, "sha256sum -c -", "cat")


def _curl_sin_proto(f, j, p):
    _reemplaza_en_trivy(f, j, "--proto '=https' ", "")


def _checkout_con_credenciales(f, j, p):
    for paso in f["jobs"][j]["steps"]:
        if "actions/checkout" in paso.get("uses", ""):
            paso.pop("with", None)


def _permisos_del_workflow_crecen(f, j, p):
    f["permissions"]["packages"] = "write"


def _permisos_de_un_job_crecen(f, j, p):
    f["jobs"][j]["permissions"] = {"contents": "read", "id-token": "write"}


def _secreto_en_el_job_de_escaneo(f, j, p):
    f["jobs"][j]["steps"][0]["env"] = {"TOKEN": "${{ secrets.GITLAB_REGISTRY_TOKEN }}"}


def _secreto_en_el_workflow(f, j, p):
    f["env"]["TOKEN"] = "${{ secrets.GITLAB_REGISTRY_TOKEN }}"


def _sin_el_paso_de_trivy(f, j, p):
    f["jobs"][j]["steps"] = [s for s in f["jobs"][j]["steps"] if "Trivy" not in s.get("name", "")]


def _publicar_sin_needs(f, j, p):
    del f["jobs"][p]["needs"]


def _publicar_dependiendo_de_otro_job(f, j, p):
    f["jobs"][p]["needs"] = ["otro"]


def _mover_antes_de_trivy(f, j, p, buscar):
    pasos = f["jobs"][j]["steps"]
    paso = next(s for s in pasos if buscar(s))
    pasos.remove(paso)
    pasos.insert(pasos.index(_paso_de_trivy(f["jobs"][j])), paso)


def _docker_save_antes_de_trivy(f, j, p):
    _mover_antes_de_trivy(f, j, p, lambda s: "docker save" in s.get("run", ""))


def _subir_artefacto_antes_de_trivy(f, j, p):
    _mover_antes_de_trivy(f, j, p, lambda s: "upload-artifact" in s.get("uses", ""))


def _sin_el_paso_de_npm(f, j, p):
    f["jobs"][j]["steps"] = [s for s in f["jobs"][j]["steps"] if "command -v" not in s.get("run", "")]


_MUTACIONES_COMUNES = [
    _trivy_sin_exit_code,
    _trivy_sin_high,
    _trivy_sin_critical,
    _trivy_con_or_true,
    _trivy_con_continue_on_error,
    _job_con_continue_on_error,
    _trivy_sin_carpeta_vacia,
    _trivy_sin_quitar_las_variables,
    _trivy_sin_checksum,
    _curl_sin_proto,
    _checkout_con_credenciales,
    _permisos_del_workflow_crecen,
    _permisos_de_un_job_crecen,
    _secreto_en_el_job_de_escaneo,
    _secreto_en_el_workflow,
    _sin_el_paso_de_trivy,
]
_MUTACIONES_SOLO_AGRO = [
    _publicar_sin_needs,
    _publicar_dependiendo_de_otro_job,
    _docker_save_antes_de_trivy,
    _subir_artefacto_antes_de_trivy,
    _sin_el_paso_de_npm,
]
_CASOS_DE_MUTACION = [("agro", m) for m in _MUTACIONES_COMUNES + _MUTACIONES_SOLO_AGRO] + [
    ("motor", m) for m in _MUTACIONES_COMUNES
]


@pytest.mark.parametrize(
    "clave,rompe", _CASOS_DE_MUTACION, ids=lambda x: x if isinstance(x, str) else x.__name__
)
def test_detecta_un_escaneo_de_github_debilitado(clave, rompe):
    # Arrange: copia del workflow real con un debilitamiento
    ruta, job, publicar = _FLUJOS_CON_ESCANEO[clave]
    flujo = copy.deepcopy(_yaml(ruta))
    flujo.setdefault("env", {})
    rompe(flujo, job, publicar)
    # Act / Assert
    assert _problemas_del_escaneo_de_github(flujo, job, publicar), (clave, rompe.__name__)


# --- Ningún archivo versionado puede configurar ni callar a Trivy (ERR-011) ---

_CONFIGURACION_DE_TRIVY = re.compile(r"(^|/)(\.trivyignore[^/]*|\.?trivy[^/]*\.ya?ml)$", re.I)


def _rutas_del_repo() -> list[str]:
    """Rutas versionadas y nuevas sin ignorar (así un archivo recién creado ya cuenta antes del commit)."""
    salida = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        cwd=RAIZ.parent,
        capture_output=True,
        check=True,
    ).stdout.decode("utf-8")
    return [r for r in salida.split("\0") if r and Path(RAIZ.parent, r).is_file()]


def test_ningun_archivo_del_repo_configura_o_calla_a_trivy():
    # Arrange / Act
    encontrados = [r for r in _rutas_del_repo() if _CONFIGURACION_DE_TRIVY.search(r)]
    # Assert: Trivy lee `.trivyignore` y `trivy.yaml` del directorio de trabajo; se corre desde una carpeta
    # vacía, pero un archivo así en el repo es un intento de ocultar hallazgos y debe pasar por revisión
    assert encontrados == []


@pytest.mark.parametrize(
    "ruta",
    [
        ".trivyignore",
        "apps/sitio/.trivyignore",
        ".trivyignore.yaml",
        "trivy.yaml",
        "trivy.yml",
        "ci/trivy-ci.yaml",
    ],
)
def test_reconoce_los_archivos_que_configuran_o_callan_a_trivy(ruta):
    # Arrange / Act / Assert
    assert _CONFIGURACION_DE_TRIVY.search(ruta), ruta


@pytest.mark.parametrize(
    "ruta", [".github/workflows/motor-imagen.yml", "motor/trivy_notas.md", "src/trivial.yaml"]
)
def test_no_confunde_otros_archivos_con_la_configuracion_de_trivy(ruta):
    # Arrange / Act / Assert
    assert not _CONFIGURACION_DE_TRIVY.search(ruta), ruta


# --- Compose de agro (ERR-011): toda imagen literal va fijada por digest ---

COMPOSE_AGRO = RAIZ.parent / "deploy" / "agro" / "docker-compose.yml"
_SCRIPTS_CON_CADDY = [
    RAIZ.parent / "deploy" / "agro" / "actualizar-ips-cloudflare.sh",
    RAIZ.parent / "deploy" / "agro" / "pruebas" / "caddy-origen.sh",
]


def _imagenes_de_compose_sin_digest(compose: dict) -> list[str]:
    """`image:` literales sin digest (las que salen de una variable las arma desplegar.sh y quedan fuera)."""
    imagenes = [s["image"] for s in compose["services"].values() if "image" in s]
    return [i for i in imagenes if "$" not in i and not re.search(_DIGEST, i)]


def test_el_compose_de_agro_fija_caddy_por_digest():
    # Arrange
    compose = _yaml(COMPOSE_AGRO)
    # Act / Assert: ERR-011 · la etiqueta de Caddy cambia sin que cambie el repo; Dependabot sube el digest
    assert _imagenes_de_compose_sin_digest(compose) == []
    assert re.search(_DIGEST, compose["services"]["caddy"]["image"])


def test_los_scripts_de_agro_usan_el_mismo_digest_de_caddy_que_el_compose():
    # Arrange
    digest = re.search(r"@sha256:[0-9a-f]{64}", _yaml(COMPOSE_AGRO)["services"]["caddy"]["image"]).group(0)
    # Act / Assert: cada script que baja Caddy lo hace por el mismo digest que el compose
    for script in _SCRIPTS_CON_CADDY:
        imagenes = re.findall(r"caddy:\d[\w.-]*(?:@sha256:[0-9a-f]{64})?", script.read_text(encoding="utf-8"))
        assert imagenes, script.name
        assert all(i.endswith(digest) for i in imagenes), (script.name, imagenes)


@pytest.mark.parametrize(
    "servicios",
    [
        {"caddy": {"image": "caddy:2.10-alpine"}},
        {"caddy": {"image": "caddy:2.10-alpine@sha256:abc"}},
        {"caddy": {"image": "caddy:2.10-alpine" + _SHA}, "otro": {"image": "redis:7"}},
    ],
)
def test_detecta_una_imagen_de_compose_sin_digest(servicios):
    # Arrange / Act / Assert
    assert _imagenes_de_compose_sin_digest({"services": servicios}), servicios


def test_no_marca_las_imagenes_de_compose_con_digest_ni_las_que_salen_de_una_variable():
    # Arrange
    servicios = {
        "agro": {"image": "${IMAGEN_AGRO:?falta}${REFERENCIA:?falta}"},
        "caddy": {"image": "c:1" + _SHA},
    }
    # Act / Assert
    assert _imagenes_de_compose_sin_digest({"services": servicios}) == []


# --- Imagen final del sitio (ERR-011): sin npm, npx, corepack ni yarn ---

SITIO_DOCKERFILE = RAIZ.parent / "apps" / "sitio" / "Dockerfile"
_A_BORRAR = {
    "/usr/local/bin/npm",
    "/usr/local/bin/npx",
    "/usr/local/bin/corepack",
    "/usr/local/bin/yarn",
    "/usr/local/bin/yarnpkg",
    "/usr/local/lib/node_modules/npm",
    "/usr/local/lib/node_modules/corepack",
    "/opt/yarn-*",
}


def _herramientas_sin_borrar(texto: str) -> set[str]:
    """Rutas de `_A_BORRAR` que la etapa final no borra con `rm` antes de `USER`."""
    etapa_final = re.split(r"^FROM\s", _comandos(texto), flags=re.M)[-1]
    borradas: set[str] = set()
    for linea in etapa_final.splitlines():
        if re.match(r"USER\s", linea):
            break  # lo que se borra después de USER ya no tendría permiso
        if linea.startswith("RUN"):
            for segmento in re.split(r"&&|;", linea):
                partes = segmento.split()
                if partes[:1] == ["RUN"]:
                    partes = partes[1:]
                if partes[:1] == ["rm"]:
                    borradas |= {p for p in partes[1:] if not p.startswith("-")}
    return _A_BORRAR - borradas


def test_la_etapa_final_del_sitio_borra_npm_npx_corepack_y_yarn():
    # Arrange / Act / Assert: ERR-011 · Trivy halló 35 avisos corregibles en el npm empaquetado de la base
    assert _herramientas_sin_borrar(SITIO_DOCKERFILE.read_text(encoding="utf-8")) == set()


_BORRADO_COMPLETO = "RUN rm -rf " + " ".join(sorted(_A_BORRAR))


@pytest.mark.parametrize(
    "texto",
    [
        "FROM node:22-alpine AS runtime\nUSER app",
        f"FROM node:22-alpine AS runtime\nUSER app\n{_BORRADO_COMPLETO}",  # después de USER no hay permiso
        "FROM node:22-alpine AS runtime\nRUN rm -rf /usr/local/bin/npm /usr/local/bin/npx\nUSER app",
        "FROM node:22-alpine AS runtime\nRUN rm -rf /usr/local/lib/node_modules/npm\nUSER app",
        f"{_BORRADO_COMPLETO}\nFROM node:22-alpine AS runtime\nUSER app",  # solo se borró en otra etapa
        f"FROM node:22-alpine AS runtime\nRUN echo {' '.join(sorted(_A_BORRAR))}\nUSER app",
    ],
)
def test_detecta_una_etapa_final_que_conserva_las_herramientas_de_compilacion(texto):
    # Arrange / Act / Assert
    assert _herramientas_sin_borrar(texto)


def test_no_marca_la_etapa_final_que_borra_todo_antes_de_user():
    # Arrange
    etapas = "FROM node:22-alpine AS build\nFROM node:22-alpine AS runtime\n"
    texto = etapas + _BORRADO_COMPLETO + " \\\n    && true\nUSER app"
    # Act / Assert
    assert _herramientas_sin_borrar(texto) == set()
