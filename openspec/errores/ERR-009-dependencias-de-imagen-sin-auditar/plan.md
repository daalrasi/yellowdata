# Plan · ERR-009

1. **`pyproject.toml`.** Agregar el índice de PyTorch CPU como índice explícito y hacer que `torch` y `torchvision` usen ese índice desde `[tool.uv.sources]`. Si el extra `vision` lo necesita, limitarlo a Linux con marcadores. Verificar que en macOS (desarrollo) la resolución siga funcionando.
2. **Actualizar el lock.** Correr `uv lock` y subir `filelock` a ≥ 4.3.0, con `uv lock --upgrade-package filelock` si hace falta.
3. **`Dockerfile`.** Usar `uv sync --frozen --no-dev --extra vision` y quitar el `uv pip install`. Comparar el tamaño de la imagen antes y después.
4. **CI, job del motor.**
   - Auditar `uv export --frozen --no-dev --all-extras`.
   - Agregar un job `motor-imagen` que construye la imagen sin publicarla y la escanea con Trivy: binario con SHA256 verificado, igual que en `agro-imagen.yml`, con `--severity HIGH,CRITICAL --ignore-unfixed`.
   - Filtrar ese job por rutas (`motor/**`) para no gastar CI en cada cambio del sitio.
5. **`tests/test_despliegue.py`.** Agregar una prueba que falla si el `Dockerfile` contiene `pip install`.
6. **Demostrar AC3** en copias dentro del scratchpad.
7. **Lección L-009** en el catálogo.

## Decisiones abiertas
- Si `torch` CPU no se puede bloquear para Linux sin romper macOS, la alternativa es instalar desde un requirements bloqueado y con hashes, generado por `uv pip compile` y versionado. En ese caso ese archivo también se audita. Hay que documentar cuál se eligió.
- Fijar `python:3.13-slim` y `ghcr.io/astral-sh/uv:0.11` por digest (SEC-003 R9). Se hace si es barato; si no, queda como tarea aparte.

## Decisiones tomadas
- **Se bloqueó torch CPU en el lock** (no hizo falta el requirements con hashes). `pyproject.toml` declara el índice `pytorch-cpu` (`explicit = true`) y `[tool.uv.sources]` manda `torch` y `torchvision` a ese índice solo con `sys_platform == 'linux'`; macOS sigue con PyPI. Para que `sources` aplique, `torch` y `torchvision` son ahora dependencias directas del extra `vision` (uv no aplica `sources` a dependencias transitivas).
- `uv lock` quitó del lock 19 paquetes de GPU (`nvidia-*` con librerías CUDA y `triton`; queda solo `nvidia-ml-py`, Python puro) y dejó `torch 2.15.0+cpu` y `torchvision 0.29.2+cpu` con ruedas `x86_64` y `aarch64`. `filelock` subió de 4.2.4 a 4.4.1.
- `Dockerfile`: `uv sync --frozen --no-dev --extra vision` en las dos llamadas; sin `uv pip install`.
- El primer escaneo con Trivy de la imagen ya sin `pip install` dio 14 hallazgos HIGH con corrección: `libc6` y `libc-bin` (CVE-2026-136270), `libssl3t64`, `openssl` y `openssl-provider-legacy` (CVE-2026-107494 y CVE-2026-124709), `libzstd1` (CVE-2026-124851), y `msgpack`, `urllib3` y `setuptools`, que son librerías empaquetadas dentro de `pip` de la imagen base. Corrección en la etapa runtime: `apt-get upgrade` (parches de Debian) y desinstalar `pip` de la imagen final. Con eso Trivy da 0 hallazgos.
- Dependabot `docker` para `/motor`.
- **Revisión de seguridad (T6).**
  - Imágenes base fijadas por digest del índice multi-arch: `python:3.13-slim@sha256:168d3a5d...` (builder y runtime) y `ghcr.io/astral-sh/uv:0.13.1@sha256:4a1f3666...`, la misma versión de uv que `setup-uv` en `ci.yml`. Una prueba exige digest en cada imagen del Dockerfile.
  - La etapa runtime borra `pip` con `rm -rf` (no con `python -m pip uninstall`) para que la prueba pueda prohibir `python -m pip` sin excepciones.
  - **Auditoría.** Se audita `--extra vision`, que es lo que entra a la imagen (el extra `mlflow` no va). `pip-audit` omite en silencio `torch==X+cpu` («Dependency not found on PyPI», probado con una versión vieja sembrada; `--strict` lo convierte en error, así que no sirve). La CI le quita el sufijo `+cpu` con `sed` y audita la versión base. Trivy queda como red de seguridad.
  - **`filelock`.** Fijado en 4.3.3 (publicada el 2026-12-04, con más de 5 días de espera) con `uv lock --upgrade-package filelock==4.3.3`. Tiene los CVE corregidos.
  - **Tubería de producción.** La imagen que se despliega la construye GitLab (`.gitlab-ci.yml`, job `motor`, `docker build --pull` sobre `motor/`) con el mismo `motor/Dockerfile`. Hay dos controles:
    - `motor-imagen.yml` en GitHub construye ese mismo Dockerfile en cada PR que toca `motor/` y cada lunes (cron).
    - El job `motor` de GitLab escanea con Trivy la misma imagen que publica, antes del `docker push`. Si hay vulnerabilidades HIGH o CRITICAL con corrección, el job falla y no publica nada.
  - **Endurecimiento del escaneo de GitLab.**
    - Las variables de pipeline o de proyecto ganan sobre las del YAML, así que la versión (0.77.0) y el SHA256 de Trivy van como literales en el `script` propio del job `motor`, sin variables como `ESCANEAR_IMAGEN`, `TRIVY_VERSION` o `TRIVY_SHA256` que alguien pudiera apagar o cambiar. El job `sitio` sigue con el `script` de `.imagen`, sin escaneo.
    - `image` y `services` del ejecutor van por digest del índice multi-arch: `docker:28@sha256:2a232a42256f70d78e3cc5d2b5d6b3276710a0de0596c145f627ecfae90282ac` (Docker 28.5.2) y `docker:28-dind@sha256:2a232a42...` (mismo digest de índice). Dependabot no lee `.gitlab-ci.yml`: hay que actualizarlos a mano (`docker buildx imagetools inspect docker:28`) o con Renovate si Daniel lo adopta.
    - `wget -T 60`, con comentario: el checksum cubre la integridad aunque busybox siga una redirección.
    - Prueba: `test_gitlab_escanea_la_imagen_del_motor_antes_de_publicarla_sin_depender_de_variables` lee `.gitlab-ci.yml` y falla si falta `trivy image ... --exit-code 1` antes del primer `docker push`, si el SHA256 no tiene 64 hex o no coincide con `motor-imagen.yml`, si la versión no coincide, si el escaneo depende de una variable o condicional, o si `image` o `services` no van por digest. `test_detecta_un_escaneo_de_gitlab_debilitado` aplica 9 debilitamientos a una copia en memoria y exige que cada uno se detecte. Demostración en una copia del scratchpad con la línea de `trivy image` quitada: `1 failed, 49 passed` (falla con «falta `trivy image ... --exit-code 1` antes del primer docker push»).
  - **Prueba local en `docker:28` (linux/amd64, por digest).** Con los literales del `script`: `wget -T 60` descarga, `sha256sum -c` da OK, `tar` extrae y `trivy --version` da 0.77.0. Con un checksum alterado, `sha256sum -c` falla (código 1). El escaneo completo dentro de GitLab (Trivy contra el daemon del servicio dind con TLS) solo se puede verificar en el primer pipeline.
  - **Riesgo aceptado.** La imagen ya publicada en GitLab no se reescanea ahí: lo cubre el cron semanal de GitHub (`motor-imagen.yml`), que reconstruye el mismo Dockerfile.
  - **Tarea de Daniel.** En el proyecto de GitLab, poner `ci_pipeline_variables_minimum_override_role` en `maintainer` o `no_one_allowed`, para que nadie con rol bajo pueda inyectar variables de pipeline.
  - El job `sitio` no se escanea por ahora: esa imagen no se despliega (el sitio vive en cPanel y agro tiene su propia imagen escaneada en `agro-imagen.yml`).
  - `motor-imagen.yml`: `persist-credentials: false`, `timeout-minutes: 30`, `ubuntu-24.04`, `schedule` semanal y prueba de humo (`import torch, torchvision, ultralytics, cv2` con `torch.cuda.is_available()` falso y sin pip). El SHA256 de Trivy 0.77.0 se verificó contra `trivy_0.77.0_checksums.txt` de la release oficial: `c9504e6f...cd9a6` es correcto, igual que en `agro-imagen.yml`.

## Evidencia de AC3 (copias en el scratchpad de la sesión)
- **(a) Prueba de despliegue.** Es automática: `test_detecta_instalaciones_fuera_del_lock` está parametrizada con 15 ejemplos malos (`uv pip install` con el `--torch-backend cpu` original, `pip install`, `pip3`, `pip --opts install`, `python -m pip`, `uv add`, `uv tool install`, `uvx`, `--with`, `curl | sh`, `wget | bash`, y continuaciones con `\`) y `test_no_marca_como_instalacion_externa_lo_que_sale_del_lock` con ejemplos buenos (incluye `uv sync` con `--frozen` en la línea siguiente). `test_el_dockerfile_no_instala_nada_fuera_del_lock` aplica la misma función al `Dockerfile` real. La demostración manual inicial (copia con `RUN uv pip install ...` agregado) también falló como se esperaba.
- **(b) Auditoría con extras.** Lock sembrado con `uv lock -P filelock==4.2.4`, exportado con `--all-extras` (la CI ahora usa `--extra vision`, que sigue incluyendo `filelock`): `pip-audit@2.10.1 --disable-pip --no-deps` termina con código 1 y lista 12 vulnerabilidades de `filelock 4.2.4` (CVE-2026-144338, CVE-2026-144381, CVE-2026-144388 y otras, corregidas en 4.3.0). Con el lock real (`filelock 4.3.3`) dice «No known vulnerabilities found».
- **Imagen (arm64 en Docker Desktop).** Antes 2.27 GB, después 2.3 GB (incluye `apt-get upgrade`). En x86_64 el ahorro real está en el lock: ya no baja los paquetes `nvidia-*`. `import ultralytics, torch` funciona con `torch 2.15.0+cpu` y `torch.cuda.is_available() == False`. No hay librerías `nvidia` en la imagen (solo `nvidia-ml-py`, un enlace en Python puro que pide ultralytics).
