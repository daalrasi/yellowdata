"""ERR-010 (AC1, AC2): con orjson afectado las trazas quedan apagadas y la memoria solo guarda texto."""

import ast
import logging
import os
import subprocess
import sys
from pathlib import Path

import pytest
from langgraph.store.memory import InMemoryStore
from langsmith import utils as ls_utils

from sb_asistente import proteccion_orjson as prot
from sb_asistente.model import panel
from sb_asistente.model.memoria import PerfilStore

USUARIO = "usuario-ana-01"
TODAS = prot.VARIABLES_TRAZAS


@pytest.fixture
def entorno(monkeypatch):
    """Las cuatro variables en un estado conocido (se restauran solas) y la caché de langsmith limpia."""
    for variable in TODAS:
        monkeypatch.delenv(variable, raising=False)
    ls_utils.get_env_var.cache_clear()
    yield monkeypatch
    ls_utils.get_env_var.cache_clear()


def _con_version(monkeypatch, version):
    monkeypatch.setattr(prot, "_version_orjson", lambda: version)


@pytest.mark.parametrize("version", ["3.11.5", "3.13.0", "3.13.0rc1", "3.9", "2.0.0", None, "", "raro", 7])
def test_versiones_afectadas_o_ilegibles_se_tratan_como_afectadas(entorno, version):
    # Arrange
    _con_version(entorno, version)
    # Act / Assert
    assert prot.orjson_afectado() is True


@pytest.mark.parametrize("version", ["3.13.1", "3.14.0", "3.14", "4.0.0", "10.0.0"])
def test_versiones_corregidas_no_se_tratan_como_afectadas(entorno, version):
    # Arrange
    _con_version(entorno, version)
    # Act / Assert
    assert prot.orjson_afectado() is False


def test_ac1_con_orjson_afectado_las_trazas_quedan_apagadas_segun_langsmith(entorno, caplog):
    # Arrange: el entorno las pide y langsmith ya leyó (y guardó en caché) que están activas
    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "true")
    assert ls_utils.tracing_is_enabled() is True
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        apagadas = prot.apagar_trazas_si_orjson_afectado()
    # Assert: lo dice la propia función de langsmith, no solo la variable
    assert apagadas is True
    assert ls_utils.tracing_is_enabled() is False
    assert "ERR-010" in caplog.text and "3.13.0" in caplog.text


# Las cuatro variables con las que langsmith y langchain-core activan el tracing, escritas a mano
# (no desde la constante del módulo, para que una variable olvidada allí no pase desapercibida).
VARIABLES_LITERALES = (
    "LANGSMITH_TRACING_V2",
    "LANGCHAIN_TRACING_V2",
    "LANGSMITH_TRACING",
    "LANGCHAIN_TRACING",
)


def test_la_constante_cubre_las_cuatro_variables_literales():
    # Assert
    assert set(prot.VARIABLES_TRAZAS) == set(VARIABLES_LITERALES)
    assert len(prot.VARIABLES_TRAZAS) == 4


@pytest.mark.parametrize("variable", VARIABLES_LITERALES)
def test_cada_variable_que_activa_el_tracing_queda_apagada(entorno, variable):
    # Arrange
    _con_version(entorno, "3.13.0")
    entorno.setenv(variable, "true")
    ls_utils.get_env_var.cache_clear()
    # Act
    apagadas = prot.apagar_trazas_si_orjson_afectado()
    # Assert
    assert apagadas is True
    assert ls_utils.tracing_is_enabled() is False
    assert not prot.trazas_pedidas()


def test_la_variable_que_gana_en_langsmith_no_deja_activo_el_tracing(entorno):
    # Arrange: LANGSMITH_TRACING dice false pero LANGCHAIN_TRACING_V2 (de mayor precedencia) dice true
    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "false")
    entorno.setenv("LANGCHAIN_TRACING_V2", "true")
    ls_utils.get_env_var.cache_clear()
    assert ls_utils.tracing_is_enabled() is True
    # Act
    prot.apagar_trazas_si_orjson_afectado()
    # Assert
    assert ls_utils.tracing_is_enabled() is False


def test_el_log_no_lleva_valores_del_entorno(entorno, caplog):
    # Arrange
    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "true")
    entorno.setenv("LANGSMITH_API_KEY", "clave-sintetica-no-real")
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        prot.apagar_trazas_si_orjson_afectado()
    # Assert
    assert "clave-sintetica-no-real" not in caplog.text


def test_version_ilegible_apaga_las_trazas(entorno):
    # Arrange
    _con_version(entorno, None)
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    apagadas = prot.apagar_trazas_si_orjson_afectado()
    # Assert
    assert apagadas is True and ls_utils.tracing_is_enabled() is False


def test_sin_trazas_pedidas_no_hay_aviso_ni_cambio(entorno, caplog):
    # Arrange
    _con_version(entorno, "3.13.0")
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        apagadas = prot.apagar_trazas_si_orjson_afectado()
    # Assert
    assert apagadas is False and caplog.text == ""


def test_con_orjson_corregido_no_toca_el_entorno(entorno):
    # Arrange: la protección se levanta sola
    _con_version(entorno, "3.13.1")
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    apagadas = prot.apagar_trazas_si_orjson_afectado()
    # Assert
    assert apagadas is False
    assert prot.trazas_activas() is True


def test_el_panel_no_anuncia_trazas_con_orjson_afectado(entorno):
    # Arrange
    avisos: list = []
    entorno.setattr(panel, "publicar", lambda *a, **k: avisos.append(a) or True)
    entorno.setenv("LANGSMITH_TRACING", "true")
    _con_version(entorno, "3.13.0")
    # Act / Assert
    assert panel.turno_trazado(100.0) is False and avisos == []


def test_construir_agente_apaga_las_trazas_aunque_el_entorno_cambie_despues(entorno):
    # Arrange: el entorno vuelve a pedirlas después de importar config
    from sb_asistente.model import agente

    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGCHAIN_TRACING_V2", "true")
    llamadas: list = []
    entorno.setattr(agente, "create_agent", lambda *a, **k: llamadas.append(1) or object())
    entorno.setattr(agente, "middleware", lambda llm: [])
    # Act
    agente.construir_agente(object(), [])
    # Assert
    assert llamadas == [1] and ls_utils.tracing_is_enabled() is False


def test_ac2_el_perfil_rechaza_valores_que_no_son_texto_sin_escribir_nada():
    # Arrange: el segundo valor no es texto; el primero válido tampoco debe quedar escrito
    perfiles = PerfilStore(InMemoryStore())
    hechos = {"nombre": "Ana", "peligro": ["a", 1]}
    # Act
    with pytest.raises(TypeError) as error:
        perfiles.guardar(USUARIO, hechos)  # type: ignore[arg-type]
    # Assert
    assert perfiles.leer(USUARIO) == {}
    assert "Ana" not in str(error.value) and "list" in str(error.value)


@pytest.mark.parametrize("valor", [1, 2.5, None, True, b"x", {"a": 1}, ("a",), memoryview(b"x")])
def test_el_perfil_rechaza_cualquier_tipo_que_no_sea_str(valor):
    # Arrange
    perfiles = PerfilStore(InMemoryStore())
    # Act / Assert
    with pytest.raises(TypeError):
        perfiles.guardar(USUARIO, {"dato": valor})  # type: ignore[arg-type]
    assert perfiles.leer(USUARIO) == {}


def test_el_perfil_sigue_guardando_texto():
    # Arrange
    perfiles = PerfilStore(InMemoryStore())
    # Act
    perfiles.guardar(USUARIO, {"nombre": "Ana"})
    # Assert
    assert perfiles.leer(USUARIO) == {"nombre": "Ana"}


# --- Cada punto de entrada apaga las trazas por su cuenta (quitar una llamada rompe su prueba) ---------


@pytest.mark.skipif(not prot.orjson_afectado(), reason="orjson ya no está afectado: el bloqueo se levantó")
def test_importar_config_apaga_las_trazas_en_un_proceso_nuevo():
    # Arrange: un proceso limpio cuyo entorno pide trazas por las cuatro variables
    entorno = {**os.environ, **{variable: "true" for variable in VARIABLES_LITERALES}}
    codigo = "import sb_asistente.config\nfrom langsmith import utils\nprint(utils.tracing_is_enabled())\n"
    # Act
    resultado = subprocess.run(  # noqa: S603 - ejecuta el mismo intérprete con un código fijo
        [sys.executable, "-c", codigo], env=entorno, capture_output=True, text=True, timeout=120, check=False
    )
    # Assert
    assert resultado.returncode == 0, resultado.stderr
    assert resultado.stdout.strip() == "False"


def test_build_llm_apaga_las_trazas_aunque_el_entorno_cambie_despues_del_import(entorno):
    # Arrange
    from sb_asistente.model.llm import service

    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "true")
    assert ls_utils.tracing_is_enabled() is True
    # Act
    service.build_llm("ollama")
    # Assert
    assert ls_utils.tracing_is_enabled() is False


def test_build_agent_apaga_las_trazas_aunque_el_entorno_cambie_despues_del_import(entorno):
    # Arrange
    import deepagents

    from sb_asistente.model.llm import agent

    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGCHAIN_TRACING_V2", "true")
    entorno.setattr(deepagents, "create_deep_agent", lambda **kwargs: object())
    assert ls_utils.tracing_is_enabled() is True
    # Act
    agent.build_agent(object(), lambda consulta: [], "canales", backend=object())
    # Assert
    assert ls_utils.tracing_is_enabled() is False


# --- Ninguna API de langsmith que se salte el entorno ------------------------------------------------

APIS_PROHIBIDAS = {"tracing_context", "traceable", "LangChainTracer", "tracing_v2_enabled", "set_tracing"}


def _usos_prohibidos(ruta: Path) -> list[str]:
    arbol = ast.parse(ruta.read_text(encoding="utf-8"))
    encontrados: list[str] = []
    for nodo in ast.walk(arbol):
        if isinstance(nodo, ast.ImportFrom) and (nodo.module or "").split(".")[0] in {
            "langsmith",
            "langchain_core",
        }:
            encontrados += [a.name for a in nodo.names if a.name in APIS_PROHIBIDAS | {"configure"}]
        elif isinstance(nodo, ast.Attribute) and nodo.attr in APIS_PROHIBIDAS:
            encontrados.append(nodo.attr)
        elif isinstance(nodo, ast.Name) and nodo.id in APIS_PROHIBIDAS:
            encontrados.append(nodo.id)
        elif (
            isinstance(nodo, ast.Attribute)
            and nodo.attr == "configure"
            and isinstance(nodo.value, ast.Name)
            and nodo.value.id in {"langsmith", "ls"}
        ):
            encontrados.append("langsmith.configure")
    return encontrados


def test_el_codigo_del_motor_no_usa_apis_de_tracing_que_se_saltan_el_entorno():
    # Arrange: estas APIs activan trazas aunque proteccion_orjson las haya apagado en el entorno
    raiz = Path(__file__).resolve().parents[1]
    archivos = [*(raiz / "src").rglob("*.py"), *(raiz / "scripts").rglob("*.py")]
    # Act
    usos = {str(a.relative_to(raiz)): _usos_prohibidos(a) for a in archivos}
    # Assert
    assert {ruta: u for ruta, u in usos.items() if u} == {}


def test_el_detector_de_apis_de_tracing_reconoce_cada_una(tmp_path):
    # Arrange
    muestras = [
        "from langsmith import tracing_context",
        "from langsmith import traceable",
        "from langchain_core.tracers import LangChainTracer",
        "from langchain_core.tracers.context import tracing_v2_enabled",
        "import langsmith\nlangsmith.set_tracing(True)",
        "from langsmith import configure",
        "import langsmith as ls\nls.configure(enabled=True)",
    ]
    # Act / Assert
    for muestra in muestras:
        archivo = tmp_path / "muestra.py"
        archivo.write_text(muestra, encoding="utf-8")
        assert _usos_prohibidos(archivo), muestra
