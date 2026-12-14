# ERR-003 · Archivos del repo con permisos de solo lectura

> Severidad: **media** · Responsable: Daniel Silva · Origen: copia local del repo (BASE-001) · Lección: L-003

## Síntoma
Varios archivos versionados estaban con permisos 0444 (`package.json`, `package-lock.json`, `.gitignore`, `app/layout.tsx`, `app/globals.css`, `lib/demo-data.ts` y otros) y `npm` fallaba con EACCES al intentar reescribirlos.

## Impacto y severidad
Media: bloquea instalaciones y ediciones locales de forma confusa; no afecta producción.

## Causa raíz
Investigada (T1). Evidencia:
- Hay **75 archivos versionados** en modo 444, todos dentro de `apps/sitio/`; ninguno fuera.
- Los 75 tienen **exactamente la misma fecha de modificación** (2026-11-30 14:49:05), anterior al primer commit del repo (`d920a40`, 2026-12-01, «repo propio de Yellowdata»).
- El plan de BASE-001, paso 1, dice «Copiar el sitio a `apps/sitio/`».

Conclusión (causa probable, no demostrada al 100 %): el sitio se copió desde un origen con archivos de solo lectura (extracción de un archivo o imagen, o una copia que conserva modo y fecha, como `cp -p`, `rsync -a` o `tar x`). Git no versiona el bit de escritura del dueño, así que el problema quedó solo en esta copia de trabajo y no pasa al clonar el repo.

## Corrección
Devolver el permiso de escritura al dueño en los 75 archivos afectados (`chmod u+w`, sin tocar permisos de ejecución, grupo ni otros). El modo versionado no cambia (`git diff --summary` sin «mode change»).

## Control preventivo
Script `scripts/revisar-permisos.mjs` que lista los archivos versionados (`git ls-files`) sin permiso de escritura del dueño y falla si hay alguno; nota en `AGENTS.md` para correrlo. Git no versiona el bit de escritura, por eso el chequeo es **local o de pre-commit**, no de CI.
Prevención de proceso: al importar código de otro repo, usar `git clone` o `git archive`, o una copia que no conserve el modo, y correr el chequeo después.

## Lección portable
L-003: los archivos versionados deben ser escribibles.

## Seguridad
Sin riesgo directo. El script solo lee permisos; no cambia nada por sí mismo (el arreglo es un comando que el usuario decide). Un archivo de solo lectura tampoco debe ocultar cambios de secretos: gitleaks sigue corriendo en la CI (SEC-003).

## Criterios de aceptación
- **AC1** · `node scripts/revisar-permisos.mjs` sale con 0 en el repo actual.
- **AC2** · Con un archivo versionado puesto en 0444 (en un repo temporal de prueba), el script sale con código distinto de cero y lo lista (prueba automática).
- **AC3** · `AGENTS.md` menciona el chequeo y cómo arreglarlo.
- **AC4** · La causa raíz queda documentada en esta spec o se declara como no determinada con lo investigado.

## Origen
Aparece al correr `npm install` en `apps/sitio` (diciembre de 2026).
