"""ERR-010 (AC6): `orjson` no vuelve al lock; lo reemplaza `meteorjson` (Trail of Bits)."""

import re
import tomllib
from pathlib import Path

import pytest

from test_dependencias import _nombre_del_requisito, _normalizar, _requisitos

RAIZ = Path(__file__).resolve().parents[1]
PYPROJECT_VACIO = '[project]\nname = "x"\ndependencies = []\n'


def _nombres_de(dependencias: list) -> list[str]:
    return [_normalizar(d["name"]) for d in dependencias if isinstance(d, dict) and "name" in d]


def _orjson_en(pyproject: str, lock: str) -> list[str]:
    """Dónde aparece ``orjson``: paquete, dependencia de otro (extras y grupos incluidos) o pyproject."""
    hallazgos = [
        f"pyproject.toml: {_nombre_del_requisito(r)}"
        for r in _requisitos(tomllib.loads(pyproject))
        if _nombre_del_requisito(r) == "orjson"
    ]
    for paquete in tomllib.loads(lock).get("package", []):
        if _normalizar(paquete["name"]) == "orjson":
            hallazgos.append("uv.lock: paquete orjson")
        listas = [
            paquete.get("dependencies", []),
            *paquete.get("optional-dependencies", {}).values(),
            *paquete.get("dev-dependencies", {}).values(),
        ]
        if any("orjson" in _nombres_de(lista) for lista in listas):
            hallazgos.append(f"uv.lock: {paquete['name']} depende de orjson")
    return hallazgos


def test_ac6_orjson_no_esta_en_el_lock_ni_en_pyproject_ni_en_ninguna_dependencia_incluido_dev():
    # Arrange / Act
    hallazgos = _orjson_en(
        (RAIZ / "pyproject.toml").read_text(encoding="utf-8"),
        (RAIZ / "uv.lock").read_text(encoding="utf-8"),
    )
    # Assert
    assert hallazgos == [], (
        f"ERR-010: orjson volvió ({hallazgos}). Tiene 4 avisos sin versión corregida; la familia "
        "LangChain usa meteorjson. Si Dependabot actualizó solo una parte, actualiza juntas "
        "langgraph-checkpoint-sqlite, langgraph-sdk y langsmith."
    )


def test_el_lock_trae_meteorjson_y_los_minimos_que_lo_exigen():
    # Arrange
    lock = tomllib.loads((RAIZ / "uv.lock").read_text(encoding="utf-8"))
    versiones = {
        p["name"]: tuple(int(re.match(r"\d+", n).group()) for n in p["version"].split(".")[:3])
        for p in lock["package"]
        if re.match(r"\d+(\.\d+){0,2}", p["version"])
    }
    dependen = {p["name"] for p in lock["package"] if "meteorjson" in _nombres_de(p.get("dependencies", []))}
    pyproject = tomllib.loads((RAIZ / "pyproject.toml").read_text(encoding="utf-8"))
    requisitos = pyproject["project"]["dependencies"]
    # Assert: el piso de langgraph-sdk va como restricción, porque no es dependencia directa del motor
    assert "meteorjson" in versiones
    assert {"langgraph-checkpoint-sqlite", "langgraph-sdk", "langsmith"} <= dependen
    assert versiones["langgraph-checkpoint-sqlite"] >= (3, 2, 0)
    assert versiones["langgraph-sdk"] >= (0, 4, 17)
    assert versiones["langsmith"] >= (0, 16, 12)
    assert "langgraph-sdk>=0.4.17" in pyproject["tool"]["uv"]["constraint-dependencies"]
    assert "langgraph-checkpoint-sqlite>=3.2.0" in requisitos and "langsmith>=0.16.12" in requisitos


@pytest.mark.parametrize(
    ("pyproject", "lock", "esperado"),
    [
        ('[project]\nname = "x"\ndependencies = ["orjson>=3.11"]\n', "", ["pyproject.toml: orjson"]),
        (PYPROJECT_VACIO, '[[package]]\nname = "orjson"\nversion = "3.13.0"\n', ["uv.lock: paquete orjson"]),
        (PYPROJECT_VACIO, '[[package]]\nname = "OrJSON"\nversion = "3.13.0"\n', ["uv.lock: paquete orjson"]),
        (
            PYPROJECT_VACIO,
            '[[package]]\nname = "langsmith"\nversion = "0.1"\n'
            'dependencies = [{ name = "orjson", marker = "x" }]\n',
            ["uv.lock: langsmith depende de orjson"],
        ),
        (
            PYPROJECT_VACIO,
            '[[package]]\nname = "qdrant-client"\nversion = "1"\n[package.optional-dependencies]\n'
            'fast = [{ name = "orjson" }]\n',
            ["uv.lock: qdrant-client depende de orjson"],
        ),
        (
            PYPROJECT_VACIO,
            '[[package]]\nname = "x"\nversion = "1"\n[package.dev-dependencies]\n'
            'dev = [{ name = "orjson" }]\n',
            ["uv.lock: x depende de orjson"],
        ),
        (PYPROJECT_VACIO + '[dependency-groups]\ndev = ["orjson"]\n', "", ["pyproject.toml: orjson"]),
    ],
)
def test_el_control_detecta_orjson_en_cada_lugar(pyproject, lock, esperado):
    # Arrange / Act / Assert
    assert _orjson_en(pyproject, lock) == esperado


def test_el_control_no_confunde_meteorjson_con_orjson():
    # Arrange
    pyproject = '[project]\nname = "x"\ndependencies = ["meteorjson>=3.13"]\n'
    lock = (
        '[[package]]\nname = "meteorjson"\nversion = "3.13.0"\n'
        '[[package]]\nname = "langsmith"\nversion = "1"\ndependencies = [{ name = "meteorjson" }]\n'
    )
    # Act / Assert
    assert _orjson_en(pyproject, lock) == []
