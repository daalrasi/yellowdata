# Plan · SEC-003

La tarea T1 (gitleaks en la raíz) va antes del primer push. El resto se detalla al construir la primera app con usuarios reales (AGR-001 fase 1). Los requisitos de esta spec se aplican desde ya como criterios de aceptación de cada spec nueva (SEC-001).

## T5 · Acciones por SHA y checksum de gitleaks
1. En `.github/workflows/ci.yml`, cambiar cada `uses: <acción>@<etiqueta>` por el SHA de commit al que apunta hoy esa etiqueta, con la versión exacta en un comentario. No se sube de versión mayor en este cambio; eso queda para Dependabot (T3), que entiende el formato `@<sha> # vX.Y.Z` y actualiza SHA y comentario juntos.
2. En el job `secretos`, guardar el SHA256 del tarball de gitleaks en una variable junto a `VERSION` y correr `sha256sum -c` antes de `tar`. El valor se toma de `gitleaks_<versión>_checksums.txt` de la release y se contrasta con el digest que GitHub publica para el asset.
3. Validar el workflow con `actionlint`.

**Riesgo:** al subir la versión de gitleaks hay que cambiar `VERSION` y `SHA256` juntos; si no, el job falla (falla segura).
