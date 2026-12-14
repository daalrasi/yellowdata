"""El banco de evaluación se convierte en ejemplos de LangSmith sin red."""

import importlib.util
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "langsmith_dataset.py"
spec = importlib.util.spec_from_file_location("langsmith_dataset", SCRIPT)
modulo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(modulo)


def test_ejemplos_tienen_inputs_outputs_y_metadata():
    ejemplos = modulo.ejemplos()
    assert len(ejemplos) >= 20
    primero = ejemplos[0]
    assert set(primero) == {"inputs", "outputs", "metadata"} and "pregunta" in primero["inputs"]


def test_con_serializador_afectado_se_niega_a_subir_y_no_abre_el_cliente(monkeypatch, capsys):
    # Arrange (ERR-010): cualquier intento de crear el cliente de LangSmith rompería la prueba
    monkeypatch.setattr(modulo, "serializador_afectado", lambda: True)
    import langsmith

    def _sin_red(*args, **kwargs):
        raise AssertionError("no debe abrir el cliente de LangSmith")

    monkeypatch.setattr(langsmith, "Client", _sin_red)
    # Act
    codigo = modulo.main([])
    # Assert
    assert codigo == 1
    assert "ERR-010" in capsys.readouterr().err


def test_dry_run_sigue_funcionando_con_serializador_afectado(monkeypatch, capsys):
    # Arrange
    monkeypatch.setattr(modulo, "serializador_afectado", lambda: True)
    # Act / Assert
    assert modulo.main(["--dry-run"]) == 0
    assert "ejemplos" in capsys.readouterr().out


def test_dry_run_no_usa_red(capsys):
    assert modulo.main(["--dry-run"]) == 0
    assert "ejemplos" in capsys.readouterr().out
