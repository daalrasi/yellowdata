"""Mientras el serializador JSON no esté revisado, el motor no activa las trazas (ERR-010).

Las trazas de LangSmith (``LANGSMITH_TRACING=true``) serializan con el serializador JSON nativo listas
que llevan la conversación completa del usuario. Ese serializador era ``orjson``, con cuatro avisos
sin versión corregida (PYSEC-2026-4403 a 4406), y hoy es ``meteorjson``, la copia con las correcciones
que mantiene Trail of Bits hasta el 2027-05-31. ``meteorjson`` 3.13.0 conserva dos avisos propios sin
corrección (GHSA-qqhf-38q8-r27p y GHSA-qrww-563p-hxwh) que las trazas podrían activar.

Subir de versión no basta para desbloquearlas: las trazas se apagan en el proceso, aunque el entorno las
pida, salvo que se cumpla todo esto:

- ``orjson`` no está instalado (en ninguna versión); y
- ``METEORJSON_PRIMERA_REVISADA`` tiene valor; y
- ``meteorjson`` instalado es una versión final exacta (``X.Y.Z``: nada de rc, dev, a, b, post, ``+local``
  ni sufijos) y es mayor o igual que esa versión.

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

# Primera versión de meteorjson que una PERSONA revisó y confirmó que corrige GHSA-qqhf-38q8-r27p y
# GHSA-qrww-563p-hxwh. ``None`` = nadie la ha revisado: las trazas están siempre bloqueadas.
# Cómo se revisa: leer el código o el changelog de esa versión de meteorjson (no el anuncio) y comprobar que
# ambos avisos tienen su corrección incluida; solo entonces se escribe aquí, por ejemplo (3, 14, 0), junto
# con la evidencia en openspec/errores/ERR-010-*/plan.md. Quién la sube: Daniel Silva (o quien él designe en
# la revisión de T12); ninguna automatización ni PR de dependencias debe cambiarla.
METEORJSON_PRIMERA_REVISADA: tuple[int, int, int] | None = None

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
_VERSION_FINAL: Final = re.compile(r"([0-9]+)\.([0-9]+)\.([0-9]+)")


def _orjson_instalado() -> bool:
    """``True`` si ``orjson`` está instalado o si no se puede saber (se asume instalado)."""
    try:
        importlib.metadata.version("orjson")
    except importlib.metadata.PackageNotFoundError:
        return False
    except Exception:  # noqa: BLE001 - cualquier otro fallo se trata como instalado
        return True
    return True


def _version_meteorjson() -> str | None:
    """Versión instalada de ``meteorjson`` o ``None`` si no se puede leer."""
    try:
        return importlib.metadata.version("meteorjson")
    except Exception:  # noqa: BLE001 - cualquier fallo se trata como versión desconocida
        return None


def meteorjson_sin_revisar() -> bool:
    """``True`` salvo que ``meteorjson`` sea una versión final igual o posterior a la revisada.

    Sin versión revisada, con una versión ilegible o con cualquier sufijo (rc, dev, post, ``+local``…)
    devuelve ``True``.
    """
    revisada = METEORJSON_PRIMERA_REVISADA
    version = _version_meteorjson()
    if revisada is None or not isinstance(version, str):
        return True
    final = _VERSION_FINAL.fullmatch(version)
    if final is None:
        return True
    return tuple(int(p) for p in final.groups()) < revisada


def serializador_afectado() -> bool:
    """``True`` si ``orjson`` está instalado o si ``meteorjson`` no está revisado (ver arriba)."""
    return _orjson_instalado() or meteorjson_sin_revisar()


def _motivo() -> str:
    """Por qué las trazas están bloqueadas, para el log (solo nombres y versiones de paquetes)."""
    if _orjson_instalado():
        return "orjson está instalado y tiene avisos sin versión corregida"
    return (
        f"meteorjson {_version_meteorjson() or '(versión no legible)'} no está revisado: "
        "tiene avisos sin versión corregida o nadie confirmó que esta versión los corrige"
    )


def trazas_pedidas() -> bool:
    """``True`` si alguna variable del entorno pide trazas (cualquier valor que no sea apagado)."""
    return any(os.environ.get(v, "").strip().lower() not in _APAGADO for v in VARIABLES_TRAZAS)


def trazas_activas() -> bool:
    """Si las trazas saldrán de verdad: pedidas y con un serializador que no esté afectado."""
    return trazas_pedidas() and not serializador_afectado()


def _limpiar_cache_de_langsmith() -> None:
    """``langsmith`` guarda en caché la lectura del entorno; si ya se importó, se vacía."""
    utils = sys.modules.get("langsmith.utils")
    limpiar = getattr(getattr(utils, "get_env_var", None), "cache_clear", None)
    if callable(limpiar):
        limpiar()


def apagar_trazas_si_serializador_afectado() -> bool:
    """Apaga las trazas del proceso si se piden con un serializador afectado. Devuelve si las apagó."""
    if not serializador_afectado():
        return False
    pedidas = trazas_pedidas()
    for variable in VARIABLES_TRAZAS:
        if pedidas or variable in os.environ:
            os.environ[variable] = "false"
    _limpiar_cache_de_langsmith()
    if pedidas:
        LOGGER.warning(
            "Trazas de LangSmith apagadas: %s (ERR-010). Se activarán de nuevo cuando orjson no esté "
            "instalado y una persona registre en METEORJSON_PRIMERA_REVISADA la versión de meteorjson "
            "que corrige GHSA-qqhf-38q8-r27p y GHSA-qrww-563p-hxwh.",
            _motivo(),
        )
    return pedidas
