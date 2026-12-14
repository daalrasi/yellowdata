"""Mientras ``orjson`` sea una versión con avisos sin corrección, el motor no activa las trazas (ERR-010).

Las trazas de LangSmith (``LANGSMITH_TRACING=true``) serializan con ``orjson.dumps`` listas que
llevan la conversación completa del usuario, y los avisos PYSEC-2026-4404 y PYSEC-2026-4406 de
``orjson`` (desbordamiento de memoria al serializar listas) no tienen versión corregida. Por eso,
si la versión instalada es 3.13.0 o menor, o no se puede leer, las trazas se apagan en el proceso
aunque el entorno las pida. Se levanta solo cuando ``orjson`` pase de 3.13.0.

Este módulo no importa nada de ``sb_asistente``: lo usa ``config.py`` justo después de cargar el
``.env`` y también quienes construyen el agente o el modelo, así que cubre la API, la CLI, el RPC y
los scripts. No registra valores del entorno ni datos de usuarios.
"""

import importlib.metadata
import logging
import os
import re
import sys
from typing import Final

LOGGER: Final = logging.getLogger("sb_asistente.trazas")

# Última versión con avisos sin corrección (PYSEC-2026-4403 a 4406, ERR-010).
ORJSON_ULTIMA_AFECTADA: Final[tuple[int, int, int]] = (3, 13, 0)

# Todas las variables con las que langsmith y langchain-core activan el tracing. langsmith lee, en
# este orden, LANGSMITH_TRACING_V2, LANGCHAIN_TRACING_V2, LANGSMITH_TRACING y LANGCHAIN_TRACING;
# langchain-core además falla si LANGCHAIN_TRACING está puesta y las demás no. Se apagan las cuatro.
VARIABLES_TRAZAS: Final[tuple[str, ...]] = (
    "LANGSMITH_TRACING_V2",
    "LANGCHAIN_TRACING_V2",
    "LANGSMITH_TRACING",
    "LANGCHAIN_TRACING",
)
_APAGADO: Final = {"", "0", "false", "no", "off"}
_VERSION: Final = re.compile(r"^\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?")


def _version_orjson() -> str | None:
    """Versión instalada de ``orjson`` o ``None`` si no se puede leer."""
    try:
        return importlib.metadata.version("orjson")
    except Exception:  # noqa: BLE001 - cualquier fallo se trata como versión desconocida
        return None


def orjson_afectado() -> bool:
    """``True`` si ``orjson`` es 3.13.0 o menor, o si su versión no se puede leer ni interpretar."""
    version = _version_orjson()
    encontrada = _VERSION.match(version) if isinstance(version, str) else None
    if encontrada is None:
        return True
    partes = tuple(int(p or 0) for p in encontrada.groups())
    return partes <= ORJSON_ULTIMA_AFECTADA


def trazas_pedidas() -> bool:
    """``True`` si alguna variable del entorno pide trazas (cualquier valor que no sea apagado)."""
    return any(os.environ.get(v, "").strip().lower() not in _APAGADO for v in VARIABLES_TRAZAS)


def trazas_activas() -> bool:
    """Si las trazas saldrán de verdad: pedidas y con un ``orjson`` que no esté afectado."""
    return trazas_pedidas() and not orjson_afectado()


def _limpiar_cache_de_langsmith() -> None:
    """``langsmith`` guarda en caché la lectura del entorno; si ya se importó, se vacía."""
    utils = sys.modules.get("langsmith.utils")
    limpiar = getattr(getattr(utils, "get_env_var", None), "cache_clear", None)
    if callable(limpiar):
        limpiar()


def apagar_trazas_si_orjson_afectado() -> bool:
    """Apaga las trazas del proceso si se piden con un ``orjson`` afectado. Devuelve si las apagó."""
    if not orjson_afectado():
        return False
    pedidas = trazas_pedidas()
    for variable in VARIABLES_TRAZAS:
        if pedidas or variable in os.environ:
            os.environ[variable] = "false"
    _limpiar_cache_de_langsmith()
    if pedidas:
        LOGGER.warning(
            "Trazas de LangSmith apagadas: orjson %s tiene avisos sin versión corregida (ERR-010). "
            "Se activarán de nuevo cuando orjson sea mayor que 3.13.0.",
            _version_orjson() or "(versión no legible)",
        )
    return pedidas
