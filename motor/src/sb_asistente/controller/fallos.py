"""Fallos hacia el cliente: mensaje fijo + id de correlación; el detalle va solo al log (ERR-007).

Regla (SEC-006 y SEC-007): al cliente nunca llega el texto de una excepción, porque puede traer
rutas del servidor, versiones o datos. El cliente recibe un mensaje constante en español y un id
corto y aleatorio; el servidor registra ese mismo id con el **tipo** de la excepción y un mensaje
sin rutas, para poder rastrear el error.
"""

import logging
import re
import uuid

from pydantic import ValidationError

MSG_DATOS_NO_LISTOS = "Datos no listos: ejecute make data"
MSG_BASE_NO_LISTA = "La base de conocimiento no está lista: ejecute make data"
MSG_BRONZE_VACIO = "No hay capturas en Bronze: ejecute make data"
MSG_SERVICIO_EXTERNO = "El servicio externo no respondió; intenta de nuevo"
MSG_SOLICITUD_INVALIDA = "Solicitud inválida: revisa los datos enviados"
MSG_NO_ENCONTRADO = "No se encontró lo solicitado"
MSG_RESPUESTA_FALLIDA = "No se pudo completar la respuesta; intenta de nuevo"

_SEG = r"[^\s/\\'\"<>(){}\[\],;:|]+"  # un tramo de ruta
_FIN = r"[^\s'\"<>()\[\]{},;|]+"  # último tramo (sin espacios)
_RUTA = re.compile(
    r"(?:file|sqlite\w*):/+\S*"  # file:///x, sqlite:////x
    r"|[A-Za-z]:[\\/]\S*"  # C:\x, C:/x
    # POSIX: /x, ~/x, ./x, ../x; los tramos intermedios pueden llevar espacios sueltos
    rf"|(?<![\w.:~/])(?:~|\.{{1,2}})?/(?:{_SEG}(?: {_SEG})*/)*{_FIN}"
)
_CONTROL = re.compile("[\x00-\x1f\x7f-\x9f\u2028\u2029]")
_MAX_LOG = 200
# Clases propias del motor: su texto es constante y ya se muestra al cliente, así que puede ir al log.
_PROPIAS = frozenset(
    {
        "AccesoDenegadoError",
        "DocumentoInvalidoError",
        "LectorNoDisponibleError",
        "ImagenInvalidaError",
        "VisionNoDisponibleError",
        "DatosError",
    }
)


def id_correlacion() -> str:
    """Id corto y aleatorio (sin datos del usuario ni de la excepción)."""
    return uuid.uuid4().hex[:8]


def sanear(texto: str) -> str:
    """Quita saltos y caracteres de control (inyección de líneas), las rutas y recorta para el log."""
    return _RUTA.sub("<ruta>", _CONTROL.sub(" ", texto))[:_MAX_LOG]


def _detalle(exc: BaseException) -> str:
    """Lo que se puede escribir en el log: el tipo y, solo donde es seguro, un texto saneado.

    Una excepción ajena puede traer teléfonos, ids de cliente, texto del usuario o pedazos de una
    llave, así que de ella solo se registra el tipo. De un ``ValidationError`` de pydantic, solo el
    campo y el tipo de cada error (nunca ``input``).
    """
    tipo = type(exc).__name__
    if isinstance(exc, ValidationError):
        campos = "; ".join(
            f"{'.'.join(map(str, e['loc']))}={e['type']}" for e in exc.errors(include_input=False)
        )
        return f"{tipo}: {sanear(campos)}"
    if any(c.__name__ in _PROPIAS for c in type(exc).__mro__):
        return f"{tipo}: {sanear(str(exc))}"
    return tipo


def registrar_fallo(log: logging.Logger, contexto: str, exc: BaseException) -> str:
    """Registra el detalle seguro (ver ``_detalle``); devuelve el id de correlación para el cliente."""
    cid = id_correlacion()
    log.warning("%s [%s]: %s", sanear(contexto), cid, _detalle(exc))
    return cid


def con_id(mensaje: str, cid: str) -> str:
    """Mensaje fijo + id de correlación (``ref``) para mostrar al cliente."""
    return f"{mensaje} (ref: {cid})"


def texto_publico(exc: BaseException) -> str:
    """Texto de una excepción **propia** del motor, escrita para el usuario (sin datos del sistema).

    Solo se usa con clases cuyo mensaje es constante; ver ``test_errores_sin_fuga.py``.
    """
    return str(exc.args[0]) if exc.args else type(exc).__name__


def mensaje_con_id(log: logging.Logger, contexto: str, exc: BaseException, mensaje: str) -> str:
    """Registra el fallo y devuelve el mensaje fijo con el id, listo para el cliente."""
    return con_id(mensaje, registrar_fallo(log, contexto, exc))
