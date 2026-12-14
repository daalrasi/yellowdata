# Plan · ERR-002

1. Regenerar el lock y confirmar las plataformas esperadas (darwin arm64/x64, linux x64/arm64, win32 x64 según lo que declare `@rolldown/binding-*`).
2. Escribir `apps/sitio/scripts/revisar-lockfile.mjs` (junto a los demás scripts y a Vitest; la CI corre en `apps/sitio`): recorre todos los paquetes del lock, toma sus `optionalDependencies` con token de plataforma en el nombre y comprueba que exista `node_modules/<binario>`; sale con 1 y lista lo que falta, con 2 si el lock es ilegible, supera 20 MB o es malformado.
3. Prueba (Vitest o `node --test`) con dos lock de ejemplo mínimos en un directorio de fixtures.
4. Agregar el paso a `.github/workflows/ci.yml` antes de `npm ci`.
5. Documentar en `apps/sitio/README.md` cómo regenerar el lock.

## Decisiones
- Chequeo propio y simple en vez de una dependencia: es una sola regla, genérica por plataforma y no solo para rolldown.
- Falla en cerrado: `{}`, `null`, lockfileVersion 1 sin `packages`, sin raíz `""` o sin entradas `node_modules/` dan código 2, nunca 0.
- Si npm corrige el bug, el script se puede retirar; queda anotado en su cabecera.

## Riesgos
- La lista de tokens de plataforma cambia con el tiempo: está en una constante comentada (`PLATAFORMA`).
- Limitación: no detecta opcionales cuyo nombre no tenga el token de plataforma.

## Hallazgos de T6
- **Falla en abierto (media, SEC-003):** un lock vacío o malformado salía con código 0. Corregido: código 2 si `packages` no es objeto, falta la raíz `""` o no hay entradas `node_modules/`; pruebas con `{}`, `{"packages":{}}`, `null`, lockfileVersion 1 sin `packages` y otros.
- **Symlink (baja):** la detección de «se ejecuta como comando» comparaba rutas sin resolver. Ahora compara `realpathSync`; prueba con un symlink en un directorio temporal.
- **Tamaño y rendimiento (baja):** tope de 20 MB con `statSync` (código 2, probado con un tope interno reducido) y búsqueda con `Set` en vez de recorrer las claves por cada binario.
- **Error de proceso, lint inestable:** `npm run lint` a veces reportaba miles de problemas porque leía artefactos generados por las e2e (`playwright-report/`, `test-results/`) que `eslint.config.mjs` no ignoraba. Corregido agregando `playwright-report/**`, `test-results/**` y `coverage/**` a `globalIgnores`; verificado corriendo `npm run test:e2e` y después `npm run lint` (limpio con esas carpetas presentes).
