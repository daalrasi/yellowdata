"""ERR-010 (AC1, AC2, AC7): con el serializador afectado las trazas se apagan; la memoria, solo texto."""

import ast
import importlib.metadata
import logging
import os
import subprocess
import sys
from pathlib import Path

import pytest
from langgraph.store.memory import InMemoryStore
from langsmith import utils as ls_utils

from sb_asistente import proteccion_trazas as prot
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


def _con_version(monkeypatch, version, orjson=False, revisada=None):
    """Versión de ``meteorjson``, si ``orjson`` está instalado y la versión revisada (ninguna por defecto)."""
    monkeypatch.setattr(prot, "_version_meteorjson", lambda: version)
    monkeypatch.setattr(prot, "_orjson_instalado", lambda: orjson)
    monkeypatch.setattr(prot, "METEORJSON_PRIMERA_REVISADA", revisada)


def test_la_version_revisada_vale_none_en_el_repo():
    # Arrange / Act / Assert: nadie ha revisado GHSA-qqhf-38q8-r27p ni GHSA-qrww-563p-hxwh (ERR-010)
    assert prot.METEORJSON_PRIMERA_REVISADA is None


@pytest.mark.parametrize(
    "version", ["3.11.5", "3.13.0", "3.13.0rc1", "3.13.1", "3.14", "4.0.0", "10.0.0", None]
)
def test_ac7_sin_version_revisada_las_trazas_estan_siempre_bloqueadas(entorno, version):
    # Arrange: una versión más nueva que la 3.13.0 no desbloquea nada si nadie la revisó
    _con_version(entorno, version, revisada=None)
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    apagadas = prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert prot.serializador_afectado() is True and prot.trazas_activas() is False
    assert apagadas is True and ls_utils.tracing_is_enabled() is False


@pytest.mark.parametrize("version", ["3.14.0", "3.14.1", "3.15.0", "4.0.0", "10.0.0"])
def test_con_version_revisada_una_igual_o_posterior_final_desbloquea(entorno, version):
    # Arrange
    _con_version(entorno, version, revisada=(3, 14, 0))
    # Act / Assert
    assert prot.serializador_afectado() is False


@pytest.mark.parametrize("version", ["3.13.9", "3.13.0", "3.9.9", "2.99.99"])
def test_con_version_revisada_una_anterior_sigue_bloqueada(entorno, version):
    # Arrange
    _con_version(entorno, version, revisada=(3, 14, 0))
    # Act / Assert
    assert prot.serializador_afectado() is True


@pytest.mark.parametrize(
    "version",
    [
        "3.14.0rc1",
        "3.14.0.dev1",
        "3.14.0a1",
        "3.14.0b2",
        "3.14.0.post1",
        "3.14.0+local",
        "3.14.0+cpu",
        "3.14.0-1",
        "3.15.0rc1",
        "4.0.0.dev0",
        "3.14",
        "4",
        " 3.14.0",
        "3.14.0 ",
        "3.14.0.1",
        "3.14.x",
        "v3.14.0",
        "3.14.0\n",
        "",
        "raro",
        None,
        7,
    ],
)
def test_con_version_revisada_una_no_final_o_ilegible_sigue_bloqueada(entorno, version):
    # Arrange: solo vale X.Y.Z exacto; cualquier sufijo, prerelease o ilegible se bloquea
    _con_version(entorno, version, revisada=(3, 14, 0))
    # Act / Assert
    assert prot.serializador_afectado() is True


def test_con_version_revisada_y_orjson_instalado_sigue_bloqueada(entorno):
    # Arrange
    _con_version(entorno, "4.0.0", orjson=True, revisada=(3, 14, 0))
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act / Assert
    assert prot.serializador_afectado() is True
    assert prot.apagar_trazas_si_serializador_afectado() is True


@pytest.mark.parametrize("version", ["3.13.1", "4.0.0", "3.13.0", None])
def test_ac7_con_orjson_instalado_en_cualquier_version_las_trazas_siguen_apagadas(entorno, version):
    # Arrange: orjson vuelve a instalarse aunque meteorjson ya esté revisado
    _con_version(entorno, version, orjson=True, revisada=(3, 13, 0))
    entorno.setenv("LANGSMITH_TRACING", "true")
    assert prot.trazas_activas() is False
    # Act
    apagadas = prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert apagadas is True and ls_utils.tracing_is_enabled() is False


def test_ac7_con_meteorjson_sin_revisar_las_trazas_siguen_apagadas_y_el_log_lo_dice(entorno, caplog):
    # Arrange
    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        apagadas = prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert apagadas is True and ls_utils.tracing_is_enabled() is False
    assert "meteorjson 3.13.0" in caplog.text and "orjson está instalado" not in caplog.text


def test_el_log_con_orjson_instalado_nombra_a_orjson(entorno, caplog):
    # Arrange
    _con_version(entorno, "3.14.0", orjson=True)
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert "orjson está instalado" in caplog.text


def test_orjson_instalado_se_lee_del_entorno_y_un_fallo_se_trata_como_instalado(entorno):
    # Arrange
    def _no_instalado(nombre):
        raise importlib.metadata.PackageNotFoundError(nombre)

    def _roto(nombre):
        raise OSError("metadatos ilegibles")

    # Act / Assert
    entorno.setattr(importlib.metadata, "version", _no_instalado)
    assert prot._orjson_instalado() is False
    entorno.setattr(importlib.metadata, "version", _roto)
    assert prot._orjson_instalado() is True
    entorno.setattr(importlib.metadata, "version", lambda nombre: "3.13.1")
    assert prot._orjson_instalado() is True


def test_meteorjson_sin_instalar_se_trata_como_ilegible(entorno):
    # Arrange
    def _no_instalado(nombre):
        raise importlib.metadata.PackageNotFoundError(nombre)

    entorno.setattr(importlib.metadata, "version", _no_instalado)
    # Act / Assert
    assert prot._version_meteorjson() is None and prot.meteorjson_sin_revisar() is True


def test_el_entorno_real_no_trae_orjson_y_trae_meteorjson():
    # Arrange: lo que de verdad instala uv.lock (ERR-010)
    # Act / Assert
    with pytest.raises(importlib.metadata.PackageNotFoundError):
        importlib.metadata.version("orjson")
    assert importlib.metadata.version("meteorjson")


def test_ac1_con_el_serializador_afectado_las_trazas_quedan_apagadas_segun_langsmith(entorno, caplog):
    # Arrange: el entorno las pide y langsmith ya leyó (y guardó en caché) que están activas
    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "true")
    assert ls_utils.tracing_is_enabled() is True
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        apagadas = prot.apagar_trazas_si_serializador_afectado()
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
    apagadas = prot.apagar_trazas_si_serializador_afectado()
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
    prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert ls_utils.tracing_is_enabled() is False


def test_el_log_no_lleva_valores_del_entorno(entorno, caplog):
    # Arrange
    _con_version(entorno, "3.13.0")
    entorno.setenv("LANGSMITH_TRACING", "true")
    entorno.setenv("LANGSMITH_API_KEY", "clave-sintetica-no-real")
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert "clave-sintetica-no-real" not in caplog.text


def test_version_ilegible_apaga_las_trazas(entorno):
    # Arrange
    _con_version(entorno, None)
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    apagadas = prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert apagadas is True and ls_utils.tracing_is_enabled() is False


def test_sin_trazas_pedidas_no_hay_aviso_ni_cambio(entorno, caplog):
    # Arrange
    _con_version(entorno, "3.13.0")
    # Act
    with caplog.at_level(logging.WARNING, logger="sb_asistente.trazas"):
        apagadas = prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert apagadas is False and caplog.text == ""


def test_con_meteorjson_revisado_no_toca_el_entorno(entorno):
    # Arrange: la protección se levanta solo con una versión revisada por una persona
    _con_version(entorno, "3.13.1", revisada=(3, 13, 1))
    entorno.setenv("LANGSMITH_TRACING", "true")
    # Act
    apagadas = prot.apagar_trazas_si_serializador_afectado()
    # Assert
    assert apagadas is False
    assert prot.trazas_activas() is True


def test_el_panel_no_anuncia_trazas_con_el_serializador_afectado(entorno):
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


@pytest.mark.skipif(
    not prot.serializador_afectado(), reason="el serializador ya no está afectado: el bloqueo se levantó"
)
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

# Nombres que solo existen en langsmith o langchain-core para trazar: se detectan donde aparezcan.
APIS_UNICAS = {
    "tracing_context",
    "traceable",
    "LangChainTracer",
    "tracing_v2_enabled",
    "set_tracing",
    "RunTree",
}
# Nombres comunes (``trace``, ``evaluate``, ``wrap_*``...): solo cuentan si salen de langsmith, ya sea
# importados de él (de cualquier submódulo, con o sin alias) o llamados sobre un nombre que viene de él.
APIS_AMBIGUAS = {"trace", "configure", "evaluate", "aevaluate", "create_run", "update_run"}
# Métodos de ``langsmith.Client`` que crean o actualizan una traza: un cliente no se puede seguir con ``ast``,
# así que en un archivo que importa langsmith cualquier ``.create_run``/``.update_run`` se marca.
APIS_DE_CLIENTE = {"create_run", "update_run"}


def _ambigua(nombre: str) -> bool:
    return nombre in APIS_AMBIGUAS or nombre.startswith("wrap_")


def _raiz(nodo: ast.AST) -> str | None:
    while isinstance(nodo, ast.Attribute):
        nodo = nodo.value
    return nodo.id if isinstance(nodo, ast.Name) else None


def _usos_prohibidos(ruta: Path) -> list[str]:
    arbol = ast.parse(ruta.read_text(encoding="utf-8"))
    nodos = list(ast.walk(arbol))
    # Nombres que en este archivo representan a langsmith o a algo importado de él
    espacios: set[str] = set()
    for nodo in nodos:
        if isinstance(nodo, ast.Import):
            espacios |= {
                (a.asname or a.name.split(".")[0]) for a in nodo.names if a.name.split(".")[0] == "langsmith"
            }
        elif isinstance(nodo, ast.ImportFrom) and (nodo.module or "").split(".")[0] == "langsmith":
            espacios |= {a.asname or a.name for a in nodo.names}
    importa_langsmith = bool(espacios)
    encontrados: list[str] = []
    for nodo in nodos:
        if isinstance(nodo, ast.ImportFrom):
            raiz = (nodo.module or "").split(".")[0]
            if raiz == "langsmith":
                encontrados += [a.name for a in nodo.names if a.name in APIS_UNICAS or _ambigua(a.name)]
            elif raiz == "langchain_core":
                encontrados += [a.name for a in nodo.names if a.name in APIS_UNICAS | {"configure"}]
        elif isinstance(nodo, ast.Attribute):
            if nodo.attr in APIS_UNICAS:
                encontrados.append(nodo.attr)
            elif _ambigua(nodo.attr) and _raiz(nodo.value) in espacios:
                encontrados.append(f"langsmith.{nodo.attr}")
            elif nodo.attr in APIS_DE_CLIENTE and importa_langsmith:
                encontrados.append(f"cliente.{nodo.attr}")
        elif isinstance(nodo, ast.Name) and nodo.id in APIS_UNICAS:
            encontrados.append(nodo.id)
    return encontrados


def test_el_codigo_del_motor_no_usa_apis_de_tracing_que_se_saltan_el_entorno():
    # Arrange: estas APIs activan trazas aunque proteccion_trazas las haya apagado en el entorno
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
        # APIs nuevas
        "from langsmith import trace",
        "import langsmith\nwith langsmith.trace('x'):\n    pass",
        "import langsmith as ls\nwith ls.trace('x'):\n    pass",
        "from langsmith import RunTree",
        "from langsmith.run_trees import RunTree",
        "import langsmith.run_trees as rt\nrt.RunTree(name='x')",
        "from langsmith import Client\nClient().create_run(name='x')",
        "import langsmith\nlangsmith.Client().update_run('id')",
        "from langsmith.wrappers import wrap_openai",
        "from langsmith.wrappers import wrap_anthropic as envolver",
        "from langsmith import wrappers\nwrappers.wrap_openai(cliente)",
        "from langsmith.wrappers import wrap_gemini",
        "from langsmith import evaluate",
        "from langsmith import aevaluate",
        "from langsmith.evaluation import evaluate",
        "from langsmith.evaluation import aevaluate as evaluar_async",
        "import langsmith\nlangsmith.evaluate(f, data='x')",
        "from langsmith import evaluation\nevaluation.evaluate(f)",
        # configure desde cualquier submódulo o alias
        "from langsmith.run_helpers import configure",
        "from langsmith.run_helpers import configure as cfg",
        "from langsmith import run_helpers as rh\nrh.configure(enabled=True)",
        "import langsmith.run_helpers as rh\nrh.configure(enabled=True)",
        "import langsmith.run_helpers\nlangsmith.run_helpers.configure(enabled=True)",
        "from langsmith.run_helpers import traceable",
    ]
    # Act / Assert
    for muestra in muestras:
        archivo = tmp_path / "muestra.py"
        archivo.write_text(muestra, encoding="utf-8")
        assert _usos_prohibidos(archivo), muestra


def test_el_detector_de_apis_de_tracing_no_marca_metodos_homonimos_ajenos_a_langsmith(tmp_path):
    # Arrange: nombres como trace, evaluate o configure existen en muchas librerías
    muestras = [
        "import logging\nlogging.config.configure = None\nlogger = logging.getLogger()\nlogger.trace('x')",
        "import sys\nsys.settrace(None)\nsys.trace('x')",
        "import pytest\nmodelo.evaluate(datos)\nmodelo.aevaluate(datos)",
        "from sklearn.metrics import evaluate\nevaluate(a, b)",
        "import structlog\nstructlog.configure(processors=[])",
        "from structlog import configure\nconfigure()",
        "import matplotlib\nmatplotlib.configure()\nplt.trace(1)",
        "def trace(x):\n    return x\n\ntrace(1)",
        "obj.create_run()\nobj.update_run()",  # sin importar langsmith: no es de langsmith
        "from langchain_core.messages import AIMessage\nAIMessage.trace('x')\nllm.evaluate(1)",
        "from wrappers import wrap_openai\nwrap_openai(x)",
        "import wrap_utils\nwrap_utils.wrap_text('x')",
        "texto.wrap_lines(80)",
        # Importa langsmith, pero lo ajeno sigue siendo ajeno
        "from langsmith import Client\nclient = Client()\nclient.create_dataset('x')\notro.evaluate(1)",
        "from langsmith import Client\nclient = Client()\notro.trace(2)",
        "import langsmith\nlangsmith.utils.tracing_is_enabled()\notro.configure()\nlogger.trace('x')",
        "from langsmith import Client\nconfig.configure()\nmodelo.evaluate(x)",
    ]
    # Act / Assert
    for muestra in muestras:
        archivo = tmp_path / "muestra.py"
        archivo.write_text(muestra, encoding="utf-8")
        assert _usos_prohibidos(archivo) == [], muestra
