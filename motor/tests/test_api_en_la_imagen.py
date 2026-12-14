"""ERR-010 (AC9): la CI importa la API DENTRO de la imagen y el workflow se dispara con lo que la rompe.

El PR 171 de Dependabot sacó `orjson` del lock sin actualizar `langgraph-checkpoint-sqlite`: la API dejó de
arrancar (`ModuleNotFoundError` al importar la memoria) y el job de la imagen siguió en verde, porque su
prueba de humo solo importaba `torch`. Estas pruebas exigen el paso que lo habría detenido (GitHub y GitLab).
"""

import copy
import re
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parents[1]
MOTOR_IMAGEN = RAIZ.parent / ".github" / "workflows" / "motor-imagen.yml"
GITLAB_CI = RAIZ.parent / ".gitlab-ci.yml"
DOCKERFILE = RAIZ / "Dockerfile"
PYTHON_DE_LA_IMAGEN = "/app/.venv/bin/python"
# Lo que cambia el arranque de la API: el lock, el código y la propia receta de la imagen
RUTAS_QUE_ROMPEN_EL_ARRANQUE = (
    "motor/uv.lock",
    "motor/pyproject.toml",
    "motor/src/sb_asistente/view/api.py",
    "motor/src/sb_asistente/model/memoria.py",
    "motor/Dockerfile",
    ".github/workflows/motor-imagen.yml",
)
# Nada de esto puede aparecer en el `docker run` del paso: abre la red, pasa secretos o monta archivos
PROHIBIDO_EN_EL_RUN = (
    r"(^|\s)-e\s",
    r"--env\b",
    r"--env-file",
    r"(^|\s)-v\s",
    r"--volume",
    r"--mount",
    r"--network[ =](?!none\b)",
    r"--net[ =]",
    r"--privileged",
    r"\|\|\s*true",
    r"\$\{\{",
)


def _yaml(ruta: Path) -> dict:
    return yaml.safe_load(ruta.read_text(encoding="utf-8"))


def _regex_de_glob(patron: str) -> re.Pattern[str]:
    """Glob de GitHub/GitLab (`**` cruza carpetas, `*` no) a expresión regular."""
    partes = re.split(r"(\*\*/?|\*)", patron)
    cuerpo = "".join(
        {"**/": "(?:.*/)?", "**": ".*", "*": "[^/]*"}.get(p, re.escape(p)) for p in partes if p != ""
    )
    return re.compile(rf"^{cuerpo}$")


def _cubre(patrones: list[str], ruta: str) -> bool:
    return any(_regex_de_glob(p).match(ruta) for p in patrones)


def _paso_de_importar(pasos: list[dict]) -> list[int]:
    return [i for i, p in enumerate(pasos) if "sb_asistente.view.api" in p.get("run", "")]


def _problemas_del_docker_run(texto: str, imagen: str) -> list[str]:
    problemas = []
    if "docker run" not in texto:
        problemas.append("no corre la imagen con `docker run`")
    if not re.search(r"--network none\b", texto):
        problemas.append("falta `--network none`")
    if not re.search(rf"--entrypoint {re.escape(PYTHON_DE_LA_IMAGEN)}\b", texto):
        problemas.append(f"debe usar el python del venv de la imagen ({PYTHON_DE_LA_IMAGEN})")
    if imagen not in texto:
        problemas.append(f"debe correr la imagen recién construida ({imagen})")
    if not re.search(r"""find_spec\('orjson'\) is None""", texto) or "assert " not in texto:
        problemas.append(
            "debe fallar si `orjson` está instalado en la imagen (assert ... find_spec('orjson') is None)"
        )
    if not re.search(r"""-c\s+["'][^"']*\bimport sb_asistente\.view\.api\b""", texto):
        problemas.append("debe importar `sb_asistente.view.api` con `python -c`")
    problemas += [f"el run no puede contener «{p}»" for p in PROHIBIDO_EN_EL_RUN if re.search(p, texto)]
    return problemas


def _problemas_de_github(flujo: dict) -> list[str]:
    pasos = flujo["jobs"]["motor-imagen"]["steps"]
    posiciones = _paso_de_importar(pasos)
    if len(posiciones) != 1:
        return [f"debe haber un solo paso que importe la API (hay {len(posiciones)})"]
    posicion = posiciones[0]
    paso = pasos[posicion]
    problemas = _problemas_del_docker_run(paso["run"], "motor-imagen:ci")
    for clave in ("if", "continue-on-error", "env"):
        if clave in paso:
            problemas.append(f"el paso no puede llevar `{clave}`")
    construir = [i for i, p in enumerate(pasos) if "docker build" in p.get("run", "")]
    escanear = [i for i, p in enumerate(pasos) if "trivy" in p.get("run", "")]
    if not construir or construir[0] > posicion:
        problemas.append("debe ir después de construir la imagen")
    if not escanear or posicion > escanear[0]:
        problemas.append("debe ir antes de escanear la imagen con Trivy")
    return problemas


def _problemas_de_gitlab(ci: dict) -> list[str]:
    script = [linea for item in ci[".imagen"]["script"] for linea in str(item).splitlines()]
    posiciones = [i for i, linea in enumerate(script) if "sb_asistente.view.api" in linea]
    if len(posiciones) != 1:
        return [f"debe haber una sola línea que importe la API (hay {len(posiciones)})"]
    posicion = posiciones[0]
    linea = script[posicion]
    problemas = _problemas_del_docker_run(linea, '"$IMAGEN:$CI_COMMIT_SHORT_SHA"')
    # Solo el motor tiene API de Python: el sitio hereda la misma plantilla y no debe correr el paso
    if not re.search(r'case "\$IMAGEN_NOMBRE" in motor\) .*;; esac', linea):
        problemas.append('debe ejecutarse solo para la imagen del motor (`case "$IMAGEN_NOMBRE" in motor)`)')
    construir = [i for i, x in enumerate(script) if "docker build" in x]
    escanear = [i for i, x in enumerate(script) if "trivy image" in x]
    publicar = [i for i, x in enumerate(script) if "docker push" in x]
    if not construir or construir[0] > posicion:
        problemas.append("debe ir después del docker build")
    if not escanear or not publicar or posicion > escanear[0] or posicion > publicar[0]:
        problemas.append("debe ir antes de escanear y de publicar la imagen")
    return problemas


# --- Lo que hay hoy ------------------------------------------------------------------------------


def test_github_importa_la_api_dentro_de_la_imagen_sin_red_ni_secretos():
    # Arrange / Act / Assert
    assert _problemas_de_github(_yaml(MOTOR_IMAGEN)) == []


def test_gitlab_importa_la_api_dentro_de_la_imagen_antes_de_escanear_y_publicar():
    # Arrange / Act / Assert
    assert _problemas_de_gitlab(_yaml(GITLAB_CI)) == []


def test_el_python_del_paso_es_el_del_venv_que_usa_la_imagen():
    # Arrange
    texto = DOCKERFILE.read_text(encoding="utf-8")
    # Act / Assert: el paso llama /app/.venv/bin/python; el Dockerfile arma ese venv y lo pone en el PATH
    assert 'PATH="/app/.venv/bin:$PATH"' in texto
    assert "COPY --from=builder /app/.venv /app/.venv" in texto
    assert PYTHON_DE_LA_IMAGEN == "/app/.venv" + "/bin/python"


def test_el_paso_no_usa_secretos_del_repositorio():
    # Arrange
    texto = MOTOR_IMAGEN.read_text(encoding="utf-8")
    paso = next(
        p
        for p in _yaml(MOTOR_IMAGEN)["jobs"]["motor-imagen"]["steps"]
        if "sb_asistente.view.api" in p.get("run", "")
    )
    # Act / Assert
    assert "secrets." not in paso["run"] and "secrets." not in texto


# --- Cuándo se dispara ---------------------------------------------------------------------------


@pytest.mark.parametrize("evento", ["pull_request", "push"])
@pytest.mark.parametrize("ruta", RUTAS_QUE_ROMPEN_EL_ARRANQUE)
def test_el_workflow_de_la_imagen_se_dispara_cuando_cambia_lo_que_rompe_el_arranque(evento, ruta):
    # Arrange: PyYAML lee la clave `on` como True
    flujo = _yaml(MOTOR_IMAGEN)
    disparadores = flujo.get("on", flujo.get(True))
    # Act / Assert
    assert _cubre(disparadores[evento]["paths"], ruta), (evento, ruta)


def test_el_workflow_de_la_imagen_corre_tambien_cada_semana():
    # Arrange
    flujo = _yaml(MOTOR_IMAGEN)
    # Act / Assert
    assert "schedule" in flujo.get("on", flujo.get(True))


def test_el_job_de_gitlab_del_motor_se_dispara_con_el_lock_y_el_codigo():
    # Arrange
    reglas = _yaml(GITLAB_CI)["motor"]["rules"]
    patrones = [p for regla in reglas for p in regla.get("changes", [])]
    # Act / Assert
    for ruta in RUTAS_QUE_ROMPEN_EL_ARRANQUE[:-1]:
        assert _cubre(patrones, ruta), ruta


def test_el_detector_de_rutas_distingue_lo_que_cubre():
    # Arrange / Act / Assert
    assert _cubre(["motor/**"], "motor/uv.lock") and _cubre(["motor/**/*"], "motor/src/a/b.py")
    assert not _cubre(["motor/src/**"], "motor/uv.lock") and not _cubre(["motor/*"], "motor/src/a.py")
    assert not _cubre(["apps/**"], "motor/uv.lock")


# --- Cada debilitamiento se detecta --------------------------------------------------------------


def _en_el_paso(flujo: dict, viejo: str, nuevo: str) -> None:
    paso = next(
        p for p in flujo["jobs"]["motor-imagen"]["steps"] if "sb_asistente.view.api" in p.get("run", "")
    )
    assert viejo in paso["run"], viejo  # la mutación debe aplicar a algo real
    paso["run"] = paso["run"].replace(viejo, nuevo)


def _sin_el_paso(flujo: dict) -> None:
    pasos = flujo["jobs"]["motor-imagen"]["steps"]
    pasos[:] = [p for p in pasos if "sb_asistente.view.api" not in p.get("run", "")]


def _con_el_paso_despues_de_trivy(flujo: dict) -> None:
    pasos = flujo["jobs"]["motor-imagen"]["steps"]
    paso = next(p for p in pasos if "sb_asistente.view.api" in p.get("run", ""))
    pasos.remove(paso)
    pasos.append(paso)


def _con_continue_on_error(flujo: dict) -> None:
    next(p for p in flujo["jobs"]["motor-imagen"]["steps"] if "sb_asistente.view.api" in p.get("run", ""))[
        "continue-on-error"
    ] = True


def _con_condicion(flujo: dict) -> None:
    next(p for p in flujo["jobs"]["motor-imagen"]["steps"] if "sb_asistente.view.api" in p.get("run", ""))[
        "if"
    ] = "github.event_name == 'schedule'"


def _con_env_en_el_paso(flujo: dict) -> None:
    next(p for p in flujo["jobs"]["motor-imagen"]["steps"] if "sb_asistente.view.api" in p.get("run", ""))[
        "env"
    ] = {"ANTHROPIC_API_KEY": "x"}


MUTACIONES_DE_GITHUB = {
    "sin el paso": _sin_el_paso,
    "con la red": lambda f: _en_el_paso(f, "--network none", "--network host"),
    "sin --network none": lambda f: _en_el_paso(f, "--network none ", ""),
    "con --env-file": lambda f: _en_el_paso(f, "--network none", "--network none --env-file motor/.env"),
    "con -e": lambda f: _en_el_paso(f, "--network none", "--network none -e LLM_API_KEY=x"),
    "con un volumen": lambda f: _en_el_paso(f, "--network none", "--network none -v /:/host"),
    "con el python del sistema": lambda f: _en_el_paso(f, "/app/.venv/bin/python", "/usr/local/bin/python"),
    "con python a secas": lambda f: _en_el_paso(f, "/app/.venv/bin/python", "python3"),
    "otra imagen": lambda f: _en_el_paso(f, "motor-imagen:ci", "python:3.13-slim"),
    "importa otra cosa": lambda f: _en_el_paso(f, "import sb_asistente.view.api", "import sb_asistente"),
    "sin comprobar orjson": lambda f: _en_el_paso(
        f, "assert importlib.util.find_spec('orjson') is None, 'orjson esta instalado en la imagen'; ", ""
    ),
    "orjson sin assert": lambda f: _en_el_paso(
        f,
        "assert importlib.util.find_spec('orjson') is None, 'orjson esta instalado en la imagen'",
        "importlib.util.find_spec('orjson') is None",
    ),
    "con || true": lambda f: _en_el_paso(f, "print('API importada')\"", "print('API importada')\" || true"),
    "después de Trivy": _con_el_paso_despues_de_trivy,
    "con continue-on-error": _con_continue_on_error,
    "con condición": _con_condicion,
    "con env": _con_env_en_el_paso,
}


@pytest.mark.parametrize("nombre", sorted(MUTACIONES_DE_GITHUB))
def test_detecta_un_paso_de_github_debilitado(nombre):
    # Arrange
    flujo = copy.deepcopy(_yaml(MOTOR_IMAGEN))
    MUTACIONES_DE_GITHUB[nombre](flujo)
    # Act / Assert
    assert _problemas_de_github(flujo), nombre


def _en_gitlab(ci: dict, viejo: str, nuevo: str) -> None:
    script = [str(x) for x in ci[".imagen"]["script"]]
    assert any(viejo in x for x in script), viejo  # la mutación debe aplicar a algo real
    ci[".imagen"]["script"] = [x.replace(viejo, nuevo) for x in script]


def _gitlab_sin_el_paso(ci: dict) -> None:
    ci[".imagen"]["script"] = [x for x in ci[".imagen"]["script"] if "sb_asistente.view.api" not in str(x)]


def _gitlab_despues_de_publicar(ci: dict) -> None:
    script = ci[".imagen"]["script"]
    paso = next(x for x in script if "sb_asistente.view.api" in str(x))
    script.remove(paso)
    script.append(paso)


MUTACIONES_DE_GITLAB = {
    "sin el paso": _gitlab_sin_el_paso,
    "con la red": lambda c: _en_gitlab(c, "--network none", "--network host"),
    "sin --network none": lambda c: _en_gitlab(c, "--network none ", ""),
    "con -e": lambda c: _en_gitlab(
        c, "--network none", '--network none -e CI_REGISTRY_PASSWORD="$CI_REGISTRY_PASSWORD"'
    ),
    "con un volumen": lambda c: _en_gitlab(c, "--network none", "--network none -v /:/host"),
    "con el python del sistema": lambda c: _en_gitlab(c, "/app/.venv/bin/python", "/usr/local/bin/python"),
    "otra imagen": lambda c: _en_gitlab(c, '"$IMAGEN:$CI_COMMIT_SHORT_SHA" -c', "python:3.13-slim -c"),
    "importa otra cosa": lambda c: _en_gitlab(c, "import sb_asistente.view.api", "import sb_asistente"),
    "sin comprobar orjson": lambda c: _en_gitlab(
        c, "assert importlib.util.find_spec('orjson') is None, 'orjson esta instalado en la imagen'; ", ""
    ),
    "para todas las imágenes": lambda c: _en_gitlab(
        c, 'case "$IMAGEN_NOMBRE" in motor)', 'case "$IMAGEN_NOMBRE" in *)'
    ),
    "después de publicar": _gitlab_despues_de_publicar,
}


@pytest.mark.parametrize("nombre", sorted(MUTACIONES_DE_GITLAB))
def test_detecta_un_paso_de_gitlab_debilitado(nombre):
    # Arrange
    ci = copy.deepcopy(_yaml(GITLAB_CI))
    MUTACIONES_DE_GITLAB[nombre](ci)
    # Act / Assert
    assert _problemas_de_gitlab(ci), nombre
