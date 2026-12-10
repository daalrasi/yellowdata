"""Control de ERR-006 (L-006): dependencias de respaldo sin uso y patrones peligrosos no vuelven al motor."""

import re
import tomllib
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
PROHIBIDOS = (
    "chromadb",
    "langchain-chroma",
    "langchain-voyageai",
    "voyageai",
)  # «langchain.chroma» y «langchain_chroma» se normalizan a esta
PATRONES_PELIGROSOS = (r"trust_remote_code\s*=\s*True", r"chromadb\.HttpClient")
CARPETAS_CODIGO = ("src", "scripts")


def _normalizar(nombre: str) -> str:
    """Nombre canónico PEP 503: mayúsculas, guiones, guiones bajos y puntos se igualan."""
    return re.sub(r"[-_.]+", "-", nombre).lower()


_PROHIBIDOS = {_normalizar(n) for n in PROHIBIDOS}


def _nombre_del_requisito(requisito: str) -> str:
    return _normalizar(re.split(r"[\s<>=!~;\[(@]", requisito.strip(), maxsplit=1)[0])


def _requisitos(pyproject: dict) -> list[str]:
    """Todo lo que ``pyproject.toml`` puede traer: dependencias, extras, grupos y tool.uv."""
    proyecto = pyproject.get("project", {})
    uv = pyproject.get("tool", {}).get("uv", {})
    grupos = [
        proyecto.get("dependencies", []),
        *proyecto.get("optional-dependencies", {}).values(),
        *pyproject.get("dependency-groups", {}).values(),
        uv.get("dev-dependencies", []),
        uv.get("override-dependencies", []),
        uv.get("constraint-dependencies", []),
    ]
    return [r for grupo in grupos for r in grupo if isinstance(r, str)]


def _paquetes_prohibidos(pyproject: str, lock: str) -> list[str]:
    """Paquetes prohibidos declarados en ``pyproject.toml`` o resueltos en ``uv.lock``."""
    encontrados = [
        f"pyproject.toml: {_nombre_del_requisito(r)}"
        for r in _requisitos(tomllib.loads(pyproject))
        if _nombre_del_requisito(r) in _PROHIBIDOS
    ]
    resueltos = {_normalizar(p["name"]) for p in tomllib.loads(lock).get("package", [])}
    return encontrados + [f"uv.lock: {n}" for n in sorted(_PROHIBIDOS & resueltos)]


def test_chromadb_no_esta_en_pyproject_ni_en_el_lock():
    hallazgos = _paquetes_prohibidos(
        (RAIZ / "pyproject.toml").read_text(encoding="utf-8"),
        (RAIZ / "uv.lock").read_text(encoding="utf-8"),
    )
    assert hallazgos == [], (
        f"ERR-006: dependencia sin parche o sin uso real: {hallazgos}. Chroma y Voyage se quitaron "
        "a propósito (producción usa BM25); solo vuelven si una spec posterior lo justifica "
        "y actualiza este control."
    )


def test_el_control_detecta_chromadb_sembrado():
    pyproject = '[project]\nname = "x"\ndependencies = ["fastapi>=0.1", "chromadb>=1.5"]\n'
    lock = '[[package]]\nname = "langchain-chroma"\nversion = "1.0"\n'
    assert _paquetes_prohibidos(pyproject, lock) == ["pyproject.toml: chromadb", "uv.lock: langchain-chroma"]


def test_el_control_normaliza_mayusculas_guiones_bajos_y_puntos():
    pyproject = (
        '[project]\nname = "x"\ndependencies = ["ChromaDB==1.5", "langchain_chroma>=1", "langchain.chroma"]\n'
    )
    lock = '[[package]]\nname = "ChromaDB"\nversion = "1.5.9"\n'
    assert _paquetes_prohibidos(pyproject, lock) == [
        "pyproject.toml: chromadb",
        "pyproject.toml: langchain-chroma",
        "pyproject.toml: langchain-chroma",
        "uv.lock: chromadb",
    ]


def test_el_control_detecta_voyage_en_un_extra_y_en_el_lock():
    pyproject = (
        '[project]\nname = "x"\ndependencies = []\n'
        '[project.optional-dependencies]\nvoyage = ["langchain-voyageai>=0.3"]\n'
    )
    lock = '[[package]]\nname = "voyageai"\nversion = "0.3"\n'
    assert _paquetes_prohibidos(pyproject, lock) == [
        "pyproject.toml: langchain-voyageai",
        "uv.lock: voyageai",
    ]


def test_el_control_revisa_extras_grupos_y_tool_uv():
    for seccion in (
        '[project.optional-dependencies]\nextra = ["chromadb"]\n',
        '[dependency-groups]\ndev = ["chromadb"]\n',
        '[tool.uv]\ndev-dependencies = ["chromadb"]\n',
        '[tool.uv]\noverride-dependencies = ["chromadb>=1"]\n',
        '[tool.uv]\nconstraint-dependencies = ["chromadb<2"]\n',
    ):
        pyproject = '[project]\nname = "x"\ndependencies = []\n' + seccion
        assert _paquetes_prohibidos(pyproject, "") == ["pyproject.toml: chromadb"], seccion


def test_codigo_no_usa_patrones_peligrosos_de_chroma():
    hallazgos = [
        f"{ruta.relative_to(RAIZ)}: {patron}"
        for carpeta in CARPETAS_CODIGO
        for ruta in (RAIZ / carpeta).rglob("*.py")
        for patron in PATRONES_PELIGROSOS
        if re.search(patron, ruta.read_text(encoding="utf-8"))
    ]
    assert hallazgos == []
