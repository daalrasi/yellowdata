"""Control de ERR-010 (AC3): la auditoría de dependencias falla en cada caso de la spec y pasa en el bueno."""

import json
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import auditar_dependencias as aud  # noqa: E402

RAIZ = Path(__file__).resolve().parents[1]
HOY = date(2026, 12, 14)  # fija: las pruebas no dependen del reloj
AVISOS = ("PYSEC-2026-4403", "PYSEC-2026-4404", "PYSEC-2026-4405", "PYSEC-2026-4406")
CVES = {
    "PYSEC-2026-4403": "CVE-2026-111182",
    "PYSEC-2026-4404": "CVE-2026-111186",
    "PYSEC-2026-4405": "CVE-2026-111189",
    "PYSEC-2026-4406": "CVE-2026-120506",
}


def _excepcion(
    aviso="PYSEC-2026-4403",
    paquete="orjson",
    vence="2027-01-11",
    extra="",
    version="3.13.0",
    aprobado="Aprobador Ficticio",
):
    return (
        "[[excepcion]]\n"
        f'id = "{aviso}"\npaquete = "{paquete}"\nversion = "{version}"\nmotivo = "Motivo sintético."\n'
        f'aprobado_por = "{aprobado}"\nvence = {vence}\n{extra}\n'
    )


def _toml(tmp_path, *entradas):
    ruta = tmp_path / "excepciones.toml"
    ruta.write_text("".join(entradas), encoding="utf-8")
    return ruta


def _aviso(aviso, corregido=()):
    return {
        "id": aviso,
        "fix_versions": list(corregido),
        "aliases": [CVES[aviso], "GHSA-xxxx"],
        "description": "x",
    }


def _auditoria(tmp_path, dependencias):
    ruta = tmp_path / "auditoria.json"
    ruta.write_text(json.dumps({"dependencies": dependencias, "fixes": []}), encoding="utf-8")
    return ruta


def _orjson(avisos=AVISOS, corregido=()):
    return {"name": "orjson", "version": "3.13.0", "vulns": [_aviso(a, corregido) for a in avisos]}


def _otras():
    return [{"name": "fastapi", "version": "0.165.0", "vulns": []}]


def _todas_las_excepciones(tmp_path, **kw):
    return _toml(tmp_path, *(_excepcion(a, **kw) for a in AVISOS))


def _correr(tmp_path, dependencias, excepciones, hoy=HOY):
    return aud.main([str(_auditoria(tmp_path, dependencias)), "--excepciones", str(excepciones)], hoy=hoy)


def test_caso_bueno_con_las_cuatro_excepciones_vigentes_pasa(tmp_path, capsys):
    # Arrange / Act
    codigo = _correr(tmp_path, [*_otras(), _orjson()], _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 0
    assert "Auditoría en verde" in capsys.readouterr().out


def test_caso_1_vulnerabilidad_sin_excepcion_falla(tmp_path, capsys):
    # Arrange: falta la excepción del 4405
    excepciones = _toml(tmp_path, *(_excepcion(a) for a in AVISOS if a != "PYSEC-2026-4405"))
    # Act
    codigo = _correr(tmp_path, [*_otras(), _orjson()], excepciones)
    # Assert
    assert codigo == 1
    assert "sin excepción: PYSEC-2026-4405" in capsys.readouterr().err


def test_caso_1_la_excepcion_vale_solo_para_la_pareja_aviso_y_paquete(tmp_path, capsys):
    # Arrange: las excepciones son de otro paquete; el aviso es de orjson
    excepciones = _todas_las_excepciones(tmp_path, paquete="ujson")
    # Act
    codigo = _correr(tmp_path, [_orjson()], excepciones)
    # Assert
    assert codigo == 1
    assert "sin excepción: PYSEC-2026-4403 en orjson" in capsys.readouterr().err


def test_caso_1_el_mismo_aviso_en_otro_paquete_no_queda_cubierto(tmp_path, capsys):
    # Arrange
    otro = {"name": "ujson", "version": "1.0", "vulns": [_aviso("PYSEC-2026-4403")]}
    # Act
    codigo = _correr(tmp_path, [_orjson(), otro], _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 1
    assert "sin excepción: PYSEC-2026-4403 en ujson" in capsys.readouterr().err


def test_caso_2_excepcion_vencida_falla(tmp_path, capsys):
    # Arrange: venció ayer
    excepciones = _todas_las_excepciones(tmp_path, vence="2026-12-13")
    # Act
    codigo = _correr(tmp_path, [_orjson()], excepciones)
    # Assert
    assert codigo == 1
    assert "Excepción vencida: PYSEC-2026-4403" in capsys.readouterr().err


def test_caso_2_el_dia_del_vencimiento_todavia_vale_y_al_siguiente_falla(tmp_path):
    # Arrange
    excepciones = _todas_las_excepciones(tmp_path, vence="2026-12-14")
    # Act / Assert
    assert _correr(tmp_path, [_orjson()], excepciones, hoy=date(2026, 12, 14)) == 0
    assert _correr(tmp_path, [_orjson()], excepciones, hoy=date(2026, 12, 15)) == 1


def test_caso_3_aviso_exceptuado_con_version_corregida_falla(tmp_path, capsys):
    # Arrange
    dependencias = [_orjson(corregido=["3.13.1"])]
    # Act
    codigo = _correr(tmp_path, dependencias, _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 1
    assert "ya tiene versión corregida (3.13.1)" in capsys.readouterr().err


def test_caso_4_excepcion_que_sobra_falla(tmp_path, capsys):
    # Arrange: el 4406 ya no aparece en la auditoría
    dependencias = [_orjson(avisos=AVISOS[:3])]
    # Act
    codigo = _correr(tmp_path, dependencias, _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 1
    assert "sobra: PYSEC-2026-4406" in capsys.readouterr().err


def test_caso_4_sin_ningun_aviso_todas_las_excepciones_sobran(tmp_path, capsys):
    # Arrange / Act
    codigo = _correr(tmp_path, _otras(), _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 1
    assert capsys.readouterr().err.count("sobra:") == 4


@pytest.mark.parametrize(
    "contenido", [None, "", "no es json", "[]", '{"dependencies": "x"}', '{"fixes": []}']
)
def test_caso_5_resultado_de_pip_audit_ausente_o_ilegible_falla(tmp_path, contenido, capsys):
    # Arrange
    ruta = tmp_path / "auditoria.json"
    if contenido is not None:
        ruta.write_text(contenido, encoding="utf-8")
    # Act
    codigo = aud.main([str(ruta), "--excepciones", str(_todas_las_excepciones(tmp_path))], hoy=HOY)
    # Assert
    assert codigo == 1
    assert "pip-audit" in capsys.readouterr().err


def test_auditoria_sin_dependencias_falla_aunque_no_haya_excepciones(tmp_path, capsys):
    # Arrange
    excepciones = _toml(tmp_path)
    # Act
    codigo = _correr(tmp_path, [], excepciones)
    # Assert
    assert codigo == 1
    assert "ninguna dependencia" in capsys.readouterr().err


def test_dependencia_omitida_por_pip_audit_falla_y_se_nombra(tmp_path, capsys):
    # Arrange: pip-audit marca con skip_reason lo que no pudo auditar
    omitida = {"name": "torch", "skip_reason": "Dependency not found on PyPI and could not be audited"}
    # Act
    codigo = _correr(tmp_path, [*_otras(), omitida, _orjson()], _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 1
    assert "omitió torch" in capsys.readouterr().err


def test_el_aviso_se_reconoce_por_su_alias_cve(tmp_path):
    # Arrange: la excepción nombra el CVE, pip-audit reporta el PYSEC con el CVE como alias
    excepciones = _toml(tmp_path, *(_excepcion(CVES[a]) for a in AVISOS))
    # Act / Assert
    assert _correr(tmp_path, [_orjson()], excepciones) == 0


def test_el_nombre_del_paquete_se_compara_normalizado(tmp_path):
    # Arrange
    excepciones = _todas_las_excepciones(tmp_path, paquete="OrJson")
    # Act / Assert
    assert _correr(tmp_path, [_orjson()], excepciones) == 0


def test_vencimiento_a_mas_de_45_dias_falla(tmp_path, capsys):
    # Arrange: 46 días desde HOY
    excepciones = _todas_las_excepciones(tmp_path, vence="2027-01-29")
    # Act
    codigo = _correr(tmp_path, [_orjson()], excepciones)
    # Assert
    assert codigo == 1
    assert "demasiado lejano" in capsys.readouterr().err


def test_vencimiento_a_45_dias_exactos_pasa(tmp_path):
    # Arrange
    excepciones = _todas_las_excepciones(tmp_path, vence="2027-01-28")
    # Act / Assert
    assert _correr(tmp_path, [_orjson()], excepciones) == 0


def test_vencimiento_2099_no_pasa(tmp_path):
    # Arrange
    excepciones = _todas_las_excepciones(tmp_path, vence="2099-12-31")
    # Act / Assert
    assert _correr(tmp_path, [_orjson()], excepciones) == 1


@pytest.mark.parametrize(
    "contenido",
    [
        _excepcion().replace('paquete = "orjson"\n', ""),  # falta un campo
        _excepcion(extra='nota = "campo desconocido"'),
        _excepcion() + _excepcion(),  # id repetido
        _excepcion(vence='"2027-01-11"'),  # fecha como texto
        _excepcion(vence="2027-01-11T10:00:00"),  # con hora
        _excepcion().replace("Motivo sintético.", "   "),  # motivo vacío
        "[[excepcion]\n",  # TOML roto
        'otra = "clave"\n',
    ],
)
def test_archivo_de_excepciones_invalido_sale_con_2(tmp_path, contenido, capsys):
    # Arrange
    excepciones = _toml(tmp_path, contenido)
    # Act
    codigo = _correr(tmp_path, [_orjson()], excepciones)
    # Assert
    assert codigo == 2
    assert "ERROR de formato" in capsys.readouterr().err


def test_archivo_de_excepciones_inexistente_sale_con_2(tmp_path):
    # Arrange / Act / Assert
    assert _correr(tmp_path, [_orjson()], tmp_path / "no-existe.toml") == 2


def test_argumentos_ilegibles_salen_con_2(capsys):
    # Arrange / Act
    codigo = aud.main([], hoy=HOY)
    # Assert
    assert codigo == 2
    capsys.readouterr()


# --- El archivo real del repositorio -----------------------------------------------------------


def test_el_archivo_real_no_tiene_excepciones_y_tiene_la_temporal_de_meteorjson():
    # Arrange / Act
    ruta = RAIZ / "auditoria-excepciones.toml"
    excepciones = aud.cargar_excepciones(ruta)
    temporales = aud.cargar_temporales(ruta)
    # Assert: ERR-010 T8 borró las cuatro excepciones de orjson; meteorjson vence un mes antes de su fin
    assert excepciones == []
    assert [(t.paquete, t.responsable, t.vence) for t in temporales] == [
        ("meteorjson", "Daniel Silva", date(2027, 5, 1))
    ]
    assert temporales[0].motivo


def test_el_archivo_real_pasa_con_la_auditoria_del_lock_actual(tmp_path, capsys):
    # Arrange: meteorjson sin avisos (lo que ve pip-audit hoy) y el lock real como export
    meteorjson = {"name": "meteorjson", "version": "3.13.0", "vulns": []}
    # Act
    codigo = aud.main(
        [
            str(_auditoria(tmp_path, [*_otras(), meteorjson])),
            "--excepciones",
            str(RAIZ / "auditoria-excepciones.toml"),
        ],
        hoy=HOY,
    )
    # Assert
    assert codigo == 0, capsys.readouterr().err


def test_aprobado_por_pendiente_falla_sin_distinguir_mayusculas(tmp_path, capsys):
    # Arrange
    for texto in ("pendiente: Daniel Silva", "PENDIENTE", "Pendiente de firma"):
        excepciones = _todas_las_excepciones(tmp_path, aprobado=texto)
        # Act
        codigo = _correr(tmp_path, [_orjson()], excepciones)
        # Assert
        assert codigo == 1
        assert capsys.readouterr().err.count("Falta la aprobación") == 4


def test_una_version_distinta_a_la_exceptuada_falla_y_dice_que_revisar(tmp_path, capsys):
    # Arrange: orjson sube a 3.13.1 y sigue vulnerable
    nueva = _orjson()
    nueva["version"] = "3.13.1"
    # Act
    codigo = _correr(tmp_path, [nueva], _todas_las_excepciones(tmp_path))
    # Assert
    assert codigo == 1
    err = capsys.readouterr().err
    assert "3.13.1" in err and "3.13.0" in err and "METEORJSON_PRIMERA_REVISADA" in err


def test_la_excepcion_sin_version_es_invalida(tmp_path):
    # Arrange
    excepciones = _toml(tmp_path, _excepcion().replace('version = "3.13.0"\n', ""))
    # Act / Assert
    assert _correr(tmp_path, [_orjson()], excepciones) == 2


# --- Cobertura contra el export del lock (--requisitos) -----------------------------------------


def _requisitos(tmp_path, *lineas):
    ruta = tmp_path / "requisitos.txt"
    ruta.write_text("\n".join(lineas) + "\n", encoding="utf-8")
    return ruta


def _con_requisitos(tmp_path, requisitos, dependencias=None):
    return aud.main(
        [
            str(_auditoria(tmp_path, dependencias or [*_otras(), _orjson()])),
            "--excepciones",
            str(_todas_las_excepciones(tmp_path)),
            "--requisitos",
            str(requisitos),
        ],
        hoy=HOY,
    )


BASE = ("fastapi==0.165.0 \\", "    --hash=sha256:aaaa", "orjson==3.13.0 \\", "    --hash=sha256:bbbb")


def test_requisitos_completos_pasan(tmp_path):
    # Arrange / Act / Assert
    assert _con_requisitos(tmp_path, _requisitos(tmp_path, *BASE)) == 0


def test_requisitos_con_un_paquete_que_pip_audit_no_audito_falla_y_lo_nombra(tmp_path, capsys):
    # Arrange
    requisitos = _requisitos(tmp_path, *BASE, "torch==2.15.0 ; sys_platform == 'linux' \\")
    # Act
    codigo = _con_requisitos(tmp_path, requisitos)
    # Assert
    assert codigo == 1
    assert "no auditó torch" in capsys.readouterr().err


def test_los_omitidos_permitidos_pasan_solo_con_su_marcador_de_plataforma(tmp_path):
    # Arrange
    permitidos = _requisitos(
        tmp_path,
        *BASE,
        "pywin32==312 ; sys_platform == 'win32' \\",
        "httpx2-jsfetch==1.0 ; sys_platform == 'emscripten' \\",
    )
    # Act / Assert
    assert _con_requisitos(tmp_path, permitidos) == 0


@pytest.mark.parametrize(
    "linea", ["pywin32==312 \\", "pywin32==312 ; sys_platform == 'linux' \\", "httpx2-jsfetch==1.0"]
)
def test_un_omitido_permitido_sin_su_marcador_falla(tmp_path, linea, capsys):
    # Arrange
    requisitos = _requisitos(tmp_path, *BASE, linea)
    # Act
    codigo = _con_requisitos(tmp_path, requisitos)
    # Assert
    assert codigo == 1
    assert "solo se permite con el marcador" in capsys.readouterr().err


def test_requisitos_sin_ningun_paquete_falla(tmp_path, capsys):
    # Arrange / Act
    codigo = _con_requisitos(tmp_path, _requisitos(tmp_path, "# vacío", ""))
    # Assert
    assert codigo == 1
    assert "no trae ningún paquete" in capsys.readouterr().err


def test_requisitos_inexistentes_salen_con_2(tmp_path):
    # Arrange / Act / Assert
    assert _con_requisitos(tmp_path, tmp_path / "no-existe.txt") == 2


def test_requisitos_normalizan_extras_y_nombres(tmp_path):
    # Arrange: «uvicorn[standard]» y «Typing_Extensions» se comparan con su nombre canónico
    dependencias = [*_otras(), _orjson(), {"name": "uvicorn", "version": "1", "vulns": []}]
    dependencias.append({"name": "typing-extensions", "version": "4", "vulns": []})
    requisitos = _requisitos(tmp_path, *BASE, "uvicorn[standard]==1 \\", "Typing_Extensions==4 \\")
    # Act / Assert
    assert _con_requisitos(tmp_path, requisitos, dependencias) == 0


def test_el_archivo_de_excepciones_no_va_a_la_imagen():
    # Arrange
    ignorado = (RAIZ / ".dockerignore").read_text(encoding="utf-8").splitlines()
    # Assert: el Dockerfile copia scripts/ entero; ni el control ni las excepciones tienen nada que hacer allí
    assert "auditoria-excepciones.toml" in ignorado
    assert "scripts/auditar_dependencias.py" in ignorado


# --- Dependencias temporales ([[temporal]]) ------------------------------------------------------


def _con_export(tmp_path, texto_del_export, dependencias, toml):
    exportado = tmp_path / "export.txt"
    exportado.write_text(texto_del_export, encoding="utf-8")
    return aud.main(
        [
            str(_auditoria(tmp_path, dependencias)),
            "--excepciones",
            str(toml),
            "--requisitos",
            str(exportado),
        ],
        hoy=HOY,
    )


def _temporal(paquete="meteorjson", vence="2027-05-01", responsable="Daniel Silva", extra=""):
    return (
        "[[temporal]]\n"
        f'paquete = "{paquete}"\nmotivo = "Motivo sintético."\n'
        f'responsable = "{responsable}"\nvence = {vence}\n{extra}\n'
    )


def _meteorjson(avisos=()):
    return {"name": "meteorjson", "version": "3.13.0", "vulns": [_aviso(a) for a in avisos]}


def test_temporal_vigente_y_en_el_lock_pasa(tmp_path, capsys):
    # Arrange / Act
    codigo = _correr(tmp_path, [*_otras(), _meteorjson()], _toml(tmp_path, _temporal()))
    # Assert
    assert codigo == 0
    assert "1 temporales vigentes" in capsys.readouterr().out


def test_temporal_vencida_falla_y_el_dia_del_vencimiento_todavia_vale(tmp_path, capsys):
    # Arrange
    toml = _toml(tmp_path, _temporal(vence="2026-12-13"))
    # Act
    codigo = _correr(tmp_path, [_meteorjson()], toml)
    # Assert
    assert codigo == 1
    assert "Dependencia temporal vencida: meteorjson" in capsys.readouterr().err
    assert _correr(tmp_path, [_meteorjson()], _toml(tmp_path, _temporal(vence="2026-12-14"))) == 0


def test_temporal_que_ya_no_esta_en_el_lock_falla_con_el_export(tmp_path, capsys):
    # Arrange: el lock exportado ya no trae meteorjson
    toml = _toml(tmp_path, _temporal())
    # Act
    codigo = _con_export(tmp_path, "fastapi==0.165.0 \\\n", [*_otras(), _meteorjson()], toml)
    # Assert
    assert codigo == 1
    assert "Temporal que sobra: meteorjson" in capsys.readouterr().err


def test_temporal_en_el_export_del_lock_pasa(tmp_path):
    # Arrange / Act / Assert
    toml = _toml(tmp_path, _temporal())
    export = "fastapi==0.165.0 \\\nmeteorjson==3.13.0 \\\n"
    assert _con_export(tmp_path, export, [*_otras(), _meteorjson()], toml) == 0


def test_temporal_sin_export_se_compara_con_lo_que_audita_pip_audit(tmp_path, capsys):
    # Arrange / Act: sin --requisitos, un paquete que pip-audit no auditó tampoco está en el lock
    codigo = _correr(tmp_path, _otras(), _toml(tmp_path, _temporal()))
    # Assert
    assert codigo == 1
    assert "Temporal que sobra: meteorjson" in capsys.readouterr().err


def test_la_temporal_no_silencia_una_vulnerabilidad(tmp_path, capsys):
    # Arrange: meteorjson trae un aviso y solo hay temporal, sin [[excepcion]]
    # Act
    codigo = _correr(tmp_path, [_meteorjson(("PYSEC-2026-4403",))], _toml(tmp_path, _temporal()))
    # Assert
    assert codigo == 1
    assert "Vulnerabilidad sin excepción: PYSEC-2026-4403 en meteorjson" in capsys.readouterr().err


def test_la_temporal_no_lleva_el_tope_de_45_dias_de_las_excepciones(tmp_path):
    # Arrange: 2027-05-01 está a 138 días de HOY (más de 45) y aun así vale
    # Act / Assert
    assert _correr(tmp_path, [_meteorjson()], _toml(tmp_path, _temporal(vence="2027-05-01"))) == 0


def test_la_temporal_a_180_dias_exactos_pasa(tmp_path):
    # Arrange
    vence = (HOY + timedelta(days=180)).isoformat()
    # Act / Assert
    assert _correr(tmp_path, [_meteorjson()], _toml(tmp_path, _temporal(vence=vence))) == 0


def test_la_temporal_a_181_dias_falla_y_dice_el_maximo(tmp_path, capsys):
    # Arrange
    vence = (HOY + timedelta(days=181)).isoformat()
    # Act
    codigo = _correr(tmp_path, [_meteorjson()], _toml(tmp_path, _temporal(vence=vence)))
    # Assert
    assert codigo == 1
    err = capsys.readouterr().err
    assert "vencimiento demasiado lejano: meteorjson" in err and "180 días" in err


@pytest.mark.parametrize("vence", ["2030-01-01", "2099-12-31"])
def test_la_temporal_con_una_fecha_lejana_falla(tmp_path, vence):
    # Arrange / Act / Assert
    assert _correr(tmp_path, [_meteorjson()], _toml(tmp_path, _temporal(vence=vence))) == 1


def test_temporal_y_excepcion_conviven_cada_una_con_su_regla(tmp_path):
    # Arrange
    toml = _toml(tmp_path, _temporal(), _excepcion("PYSEC-2026-4403"))
    # Act / Assert
    assert _correr(tmp_path, [_meteorjson(), _orjson(("PYSEC-2026-4403",))], toml) == 0


@pytest.mark.parametrize(
    "contenido",
    [
        _temporal().replace('paquete = "meteorjson"\n', ""),  # falta paquete
        _temporal().replace('motivo = "Motivo sintético."\n', ""),  # falta motivo
        _temporal().replace('responsable = "Daniel Silva"\n', ""),  # falta responsable
        _temporal().replace("vence = 2027-05-01\n", ""),  # falta vence
        _temporal(extra='nota = "campo desconocido"'),
        _temporal(extra='version = "3.13.0"'),  # campo de [[excepcion]] que aquí no existe
        _temporal() + _temporal(),  # paquete repetido
        _temporal() + _temporal(paquete="MeteorJSON"),  # repetido tras normalizar el nombre
        _temporal(vence='"2027-05-01"'),  # fecha como texto
        _temporal(vence="2027-05-01T10:00:00"),  # con hora
        _temporal(vence="20270501"),  # número, no fecha
        _temporal().replace("Motivo sintético.", "   "),  # motivo vacío
        _temporal(responsable="  "),  # responsable vacío
        _temporal(paquete=""),  # paquete vacío
        'temporal = "no es una lista de tablas"\n',
        "[temporal]\npaquete = 'x'\n",  # tabla en vez de lista
        _temporal() + 'otra = "clave"\n',
    ],
)
def test_temporal_invalida_sale_con_2(tmp_path, contenido, capsys):
    # Arrange
    toml = _toml(tmp_path, contenido)
    # Act
    codigo = _correr(tmp_path, [_meteorjson()], toml)
    # Assert
    assert codigo == 2
    assert "ERROR de formato" in capsys.readouterr().err


def test_lo_que_valida_una_excepcion_no_se_pierde_por_las_temporales(tmp_path):
    # Arrange: una excepción inválida junto a una temporal buena sigue siendo un error de formato
    toml = _toml(tmp_path, _temporal(), _excepcion(extra='nota = "x"'))
    # Act / Assert
    assert _correr(tmp_path, [_meteorjson()], toml) == 2
