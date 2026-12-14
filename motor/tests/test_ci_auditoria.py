"""ERR-010: el paso «Auditar dependencias de Python» de la CI, ejecutado de verdad con uv y uvx falsos.

Extrae el bloque `run` de ci.yml, cambia `/tmp/` por una carpeta de la prueba y lo corre con bash.
Sin red: `uv` y `uvx` son scripts de la prueba. El script de auditoría y su TOML son los reales
(el TOML se copia con un aprobador ficticio para que el caso bueno pueda pasar).
"""

import json
import os
import shutil
import stat
import subprocess
import sys
from pathlib import Path

import pytest
import yaml

RAIZ = Path(__file__).resolve().parents[1]
CI = RAIZ.parent / ".github" / "workflows" / "ci.yml"
AVISO_SINTETICO = "PYSEC-0000-0001"  # un aviso inventado: la auditoría real ya no trae ninguno

pytestmark = pytest.mark.skipif(shutil.which("bash") is None, reason="la CI corre en bash")

UV_FALSO = """#!/bin/sh
case "$1" in
  export)
    [ "$FAKE_UV_EXPORT" = "falla" ] && exit 7
    cat "$FAKE_REQUISITOS"
    ;;
  run)
    shift; shift; shift   # run --frozen python
    exec "$FAKE_PYTHON" "$@"
    ;;
esac
"""

UVX_FALSO = """#!/bin/sh
while [ $# -gt 0 ]; do
  [ "$1" = "-o" ] && salida="$2"
  shift
done
[ -n "$FAKE_JSON" ] && cp "$FAKE_JSON" "$salida"
exit "${FAKE_UVX_CODE:-0}"
"""


def _bloque_run() -> str:
    flujo = yaml.safe_load(CI.read_text(encoding="utf-8"))
    paso = next(
        p for p in flujo["jobs"]["motor"]["steps"] if p.get("name") == "Auditar dependencias de Python"
    )
    return paso["run"]


def _json_de_la_auditoria(ruta: Path, avisos_de_meteorjson: tuple[str, ...] = ()) -> Path:
    avisos = [{"id": a, "fix_versions": [], "aliases": [], "description": "x"} for a in avisos_de_meteorjson]
    datos = {
        "dependencies": [
            {"name": "fastapi", "version": "0.165.0", "vulns": []},
            {"name": "meteorjson", "version": "3.13.0", "vulns": avisos},
        ],
        "fixes": [],
    }
    ruta.write_text(json.dumps(datos), encoding="utf-8")
    return ruta


@pytest.fixture
def entorno(tmp_path):
    """Carpeta de trabajo tipo `motor/` con el script real, el TOML real y uv/uvx falsos."""
    trabajo = tmp_path / "motor"
    (trabajo / "scripts").mkdir(parents=True)
    shutil.copy(RAIZ / "scripts" / "auditar_dependencias.py", trabajo / "scripts")
    shutil.copy(RAIZ / "auditoria-excepciones.toml", trabajo)
    falsos = tmp_path / "falsos"
    falsos.mkdir()
    for nombre, contenido in (("uv", UV_FALSO), ("uvx", UVX_FALSO)):
        ejecutable = falsos / nombre
        ejecutable.write_text(contenido, encoding="utf-8")
        ejecutable.chmod(ejecutable.stat().st_mode | stat.S_IXUSR)
    requisitos = tmp_path / "export.txt"
    requisitos.write_text(
        "fastapi==0.165.0 \\\n    --hash=sha256:aa\nmeteorjson==3.13.0 \\\n", encoding="utf-8"
    )
    (tmp_path / "paso.sh").write_text(_bloque_run().replace("/tmp/", f"{tmp_path}/"), encoding="utf-8")
    base = {
        **os.environ,
        "PATH": f"{falsos}{os.pathsep}{os.environ['PATH']}",
        "FAKE_PYTHON": sys.executable,
        "FAKE_REQUISITOS": str(requisitos),
        "FAKE_JSON": str(_json_de_la_auditoria(tmp_path / "bueno.json")),
        "FAKE_UVX_CODE": "0",
    }
    return trabajo, tmp_path, base


def _correr(entorno, **cambios):
    trabajo, tmp_path, base = entorno
    env = {**base, **cambios}
    env = {k: v for k, v in env.items() if v is not None}
    return subprocess.run(  # noqa: S603, S607 - bash con uv/uvx falsos de la prueba
        ["bash", "-e", str(tmp_path / "paso.sh")],
        cwd=trabajo,
        env=env,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )


def test_todo_bien_pasa_con_el_toml_real_y_el_codigo_0_de_pip_audit(entorno):
    # Arrange / Act: sin avisos, pip-audit sale con 0; la temporal de meteorjson está vigente y en el lock
    resultado = _correr(entorno)
    # Assert
    assert resultado.returncode == 0, resultado.stderr
    assert "Auditoría en verde" in resultado.stdout and "1 temporales vigentes" in resultado.stdout


def test_un_aviso_de_meteorjson_falla_aunque_sea_temporal(entorno):
    # Arrange: pip-audit sale con 1 por un aviso; la temporal no lo silencia (haría falta su [[excepcion]])
    _, tmp_path, _ = entorno
    con_aviso = _json_de_la_auditoria(tmp_path / "con-aviso.json", (AVISO_SINTETICO,))
    # Act
    resultado = _correr(entorno, FAKE_UVX_CODE="1", FAKE_JSON=str(con_aviso))
    # Assert
    assert resultado.returncode == 1
    assert f"Vulnerabilidad sin excepción: {AVISO_SINTETICO} en meteorjson" in resultado.stderr


@pytest.mark.parametrize("codigo", ["2", "3", "127"])
def test_un_codigo_de_pip_audit_mayor_que_1_falla_el_paso(entorno, codigo):
    # Arrange / Act: aunque haya un JSON bueno, el fallo de la herramienta no se esconde
    resultado = _correr(entorno, FAKE_UVX_CODE=codigo)
    # Assert
    assert resultado.returncode == int(codigo)
    assert "no es un hallazgo" in resultado.stderr


@pytest.mark.parametrize("codigo", ["0", "1"])
def test_pip_audit_sin_dejar_json_falla_el_paso(entorno, codigo):
    # Arrange / Act
    resultado = _correr(entorno, FAKE_UVX_CODE=codigo, FAKE_JSON=None)
    # Assert
    assert resultado.returncode == 1
    assert "no dejó resultado" in resultado.stderr


def test_un_json_vacio_falla_el_paso(entorno):
    # Arrange
    _, tmp_path, _ = entorno
    vacio = tmp_path / "vacio.json"
    vacio.write_text("", encoding="utf-8")
    # Act
    resultado = _correr(entorno, FAKE_JSON=str(vacio))
    # Assert
    assert resultado.returncode == 1


def test_un_export_de_uv_fallido_falla_el_paso(entorno):
    # Arrange / Act: sin pipefail, el sed dejaría un archivo vacío y el paso seguiría
    resultado = _correr(entorno, FAKE_UV_EXPORT="falla")
    # Assert
    assert resultado.returncode == 7


def test_un_paquete_del_export_ausente_del_json_falla_el_paso(entorno):
    # Arrange
    _, tmp_path, _ = entorno
    requisitos = tmp_path / "export.txt"
    requisitos.write_text("fastapi==0.165.0 \\\nmeteorjson==3.13.0 \\\ntorch==2.15.0 \\\n", encoding="utf-8")
    # Act
    resultado = _correr(entorno)
    # Assert
    assert resultado.returncode == 1
    assert "no auditó torch" in resultado.stderr
