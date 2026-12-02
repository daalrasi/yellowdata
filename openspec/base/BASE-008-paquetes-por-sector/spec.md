# BASE-008 · Formato común de los paquetes por sector

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEG-001

## Problema
Solo seguros tiene un caso real; los demás sectores muestran simulaciones fijas. Para agregar sectores sin reescribir componentes, todos deben compartir un mismo formato de paquete.

## Requisitos
- **R1** Un sector es una carpeta `sectores/<id>/` con `sector.json`, corpus público y datos sintéticos (sin personas reales).
- **R2** `sector.json` sigue un esquema común validado: nombre, fuentes, intenciones, fragmentos fijados, escenarios y micro apps del sector.
- **R3** La página del caso en `apps/sitio` se arma desde el paquete: agregar un sector es agregar datos.
- **R4** El motor carga el paquete del sector al arrancar una demo en vivo (BASE-005).

## Criterios de aceptación
- **AC1** · Seguros funciona igual después de migrar al formato común.
- **AC2** · Un paquete inválido falla en la CI con un mensaje claro.
