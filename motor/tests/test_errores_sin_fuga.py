"""Control de ERR-007: el cliente nunca recibe el texto de una excepción (SEC-006, SEC-007).

Dos controles:

1. **Ejecución:** cada ubicación del inventario (HTTP, JSON-RPC, streaming, herramienta) lanza una
   excepción con una ruta absoluta y un texto secreto en el mensaje; la respuesta debe traer el
   mensaje fijo y ninguno de los dos, y el log debe traer el tipo y el id de correlación.
2. **Estático (``ast``):** en ``view/**`` y ``controller/agente.py`` ningún ``except ... as exc``
   puede usar ``exc`` fuera de los usos permitidos (log, ``type(exc)``, ``raise ... from exc`` y los
   ayudantes de ``controller/fallos.py``). Así ``f"...{exc}"``, ``str(exc)`` o ``exc.args`` no llegan
   a un ``HTTPException``, ``JSONResponse`` ni a un evento de error.
"""

import ast
import json
import logging
import sys
import types
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from sb_asistente.controller import chat, fallos, pipeline, recomendador
from sb_asistente.controller import vision as vision_ctrl
from sb_asistente.controller.agente import AgenteAsistente, abrir_memoria
from sb_asistente.model import datos
from sb_asistente.model.llm.service import Answer
from sb_asistente.model.rag.hibrido import RecuperadorHibrido
from sb_asistente.model.vision import deteccion
from sb_asistente.view import api, dependencias, rpc
from test_agente import CHUNKS, ModeloGuionado

RUTA = "/srv/yellowdata/privado/datos_privados.parquet"
SECRETO = "TOKEN-SECRETO-9f3a"
PROHIBIDOS = (RUTA, SECRETO, "datos_privados", "/srv", "privado")

cliente = TestClient(api.app, raise_server_exceptions=False)


def _con_fuga(tipo: type[Exception]) -> Exception:
    return tipo(f"{RUTA}: {SECRETO}")


def _sin_fuga(texto: str) -> None:
    for prohibido in PROHIBIDOS:
        assert prohibido not in texto, f"fuga: {prohibido!r} en {texto!r}"


def _lanzar(tipo: type[Exception]):
    def _(*_a, **_k):
        raise _con_fuga(tipo)

    return _


@pytest.fixture(autouse=True)
def _limpiar_overrides():
    yield
    api.app.dependency_overrides.clear()


def _agente_roto(tmp_path, monkeypatch, tipo: type[Exception]) -> AgenteAsistente:
    modelo = ModeloGuionado(messages=iter(()), disable_streaming=True)
    modelo.vistos = []
    agente = AgenteAsistente(
        modelo, RecuperadorHibrido(CHUNKS), abrir_memoria(tmp_path / "m.sqlite"), lambda p, k: []
    )
    monkeypatch.setattr(AgenteAsistente, "_preparar", _lanzar(tipo))
    return agente


def _verifica_log(caplog, tipo: type[Exception], cid: str) -> None:
    """El log lleva el id y el tipo de la excepción, y ninguna ruta absoluta."""
    registros = [r.getMessage() for r in caplog.records if cid in r.getMessage()]
    assert registros, f"el id {cid} no está en el log"
    assert any(tipo.__name__ in r for r in registros)
    for r in registros:
        assert "/srv" not in r and "datos_privados" not in r


def _id_de(texto: str) -> str:
    assert "(ref: " in texto
    return texto.split("(ref: ")[1].split(")")[0]


# --- HTTP -------------------------------------------------------------------------------------


def _post_procesar(monkeypatch):
    monkeypatch.setattr(pipeline, "process", _lanzar(FileNotFoundError))
    return cliente.post("/pipeline/procesar")


def _post_descubrir(monkeypatch):
    monkeypatch.setattr(pipeline, "discover", _lanzar(ConnectionError))
    return cliente.post("/pipeline/descubrir")


def _post_preguntas(monkeypatch):
    api.app.dependency_overrides[dependencias.get_responder] = lambda: _lanzar(FileNotFoundError)
    return cliente.post("/preguntas", json={"pregunta": "¿Qué cubre el SOAT?"})


def _post_chat_datos(monkeypatch):
    api.app.dependency_overrides[dependencias.get_chat_qa] = lambda: lambda proveedor: None
    monkeypatch.setattr(chat, "responder", _lanzar(FileNotFoundError))
    return cliente.post("/chat", json={"mensaje": "hola"})


def _post_chat_clave(monkeypatch):
    api.app.dependency_overrides[dependencias.get_chat_qa] = lambda: lambda proveedor: None
    monkeypatch.setattr(chat, "responder", _lanzar(KeyError))
    return cliente.post("/chat", json={"mensaje": "hola"})


def _agente_falso(tipo: type[Exception]):
    class Falso:
        def responder(self, *_a, **_k):
            raise _con_fuga(tipo)

    return lambda: lambda proveedor: Falso()


def _post_agente_valor(monkeypatch):
    api.app.dependency_overrides[dependencias.get_agente] = _agente_falso(ValueError)
    return cliente.post("/agente/mensajes", json={"mensaje": "hola", "conversacion_id": "hilo-0001"})


def _post_agente_datos(monkeypatch):
    api.app.dependency_overrides[dependencias.get_agente] = _agente_falso(FileNotFoundError)
    return cliente.post("/agente/mensajes", json={"mensaje": "hola", "conversacion_id": "hilo-0001"})


def _post_foto(monkeypatch):
    for dep in ("get_detector", "get_foto_qa", "get_interprete", "get_recomendar"):
        api.app.dependency_overrides[getattr(dependencias, dep)] = lambda: lambda *a, **k: None
    monkeypatch.setattr(api.vision, "analizar_foto", _lanzar(FileNotFoundError))
    return cliente.post("/fotos", files={"archivo": ("f.png", b"\x89PNG\r\n", "image/png")})


def _get_recomendaciones(monkeypatch):
    monkeypatch.setattr(recomendador, "recomendar", _lanzar(FileNotFoundError))
    return cliente.get("/recomendaciones/cliente-1")


HTTP = [
    (_post_procesar, 503, "No hay capturas en Bronze: ejecute make data", FileNotFoundError),
    (_post_descubrir, 503, "El servicio externo no respondió; intenta de nuevo", ConnectionError),
    (_post_preguntas, 503, "La base de conocimiento no está lista: ejecute make data", FileNotFoundError),
    (_post_chat_datos, 503, "Datos no listos: ejecute make data", FileNotFoundError),
    (_post_chat_clave, 404, "No se encontró lo solicitado", KeyError),
    (_post_agente_valor, 422, "Solicitud inválida: revisa los datos enviados", ValueError),
    (_post_agente_datos, 503, "Datos no listos: ejecute make data", FileNotFoundError),
    (_post_foto, 503, "La base de conocimiento no está lista: ejecute make data", FileNotFoundError),
]


@pytest.mark.parametrize(
    ("llamar", "status", "mensaje", "tipo"), HTTP, ids=lambda v: getattr(v, "__name__", v)
)
def test_http_devuelve_mensaje_fijo_y_registra_el_detalle(monkeypatch, caplog, llamar, status, mensaje, tipo):
    # Arrange
    caplog.set_level(logging.WARNING)
    # Act
    r = llamar(monkeypatch)
    # Assert
    assert r.status_code == status
    _sin_fuga(r.text)
    assert r.json()["detalle"].startswith(mensaje)
    if status != 404:  # el 404 no lleva id: el cliente ya sabe qué pidió
        _verifica_log(caplog, tipo, _id_de(r.json()["detalle"]))


def test_recomendaciones_ya_devuelve_mensaje_fijo(monkeypatch):
    # Arrange / Act
    r = _get_recomendaciones(monkeypatch)
    # Assert
    _sin_fuga(r.text)
    assert r.status_code == 503


def test_error_inesperado_sigue_siendo_500_sin_detalle(monkeypatch):
    # Arrange
    monkeypatch.setattr(pipeline, "process", _lanzar(RuntimeError))
    # Act
    r = cliente.post("/pipeline/procesar")
    # Assert
    assert r.status_code == 500
    _sin_fuga(r.text)


# --- JSON-RPC ---------------------------------------------------------------------------------


@pytest.fixture
def ctx() -> rpc.Contexto:
    return rpc.Contexto(
        responder=lambda p, v, m, prov: Answer("x", "qa", v, 0.1, 1),
        chat_qa=lambda prov: None,
        agente=lambda prov: None,
        recuperador=lambda: (RecuperadorHibrido(CHUNKS), "solo BM25"),
    )


RPC = [
    (FileNotFoundError, rpc.NOT_READY, "Datos no listos: ejecute make data"),
    (KeyError, rpc.NOT_FOUND, "No se encontró lo solicitado"),
    (ValueError, rpc.INVALID_PARAMS, "Solicitud inválida: revisa los datos enviados"),
    (RuntimeError, rpc.INTERNAL_ERROR, "Error interno del servidor."),
]


@pytest.mark.parametrize(("tipo", "codigo", "mensaje"), RPC)
def test_rpc_devuelve_mensaje_fijo_y_registra_el_detalle(monkeypatch, caplog, ctx, tipo, codigo, mensaje):
    # Arrange
    caplog.set_level(logging.WARNING)
    metodo = replace(rpc.METODOS["sistema.salud"], funcion=_lanzar(tipo))
    monkeypatch.setitem(rpc.METODOS, "sistema.salud", metodo)
    # Act
    respuesta = rpc.ejecutar({"jsonrpc": "2.0", "method": "sistema.salud", "id": 1}, ctx)
    # Assert
    _sin_fuga(json.dumps(respuesta, ensure_ascii=False))
    assert respuesta["error"]["code"] == codigo
    assert respuesta["error"]["message"].startswith(mensaje)
    if tipo is RuntimeError:
        assert any(r.exc_info for r in caplog.records)  # la traza queda solo en el log
    else:
        _verifica_log(caplog, tipo, _id_de(respuesta["error"]["message"]))


# --- Streaming --------------------------------------------------------------------------------


@pytest.mark.parametrize("tipo", [FileNotFoundError, RuntimeError, ConnectionError])
def test_transmitir_emite_error_generico_con_id(tmp_path, monkeypatch, caplog, tipo):
    # Arrange
    caplog.set_level(logging.WARNING)
    agente = _agente_roto(tmp_path, monkeypatch, tipo)
    # Act
    eventos = list(agente.transmitir("hola", "hilo-0001"))
    # Assert
    assert [e["tipo"] for e in eventos] == ["error"]
    detalle = eventos[0]["detalle"]
    _sin_fuga(json.dumps(eventos, ensure_ascii=False))
    assert detalle.startswith("No se pudo completar la respuesta; intenta de nuevo")
    _verifica_log(caplog, tipo, _id_de(detalle))


def test_el_endpoint_de_streaming_no_filtra_el_error(tmp_path, monkeypatch):
    # Arrange
    agente = _agente_roto(tmp_path, monkeypatch, FileNotFoundError)
    api.app.dependency_overrides[dependencias.get_agente] = lambda: lambda proveedor: agente
    # Act
    r = cliente.post("/agente/stream", json={"mensaje": "hola", "conversacion_id": "hilo-0001"})
    # Assert
    assert "event: error" in r.text
    _sin_fuga(r.text)


# --- Herramientas y capas internas que alimentan al usuario -----------------------------------


def test_tool_de_datos_no_devuelve_el_texto_de_pydantic(monkeypatch):
    # Arrange
    try:
        datos.ConsultaDatos(metrica=SECRETO)
    except ValidationError as exc:
        invalida = exc
    monkeypatch.setattr(datos, "consultar", _lanzar_objeto(invalida))
    herramienta = datos.crear_tool_datos(dict)
    # Act
    salida = herramienta.invoke({"metrica": "siniestros"})
    # Assert
    assert SECRETO not in salida and "pydantic" not in salida
    assert "Parámetros inválidos" in salida


def _lanzar_objeto(exc: Exception):
    def _(*_a, **_k):
        raise exc

    return _


def test_la_carga_de_yolo_no_filtra_el_mensaje_de_la_libreria(monkeypatch):
    # Arrange
    falsa = types.ModuleType("ultralytics")

    def _yolo(*_a, **_k):
        raise _con_fuga(RuntimeError)

    falsa.YOLO = _yolo
    monkeypatch.setitem(sys.modules, "ultralytics", falsa)
    detector = deteccion.DetectorYolo()
    # Act
    with pytest.raises(deteccion.VisionNoDisponibleError) as dentro:
        detector.cargar()
    # Assert
    _sin_fuga(str(dentro.value))


@pytest.mark.parametrize(
    "ruta",
    [
        RUTA,
        "C:\\Users\\ana\\x.csv",
        "file:///srv/yellowdata/x.db",
        "sqlite:////srv/yellowdata/x.db",
        "../../etc/passwd",
        "~/yellowdata/.env",
        "/Users/Ana Perez/Mis Datos/ventas.csv",
    ],
)
def test_sanear_quita_rutas(ruta):
    # Arrange
    texto = f"falta {ruta} y otra cosa"
    # Act
    limpio = fallos.sanear(texto)
    # Assert
    for trozo in ("srv", "Users", "passwd", ".env", "Perez", "Mis Datos", "ventas"):
        assert trozo not in limpio
    assert limpio.endswith("y otra cosa")


def test_sanear_conserva_rutas_relativas_y_recorta():
    # Arrange
    texto = "ver data/bronze/x " + "z" * 500
    # Act
    limpio = fallos.sanear(texto)
    # Assert
    assert "data/bronze/x" in limpio
    assert len(limpio) <= 200


def test_sanear_neutraliza_la_inyeccion_de_lineas():
    # Arrange
    texto = "a\nWARNING falso\r\x1b[31m\u2028fin"
    # Act
    limpio = fallos.sanear(texto)
    # Assert
    assert limpio == "a WARNING falso  [31m fin"
    assert not any(c in limpio for c in "\n\r\x1b\u2028")


def test_el_log_no_recibe_datos_personales_ni_llaves_de_excepciones_ajenas(monkeypatch, caplog):
    # Arrange
    telefono, llave = "+573001234567", "sk-ant-FALSA-0123456789"
    caplog.set_level(logging.WARNING)

    def falla(_sesion):
        raise ConnectionError(f"cliente-abc123 {telefono} {llave}\nWARNING falso")

    monkeypatch.setattr(pipeline, "discover", falla)
    # Act
    r = cliente.post("/pipeline/descubrir")
    # Assert
    assert r.status_code == 503
    for dato in (telefono, llave, "cliente-abc123", "\nWARNING falso"):
        assert dato not in caplog.text
        assert dato not in r.text
    assert "ConnectionError" in caplog.text


def test_el_log_de_un_error_de_validacion_lleva_solo_campo_y_tipo(caplog):
    # Arrange
    caplog.set_level(logging.WARNING)
    try:
        datos.ConsultaDatos(metrica="+573001234567")
    except ValidationError as exc:
        invalida = exc
    # Act
    fallos.registrar_fallo(logging.getLogger("prueba"), "ctx", invalida)
    # Assert
    assert "+573001234567" not in caplog.text
    assert "metrica=literal_error" in caplog.text


def test_el_log_conserva_el_texto_de_las_clases_propias(caplog):
    # Arrange
    caplog.set_level(logging.WARNING)
    # Act
    fallos.registrar_fallo(
        logging.getLogger("prueba"), "ctx", deteccion.ImagenInvalidaError("El archivo está vacío.")
    )
    # Assert
    assert "ImagenInvalidaError: El archivo está vacío." in caplog.text


def test_cliente_desconocido_no_repite_el_id_recibido(monkeypatch):
    # Arrange
    monkeypatch.setattr(recomendador, "recomendar", _lanzar(KeyError))
    # Act
    r = cliente.get("/recomendaciones/cliente-secreto-9f3a")
    # Assert
    assert r.status_code == 404
    assert "cliente-secreto-9f3a" not in r.json()["detalle"]  # la ruta que envió el cliente sí se devuelve
    assert r.json()["detalle"] == "No se encontró lo solicitado"


def test_vision_ctrl_no_repite_el_proveedor_recibido():
    # Arrange / Act
    with pytest.raises(deteccion.VisionNoDisponibleError) as dentro:
        vision_ctrl.interprete_por_defecto(SECRETO)
    # Assert
    _sin_fuga(str(dentro.value))
    assert "modelo con visión" in str(dentro.value)


# --- Chequeo estático (ast) -------------------------------------------------------------------

RAIZ = Path(__file__).resolve().parents[1] / "src" / "sb_asistente"
# cli.py imprime en la terminal de quien opera; no responde a un cliente de la API.
EXCLUIDOS = {"cli.py"}
# Excepciones cuyo contenido escribe el motor o el framework para el cliente, sin datos del sistema:
# RpcError (código y mensaje propios), HTTPException (detalle que puso quien la lanzó) y los errores de
# validación de pydantic (solo se leen ``loc`` y ``msg``).
EXENTAS = {"RpcError", "HTTPException", "StarletteHTTPException", "ValidationError", "RequestValidationError"}
AYUDANTES = {"type", "isinstance", "texto_publico", "registrar_fallo", "mensaje_con_id"}
LOGGERS = {"logger", "log"}


def _archivos() -> list[Path]:
    vistas = sorted(p for p in (RAIZ / "view").rglob("*.py") if p.name not in EXCLUIDOS)
    return [*vistas, RAIZ / "controller" / "agente.py", RAIZ / "controller" / "whatsapp.py"]


def _tipos(handler: ast.ExceptHandler) -> set[str]:
    if handler.type is None:
        return set()
    nodos = handler.type.elts if isinstance(handler.type, ast.Tuple) else [handler.type]
    return {n.attr if isinstance(n, ast.Attribute) else getattr(n, "id", "") for n in nodos}


def _permitido(nombre: ast.Name, padres: dict[ast.AST, ast.AST]) -> bool:
    """``exc`` solo como argumento **directo** de un ayudante, de ``type``/``isinstance`` o de ``exc_info=``.

    Un ``exc`` anidado (p. ej. dentro de una f-string que es argumento del ayudante) no se acepta, ni
    pasarlo como argumento posicional a un logger (``logger.warning("%s", exc)`` escribe su texto).
    """
    padre = padres.get(nombre)
    if isinstance(padre, ast.Raise):
        return padre.cause is nombre
    if isinstance(padre, ast.keyword):
        llamada = padres.get(padre)
        return padre.arg == "exc_info" and isinstance(llamada, ast.Call) and _es_logger(llamada.func)
    if isinstance(padre, ast.Call) and nombre in padre.args:
        return isinstance(padre.func, ast.Name) and padre.func.id in AYUDANTES
    return False


def _es_logger(f: ast.expr) -> bool:
    return isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name) and f.value.id in LOGGERS


def fugas_en(codigo: str, origen: str = "<memoria>") -> list[str]:
    """Usos de la excepción capturada que podrían llegar al cliente (``archivo:línea``)."""
    arbol = ast.parse(codigo)
    padres = {hijo: padre for padre in ast.walk(arbol) for hijo in ast.iter_child_nodes(padre)}
    hallazgos = []
    for handler in (n for n in ast.walk(arbol) if isinstance(n, ast.ExceptHandler) and n.name):
        if handler.type is not None and _tipos(handler) <= EXENTAS:
            continue
        for sub in (n for stmt in handler.body for n in ast.walk(stmt)):
            if isinstance(sub, ast.Name) and sub.id == handler.name and not _permitido(sub, padres):
                hallazgos.append(f"{origen}:{sub.lineno} usa la excepción «{handler.name}»")
            if isinstance(sub, ast.Attribute) and sub.attr in {"format_exc", "format_exception"}:
                hallazgos.append(f"{origen}:{sub.lineno} incluye una traza")
    return hallazgos


@pytest.mark.parametrize("archivo", _archivos(), ids=lambda p: str(p.relative_to(RAIZ)))
def test_estatico_ninguna_excepcion_llega_al_cliente(archivo):
    # Arrange
    codigo = archivo.read_text(encoding="utf-8")
    # Act
    hallazgos = fugas_en(codigo, str(archivo.relative_to(RAIZ)))
    # Assert
    assert not hallazgos, "Mensajes con el texto de una excepción:\n" + "\n".join(hallazgos)


def test_el_chequeo_estatico_cubre_los_archivos_esperados():
    # Arrange / Act
    nombres = {p.name for p in _archivos()}
    # Assert
    assert {"api.py", "rpc.py", "errores.py", "agente.py", "whatsapp.py"} <= nombres


MALOS = [
    'try:\n    f()\nexcept OSError as exc:\n    raise HTTPException(503, f"no: {exc}")',
    "try:\n    f()\nexcept OSError as exc:\n    raise HTTPException(503, str(exc))",
    'try:\n    f()\nexcept OSError as exc:\n    raise HTTPException(503, detail="x" + repr(exc))',
    'try:\n    f()\nexcept KeyError as exc:\n    return JSONResponse({"e": str(exc.args[0])})',
    'try:\n    f()\nexcept Exception as exc:\n    yield {"tipo": "error", "detalle": str(exc) or "x"}',
    'try:\n    f()\nexcept Exception as e:\n    m = e\n    yield {"detalle": m}',
    'try:\n    f()\nexcept (OSError, ValueError) as exc:\n    return _error(1, "%s" % exc)',
    'try:\n    f()\nexcept Exception as exc:\n    return {"t": traceback.format_exc()}',
    "try:\n    f()\nexcept OSError as exc:\n"
    '    raise HTTPException(503, mensaje_con_id(logger, "c", exc, f"{exc}"))',
    "try:\n    f()\nexcept (RpcError, OSError) as exc:\n    return _error(exc.code, exc.message)",
    'try:\n    f()\nexcept OSError as exc:\n    logger.warning("x %s", exc)',
]
BUENOS = [
    "try:\n    f()\nexcept OSError as exc:\n"
    '    logger.warning("x %s", type(exc).__name__)\n    raise HTTPException(503, "fijo") from exc',
    "try:\n    f()\nexcept OSError as exc:\n"
    '    raise HTTPException(503, mensaje_con_id(logger, "c", exc, MSG)) from exc',
    "try:\n    f()\nexcept AccesoDenegadoError as exc:\n"
    "    raise HTTPException(403, texto_publico(exc)) from exc",
    "try:\n    f()\nexcept RpcError as exc:\n    return _error(exc.code, exc.message)",
    'try:\n    f()\nexcept OSError:\n    raise HTTPException(503, "fijo")',
    "try:\n    f()\nexcept Exception as exc:\n"
    '    logger.exception("x", exc_info=exc)\n    return _respuesta(500, "Error interno")',
]


@pytest.mark.parametrize("codigo", MALOS)
def test_el_chequeo_estatico_detecta_las_fugas(codigo):
    # Arrange / Act
    hallazgos = fugas_en(codigo)
    # Assert
    assert hallazgos


@pytest.mark.parametrize("codigo", BUENOS)
def test_el_chequeo_estatico_no_da_falsos_positivos(codigo):
    # Arrange / Act
    hallazgos = fugas_en(codigo)
    # Assert
    assert not hallazgos
