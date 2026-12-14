# Plan · ERR-003

1. Investigar el origen: fechas y propietario de los archivos, historial de copias, herramientas usadas para traer el código. Anotar la conclusión en la spec.
2. Devolver permisos de escritura a los archivos afectados.
3. Escribir `scripts/revisar-permisos.mjs`: `git ls-files`, `fs.statSync`, lista los que no tienen el bit 0200; código de salida 1 si hay alguno y sugiere `chmod u+w <archivo>`.
4. Prueba con un repo temporal creado en el test (nunca sobre el repo real).
5. Nota en `AGENTS.md` y, si Daniel quiere, gancho de pre-commit opcional (fuera de la CI).

## Origen (T1)
75 archivos en modo 444, todos en `apps/sitio/`, con la misma fecha de modificación (2026-11-30 14:49:05), anterior al primer commit (`d920a40`, 2026-12-01). Coincide con BASE-001 paso 1 («Copiar el sitio a `apps/sitio/`»): copia desde un origen de solo lectura o con `cp -p`, `rsync -a` o `tar x`. Prevención de proceso: al importar código de otro repo, usar `git clone`/`git archive` o una copia sin conservar el modo, y correr `node scripts/revisar-permisos.mjs` después.

## Cómo correr
- Chequeo: `node scripts/revisar-permisos.mjs` (0 = OK, 1 = hay archivos de solo lectura, 2 = fuera de un repo git).
- Pruebas: `node --test scripts/revisar-permisos.test.mjs` (en la raíz no hay `package.json`; `node --test scripts/` falla en Node 24 porque trata la carpeta como módulo).

## Pre-commit opcional (lo decide Daniel, T7)
Existe `.githooks/pre-commit` (ejecuta el script). No está activo. Para activarlo: `git config core.hooksPath .githooks`; para desactivarlo: `git config --unset core.hooksPath`. El archivo está en disco con modo `-rwxr-xr-x`, así que `git add` lo registrará como 100755; verifícalo con `git ls-files -s .githooks/pre-commit` antes del commit (debe decir 100755). El hook revisa todo el repo (no solo lo que está en staging) y se salta con `git commit --no-verify`, así que es una ayuda local, no un control obligatorio. Un cambio de `core.hooksPath` afecta a todos los hooks del repo local; no corre en la CI.

## Decisiones
- Script en Node (el proyecto ya lo usa en `scripts/`) en vez de un one-liner de shell: es portable y se puede probar.
- El script usa `lstat` y omite symlinks (su modo no cuenta), imprime los nombres con `JSON.stringify` y, con una carpeta como argumento, revisa el repo completo (`git rev-parse --show-toplevel`).
- No arreglar automáticamente: el script solo informa.

## Riesgos
- Si la causa es una herramienta externa, puede volver: el chequeo la detecta antes del commit.
