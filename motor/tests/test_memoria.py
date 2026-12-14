"""Pruebas de la memoria de largo plazo (Store con namespace por usuario) y de su uso en el agente."""

import pytest
from langchain_core.messages import SystemMessage
from langgraph.store.memory import InMemoryStore

from sb_asistente.controller.agente import AgenteAsistente, abrir_memoria
from sb_asistente.model.memoria import PerfilStore, abrir_store, bloque_perfil, extraer_hechos, namespace
from sb_asistente.model.rag.hibrido import RecuperadorHibrido
from test_agente import CHUNKS, ModeloGuionado, final

USUARIO = "usuario-ana-01"


def test_extrae_nombre_y_empresa_sin_llm():
    # Act
    hechos = extraer_hechos("Me llamo Ana y trabajo en Carvajal")
    # Assert
    assert hechos == {"nombre": "Ana", "empresa": "Carvajal"}


def test_extrae_ciudad_y_perfil_de_seguros():
    # Act
    hechos = extraer_hechos("Vivo en Cali, tengo carro y un perro")
    # Assert
    assert hechos["ciudad"] == "Cali"
    assert hechos["vehiculo"] == "carro"
    assert hechos["tiene_mascota"] == "sí"


def test_no_guarda_correos_ni_numeros_de_documento():
    # Act
    hechos = extraer_hechos("Trabajo en ana@correo.com y vivo en 1234567890")
    # Assert
    assert "empresa" not in hechos and "ciudad" not in hechos


def test_namespace_por_usuario_y_validacion_del_id():
    # Assert
    assert namespace(USUARIO) == ("usuarios", USUARIO, "perfil")
    with pytest.raises(ValueError, match="usuario_id"):
        namespace("../otro")


def test_store_sqlite_persiste_entre_aperturas(tmp_path):
    # Arrange
    ruta = tmp_path / "store.sqlite"
    PerfilStore(abrir_store(ruta)).guardar(USUARIO, {"nombre": "Ana"})
    # Act (simula un reinicio del proceso: se vuelve a abrir el archivo)
    hechos = PerfilStore(abrir_store(ruta)).leer(USUARIO)
    # Assert
    assert hechos == {"nombre": "Ana"}


# Base del Store tal como la dejó la versión anterior (langgraph-checkpoint-sqlite 3.1.3 con orjson 3.13.0):
# mismo esquema, migraciones 0 a 4 y el JSON compacto con UTF-8 sin escapar guardado como BLOB. Se reproduce
# con SQL, sin archivo binario en el repo (ERR-010, AC8). Se comprobó una vez con una base escrita de verdad
# por el lock anterior.
_BASE_ANTERIOR = """
CREATE TABLE store_migrations (v INTEGER PRIMARY KEY);
CREATE TABLE store (
    prefix text NOT NULL,
    key text NOT NULL,
    value text NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, expires_at TIMESTAMP, ttl_minutes REAL,
    PRIMARY KEY (prefix, key)
);
CREATE INDEX store_prefix_idx ON store (prefix);
CREATE INDEX idx_store_expires_at ON store (expires_at) WHERE expires_at IS NOT NULL;
INSERT INTO store_migrations (v) VALUES (0), (1), (2), (3), (4);
"""
_FILAS_ANTERIORES = [
    ("usuarios.usuario-ana-01.perfil", "nombre", '{"valor":"Ana"}'),
    ("usuarios.usuario-ana-01.perfil", "ciudad", '{"valor":"Cali ñandú"}'),
    ("usuarios.usuario-ana-01.perfil", "empresa", '{"valor":"Carvajal \\"S.A.\\" ☃"}'),
    ("usuarios.usuario-luis-02.perfil", "nombre", '{"valor":"Luis"}'),
]


def _base_de_la_version_anterior(ruta):
    import sqlite3

    conexion = sqlite3.connect(str(ruta))
    conexion.executescript(_BASE_ANTERIOR)
    conexion.executemany(
        "INSERT INTO store (prefix, key, value) VALUES (?, ?, ?)",
        [(prefijo, clave, valor.encode("utf-8")) for prefijo, clave, valor in _FILAS_ANTERIORES],
    )
    conexion.commit()
    conexion.close()


def test_ac8_una_base_escrita_por_la_version_anterior_se_lee_y_se_actualiza(tmp_path):
    # Arrange
    ruta = tmp_path / "anterior.sqlite"
    _base_de_la_version_anterior(ruta)
    # Act
    perfiles = PerfilStore(abrir_store(ruta))
    leidos = perfiles.leer(USUARIO)
    perfiles.guardar(USUARIO, {"nombre": "Ana María", "ciudad": "Bogotá"})
    # Assert: lee lo viejo, actualiza lo existente, conserva lo no tocado y no mezcla usuarios
    assert leidos == {"nombre": "Ana", "ciudad": "Cali ñandú", "empresa": 'Carvajal "S.A." ☃'}
    assert perfiles.leer(USUARIO) == {
        "nombre": "Ana María",
        "ciudad": "Bogotá",
        "empresa": 'Carvajal "S.A." ☃',
    }
    assert perfiles.leer("usuario-luis-02") == {"nombre": "Luis"}
    assert perfiles.borrar(USUARIO) == 3
    assert perfiles.leer(USUARIO) == {} and perfiles.leer("usuario-luis-02") == {"nombre": "Luis"}


def test_ac8_lo_que_escribe_la_version_nueva_tiene_el_mismo_formato_en_disco(tmp_path):
    # Arrange: así la versión anterior (y un despliegue que vuelva atrás) puede seguir leyendo la base
    import sqlite3

    ruta = tmp_path / "nueva.sqlite"
    PerfilStore(abrir_store(ruta)).guardar(USUARIO, {"ciudad": "Cali ñandú"})
    # Act
    conexion = sqlite3.connect(str(ruta))
    filas = conexion.execute("SELECT prefix, key, value FROM store").fetchall()
    migraciones = [v for (v,) in conexion.execute("SELECT v FROM store_migrations ORDER BY v")]
    conexion.close()
    # Assert
    assert filas == [("usuarios.usuario-ana-01.perfil", "ciudad", '{"valor":"Cali ñandú"}'.encode())]
    assert migraciones == [0, 1, 2, 3, 4]


def test_borrar_el_perfil_deja_el_namespace_vacio():
    # Arrange
    perfiles = PerfilStore(InMemoryStore())
    perfiles.guardar(USUARIO, {"nombre": "Ana", "empresa": "Carvajal"})
    # Act
    borrados = perfiles.borrar(USUARIO)
    # Assert
    assert borrados == 2
    assert perfiles.leer(USUARIO) == {}


def test_bloque_perfil_va_delimitado():
    # Act
    bloque = bloque_perfil({"empresa": "Carvajal", "nombre": "Ana"})
    # Assert
    assert bloque.startswith("<perfil_usuario") and "- empresa: Carvajal" in bloque


def test_un_hilo_nuevo_recupera_el_perfil_desde_el_store(tmp_path):
    # Arrange
    modelo = ModeloGuionado(
        messages=iter([final(respuesta="Mucho gusto, Ana."), final(respuesta="En Carvajal.")])
    )
    modelo.vistos = []
    agente = AgenteAsistente(
        modelo,
        RecuperadorHibrido(CHUNKS),
        abrir_memoria(tmp_path / "m.sqlite"),
        lambda perfil, k: [],
        store=abrir_store(tmp_path / "store.sqlite"),
    )
    # Act
    agente.responder("Me llamo Ana y trabajo en Carvajal", "hilo-aaa-001", usuario_id=USUARIO)
    agente.responder("¿Dónde trabajo?", "hilo-bbb-002", usuario_id=USUARIO)
    # Assert
    sistema_hilo_b = next(m for m in modelo.vistos[-1] if isinstance(m, SystemMessage))
    assert "empresa: Carvajal" in sistema_hilo_b.content
    assert len([m for m in modelo.vistos[-1] if m.type == "human"]) == 1  # hilo nuevo, sin historial
    assert agente.perfil(USUARIO)["nombre"] == "Ana"


def test_sin_usuario_no_se_inyecta_perfil(tmp_path):
    # Arrange
    modelo = ModeloGuionado(messages=iter([final(respuesta="Hola.")]))
    modelo.vistos = []
    store = InMemoryStore()
    PerfilStore(store).guardar(USUARIO, {"nombre": "Ana"})
    agente = AgenteAsistente(
        modelo, RecuperadorHibrido(CHUNKS), abrir_memoria(tmp_path / "m.sqlite"), lambda p, k: [], store=store
    )
    # Act
    agente.responder("hola", "hilo-ccc-003")
    # Assert
    sistema = next(m for m in modelo.vistos[-1] if isinstance(m, SystemMessage))
    assert "<perfil_usuario nota" not in sistema.content
