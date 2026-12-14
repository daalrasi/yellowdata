# Tareas · BASE-010

## Fase 1 · Documentación y sector.json
- [x] T1 Revisar la regla 2 y la estructura en `project.md` según esta spec (R1, AC9) (asistente)
- [x] T2 Ampliar el esquema de `sector.json` con `stack` y `rag`, y validarlo en la CI (R1, AC1) (asistente)
- [x] T3 `sector.json` de seguros, agro y salud con su stack (AC1) (asistente)
- [x] T4 Prueba automática de que un sector no importa código de otro (R3, AC3) (asistente)

## Fase 2 · CI y Dependabot por sector
- [x] T5 Jobs de CI con filtro por rutas y auditoría de dependencias por sector (R2, AC2) (asistente)
- [x] T6 Dependabot por directorio y job que verifica que cada sector tenga su job (R2, AC2) (asistente)
- [x] T7 Revisar el resultado en dos PR de prueba (AC2) (responsable: Daniel) — daalrasi/yellowdata#143 (agro) y #144 (motor), 2026-12-14

## Fase 3 · Mover motor/ (decide Daniel)
- [ ] T8 Decidir si se hace la fase 3 y si cambia el nombre de la imagen en el Registry (responsable: Daniel)
- [ ] T9 `git mv motor sectores/seguros/motor` y ajustar Dockerfile, Makefile, deploy/ y documentación (AC8) (asistente)
- [ ] T10 Ajustar `ci.yml`, `.gitlab-ci.yml` y el espejo; publicar imagen de prueba en el Registry (AC8) (responsable: Daniel)
- [ ] T11 Probar «demo arriba» (BASE-005) con la nueva ruta en una máquina de prueba (AC8) (responsable: Daniel)

## Fase 4 · compartido/rag (cuando un segundo sector lo pida)
- [ ] T12 Formato de corpus común y casos de contrato (R11, AC6) (asistente)
- [ ] T13 BM25 en Python y en TS con la interfaz indexar, buscar y citar (R6, R9, AC6) (asistente)
- [ ] T14 Colecciones por sector y filtro de colecciones permitidas, con prueba de aislamiento (R7, R8, AC4) (asistente)
- [ ] T15 Arnés de evaluación por sector y regla de decisión de embeddings (R10, AC7) (asistente)
- [ ] T16 Confirmar precios vigentes antes de activar embeddings o base vectorial (responsable: Daniel)

## Cierre
- [ ] T17 Revisión de seguridad contra SEC-003, SEC-006, SEC-010 y SEC-012 (asistente)
- [ ] T18 Aprobación y commit de cada fase (responsable: Daniel)
