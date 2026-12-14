# ERR-009 · Dependencias de la imagen del motor sin auditar

> Severidad: alta · Responsable: Daniel Silva · Origen: ERR-001 y ERR-006 (auditoría de dependencias), SPEC-081 (visión en el `Dockerfile`)

## Síntoma
- El `Dockerfile` del motor instala `ultralytics==8.4.216` con `uv pip install --torch-backend cpu`, después de `uv sync` y fuera del lockfile. Eso arrastra `torch`, `torchvision`, `filelock` y otras dependencias que se resuelven en el momento del build.
- La auditoría de la CI (`uv export --frozen --no-dev` + `pip-audit`) no incluye el extra `vision` ni lo que se instala fuera del lock.
- El 2026-12-09, `filelock` 4.2.4, que llega por `torch`, tenía tres CVE corregidos en 4.3.0 (CVE-2026-144338, CVE-2026-144381 y CVE-2026-144388). La CI no los veía.

## Impacto y severidad
- La imagen de producción puede llevar dependencias vulnerables con la CI en verde. Esto anula en parte el control de ERR-001 y ERR-006.
- El build no es reproducible: dos builds del mismo commit pueden traer versiones distintas de `torch` y sus dependencias.
- Es alta porque afecta a la cadena de suministro de una imagen que corre en un servidor expuesto (SEC-003, SEC-009).

## Causa raíz
- La variante CPU de `torch` no está en el lockfile. Para evitar las librerías de GPU (varios GB) se instaló a mano en el `Dockerfile`.
- La auditoría revisa el lockfile y no la imagen, así que todo lo que entra a la imagen por fuera del lock queda sin auditar.

## Corrección
- Llevar la variante CPU de `torch` y `torchvision` al lockfile con un índice explícito de PyTorch CPU en `pyproject.toml` (`[[tool.uv.index]]` con `explicit = true` y `[tool.uv.sources]`). El `Dockerfile` usa `uv sync --frozen --no-dev --extra vision`, sin `uv pip install`.
- Subir `filelock` a una versión sin vulnerabilidades conocidas (≥ 4.3.0).

## Control preventivo
- **Auditoría del lock con extras.** La CI audita `uv export --frozen --no-dev --all-extras` (o al menos `--extra vision`).
- **Escaneo de la imagen construida.** Un job de la CI construye la imagen del motor y la escanea con Trivy (binario con SHA256 verificado, igual que en `agro-imagen.yml`). Falla con vulnerabilidades HIGH o CRITICAL que tengan corrección. Esto atrapa cualquier dependencia que entre a la imagen por fuera del lock, también paquetes del sistema.
- **Prueba de que nada se instala fuera del lock.** `tests/test_despliegue.py` falla si el `Dockerfile` contiene `uv pip install` o `pip install`.

## Lección portable
L-009 · Se audita lo que se despliega: la imagen construida, no solo el lockfile, y nada se instala fuera del lock.

## Seguridad
- **Cadena de suministro (SEC-003).** Hoy se instalan dependencias sin bloquear y sin auditar.
- **Servidor expuesto (SEC-009).** Ninguno de los controles nuevos maneja secretos ni datos.

## Criterios de aceptación
- **AC1** · `torch` CPU y `ultralytics` están en `uv.lock`. El `Dockerfile` no usa `pip install`. `filelock` está en una versión ≥ 4.3.0.
- **AC2** · La CI audita el lock con extras y escanea la imagen del motor con Trivy. Los dos corren en cada PR que toca `motor/`.
- **AC3** · Demostración de que el control falla:
  - la prueba de despliegue falla si se reintroduce un `uv pip install` en una copia del `Dockerfile`;
  - la auditoría con extras falla con un lock sembrado con `filelock==4.2.4`.
- **AC4** · ruff, format, pytest con cobertura ≥ 85 % y el build de la imagen en verde. La imagen sigue siendo CPU y no crece de forma importante (se reporta el tamaño antes y después).

## Origen
El 2026-12-09 Daniel pegó un `pip-audit` hecho sobre otro entorno. Al compararlo con el lockfile, el líder encontró que la imagen instala `ultralytics` y `torch` fuera del lock y que `filelock` 4.2.4 no aparecía en la auditoría de la CI.
