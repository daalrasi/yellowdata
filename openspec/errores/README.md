# Errores (ERR-NNN)

Cada error que se encuentra en el proyecto (vulnerabilidad, fallo de CI o de build, bug visual, problema de proceso) se registra como una spec `ERR-NNN-nombre/` con `spec.md`, `plan.md` y `tasks.md`.

Reglas:
- La spec describe síntoma, impacto, causa raíz, corrección y **control preventivo automático** (prueba, chequeo de CI, regla de lint o regla en un agente o skill). Sin control no se cierra.
- Cada ERR enlaza a una lección portable del catálogo de la skill global `registrar-error` (`~/.claude/skills/registrar-error/lecciones.md`) y a la spec de origen.
- Se crean con la skill `registrar-error`. Los estados de tarea son los de `project.md`.

| ID | Error | Severidad |
|---|---|---|
| ERR-001 | [next vulnerable](ERR-001-next-vulnerable/spec.md) | Crítica |
| ERR-002 | [lockfile sin binarios](ERR-002-lockfile-sin-binarios/spec.md) | Media |
| ERR-003 | [archivos de solo lectura](ERR-003-archivos-solo-lectura/spec.md) | Media |
| ERR-004 | [cifras truncadas en celular](ERR-004-cifras-truncadas-celular/spec.md) | Baja |
| ERR-005 | [demo aislada del sitio](ERR-005-demo-aislada-del-sitio/spec.md) | Media |
| ERR-006 | [dependencias vulnerables del motor](ERR-006-motor-dependencias-vulnerables/spec.md) | Alta |
| ERR-007 | [fuga de detalles en errores de la API](ERR-007-fuga-de-detalles-en-errores-api/spec.md) | Media |
| ERR-008 | [script de servidor ejecutado en local](ERR-008-script-de-servidor-ejecutado-en-local/spec.md) | Alta |
| ERR-009 | [dependencias de la imagen del motor sin auditar](ERR-009-dependencias-de-imagen-sin-auditar/spec.md) | Alta |
| ERR-010 | [`orjson` vulnerable y sin versión corregida](ERR-010-orjson-vulnerable-sin-correccion/spec.md) | Alta |
| ERR-011 | [`npm` vulnerable dentro de la imagen del sitio](ERR-011-npm-vulnerable-en-imagen-del-sitio/spec.md) | Media |
