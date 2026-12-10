"""Pruebas del RAG: recuperación híbrida sobre Qdrant en memoria (embeddings falsos, sin red)."""

import pytest
from langchain_core.embeddings import DeterministicFakeEmbedding

from sb_asistente.model.llm import vector_store
from sb_asistente.model.rag.hibrido import RecuperadorHibrido, como_contexto
from sb_asistente.model.rag.qdrant import BuscadorQdrant

CHUNKS = [
    {
        "chunk_id": "canales#000",
        "doc_id": "canales",
        "url": "https://www.segurosbolivar.com/canales",
        "title": "Canales de atención",
        "section": "canales_y_servicio",
        "breadcrumb": "Contacto",
        "text": "Escríbanos por WhatsApp o marque #322 desde su celular para atención las 24 horas.",
    },
    {
        "chunk_id": "soat#000",
        "doc_id": "soat",
        "url": "https://www.segurosbolivar.com/soat",
        "title": "SOAT",
        "section": "movilidad",
        "breadcrumb": "Movilidad",
        "text": "El SOAT cubre gastos médicos de las víctimas de accidentes de tránsito.",
    },
    {
        "chunk_id": "hogar#000",
        "doc_id": "hogar",
        "url": "https://www.segurosbolivar.com/hogar",
        "title": "Seguro de hogar",
        "section": "hogar_y_mascotas",
        "breadcrumb": "Hogar",
        "text": "El seguro de hogar protege la vivienda y sus contenidos ante incendio y terremoto.",
    },
]


@pytest.fixture
def buscador():
    embeddings = DeterministicFakeEmbedding(size=16)
    return BuscadorQdrant(vector_store.build_index(CHUNKS, embeddings, vector_store.open_client()))


def test_busqueda_hibrida_encuentra_termino_literal(buscador):
    recuperador = RecuperadorHibrido(CHUNKS, buscador)
    fragmentos = recuperador.buscar("¿Cuál es el #322 o el WhatsApp?", k=2)
    assert fragmentos[0].chunk_id == "canales#000" and "bm25" in fragmentos[0].origen


def test_busqueda_combina_ambas_fuentes(buscador):
    recuperador = RecuperadorHibrido(CHUNKS, buscador)
    origenes = {o for f in recuperador.buscar("seguro de hogar terremoto", k=3) for o in f.origen}
    assert origenes == {"bm25", "vector"}


def test_filtro_por_seccion(buscador):
    recuperador = RecuperadorHibrido(CHUNKS, buscador)
    assert {f.seccion for f in recuperador.buscar("seguro", k=3, seccion="movilidad")} == {"movilidad"}


def test_solo_bm25_sin_vectorial():
    fragmentos = RecuperadorHibrido(CHUNKS).buscar("SOAT accidentes", k=1)
    assert fragmentos[0].chunk_id == "soat#000" and fragmentos[0].origen == ("bm25",)


def test_puntajes_ordenados_de_mayor_a_menor(buscador):
    puntajes = [f.puntaje for f in RecuperadorHibrido(CHUNKS, buscador).buscar("seguro", k=3)]
    assert puntajes == sorted(puntajes, reverse=True)


@pytest.mark.parametrize(("consulta", "k"), [("  ", 3), ("seguro", 0), ("seguro", 21)])
def test_parametros_invalidos(consulta, k):
    with pytest.raises(ValueError):
        RecuperadorHibrido(CHUNKS).buscar(consulta, k=k)


def test_sin_fragmentos_falla():
    with pytest.raises(ValueError):
        RecuperadorHibrido([])


def test_contexto_incluye_fuente():
    contexto = como_contexto(RecuperadorHibrido(CHUNKS).buscar("SOAT", k=1))
    assert "Fuente: https://www.segurosbolivar.com/soat" in contexto
