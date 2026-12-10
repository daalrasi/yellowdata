"""Build, Registry y deploy al Droplet (SPEC-075): la configuración es coherente y sin secretos.

Cada prueba sigue Arrange / Act / Assert y solo lee archivos del repositorio (sin red ni Docker).
"""

from pathlib import Path

import yaml

RAIZ = Path(__file__).resolve().parents[1]
DEPLOY = RAIZ / "deploy"


def _yaml(ruta: Path) -> dict:
    return yaml.safe_load(ruta.read_text(encoding="utf-8"))


def test_solo_caddy_publica_puertos_y_la_api_tiene_su_env_fuera_del_repo():
    # Arrange
    compose = _yaml(DEPLOY / "docker-compose.prod.yml")["services"]

    def expuesto(servicio: dict) -> bool:
        """True si publica algún puerto fuera de loopback (internet)."""
        return any(
            not str(puerto).split(":")[0].startswith("127.0.0.1") for puerto in servicio.get("ports", [])
        )

    # Act
    con_puertos = {nombre for nombre, servicio in compose.items() if expuesto(servicio)}
    # Assert
    assert con_puertos == {"caddy"}
    assert {"80:80", "443:443"} <= set(compose["caddy"]["ports"])
    # La API se publica solo en loopback para el MCP (SPEC-078); no se expone a internet.
    assert compose["api"]["ports"] == ["127.0.0.1:8000:8000"]
    assert compose["api"]["env_file"] == ["app.env"]
    assert compose["caddy"]["depends_on"]["api"]["condition"] == "service_healthy"


def test_caddy_enruta_el_frontend_y_la_api_con_https():
    # Arrange / Act
    caddy = (DEPLOY / "Caddyfile").read_text(encoding="utf-8")
    # Assert
    assert "{$DOMINIO} {" in caddy and "api.{$DOMINIO} {" in caddy
    assert "reverse_proxy frontend:80" in caddy and "reverse_proxy api:8000" in caddy
    assert "Strict-Transport-Security" in caddy


def test_caddy_no_expone_el_mcp_por_la_url_publica():
    # Arrange / Act
    caddy = (DEPLOY / "Caddyfile").read_text(encoding="utf-8")
    # Assert: el MCP propio es solo loopback (SPEC-078), así que la ruta pública lo bloquea.
    assert "@mcp path /mcp" in caddy
    assert "respond @mcp 404" in caddy


def test_el_script_de_despliegue_espera_healthy_y_cierra_la_sesion_del_registry():
    # Arrange / Act
    script = (DEPLOY / "desplegar.sh").read_text(encoding="utf-8")
    # Assert
    assert "set -eu" in script
    assert "--password-stdin" in script and "docker logout" in script
    assert "Health.Status" in script and "healthy" in script
    assert "--force-recreate caddy" in script and "sha256sum Caddyfile" in script


def test_el_servidor_queda_con_firewall_usuario_sin_root_y_ssh_solo_con_llave():
    # Arrange / Act
    script = (DEPLOY / "preparar-servidor.sh").read_text(encoding="utf-8")
    # Assert
    for regla in ("ufw allow OpenSSH", "ufw allow 80/tcp", "ufw allow 443/tcp", "ufw --force enable"):
        assert regla in script, regla
    assert "adduser --disabled-password" in script and "usermod -aG docker deploy" in script
    assert "PasswordAuthentication no" in script


def test_ningun_archivo_de_despliegue_trae_secretos():
    # Arrange: incluye los subdirectorios de deploy/ (p. ej. openclaw/, SPEC-077)
    archivos = [ruta for ruta in DEPLOY.rglob("*") if ruta.is_file()]
    plantillas = sorted(DEPLOY.rglob("*.env.example"))
    # Act / Assert
    assert not list(DEPLOY.rglob("*.env")), "los .env de despliegue viven solo en el servidor"
    for archivo in archivos:
        texto = archivo.read_text(encoding="utf-8")
        assert "PRIVATE KEY" not in texto and "sk-ant-" not in texto, archivo.name
    assert plantillas, "debe haber al menos una plantilla .env.example"
    for plantilla in plantillas:
        for linea in plantilla.read_text(encoding="utf-8").splitlines():
            if linea.split("=")[0].endswith(("_KEY", "_TOKEN")):
                assert linea.endswith("="), f"{plantilla.name}: {linea}"


def test_yellowdata_es_el_sitio_publico_y_llama_a_la_api_por_la_red_interna():
    # Arrange
    compose = _yaml(DEPLOY / "docker-compose.prod.yml")["services"]
    caddy = (DEPLOY / "Caddyfile").read_text(encoding="utf-8")
    # Act
    yellowdata = compose["yellowdata"]
    # Assert
    assert yellowdata["image"].endswith("registry.gitlab.com/daalrasi/yellowdata:latest}")
    assert yellowdata["environment"]["ASSISTANT_API_URL"] == "http://api:8000"
    assert "ports" not in yellowdata
    assert "app.{$DOMINIO} {" in caddy and "reverse_proxy yellowdata:3000" in caddy
    assert "https://app." in compose["api"]["environment"]["FRONTEND_ORIGINS"]


def test_la_imagen_trae_yolo_con_pytorch_de_cpu_y_las_librerias_de_opencv():
    # Arrange / Act
    dockerfile = (RAIZ / "Dockerfile").read_text(encoding="utf-8")
    # Assert: sin esto, POST /fotos responde 503 en producción (SPEC-081)
    assert "--torch-backend cpu" in dockerfile and "ultralytics==" in dockerfile
    assert "libgl1" in dockerfile and "libglib2.0-0" in dockerfile
    assert "--extra voyage" not in dockerfile  # producción usa BM25 (ERR-006): sin embeddings de terceros
    sincronizado = dockerfile.index("RUN uv sync --frozen --no-dev\n\n# Visión")
    assert sincronizado < dockerfile.index("--torch-backend cpu")
