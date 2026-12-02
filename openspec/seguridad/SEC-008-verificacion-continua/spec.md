# SEC-008 · Verificación continua de seguridad

> Story points: **3** · Responsable: Daniel Silva · Depende de: SEC-002, SEC-003, SEC-004, SEC-005, SEC-006

## Problema
Los controles se degradan con cada cambio si nadie los verifica. La CI debe impedir que algo inseguro llegue a `main`.

## Requisitos
- **R1** La CI corre en cada PR: pruebas de seguridad de cada spec, análisis estático (Semgrep o CodeQL), escaneo de secretos, auditoría de dependencias y escaneo de imágenes.
- **R2** Escaneo dinámico (OWASP ZAP baseline) contra el entorno de prueba antes de cada versión.
- **R3** Protección de ramas: `main` y `develop` solo por PR aprobado y con la CI en verde.
- **R4** Antes de abrir una plataforma a usuarios reales: revisión de seguridad completa contra ASVS nivel 2 y, si es posible, una prueba de penetración externa.
- **R5** `SECURITY.md` con canal de reporte responsable y `/.well-known/security.txt` en el sitio.
- **R6** Revisión trimestral: dependencias, accesos de personas y llaves activas; se revocan las que ya no se usan.

## Criterios de aceptación
- **AC1** · Un PR que introduce un secreto, una dependencia vulnerable crítica o falla una prueba de seguridad no se puede fusionar.
