# ERR-001 · Next.js con vulnerabilidades conocidas

> Severidad: **crítica** · Responsable: Daniel Silva · Origen: `apps/sitio` (BASE-003, AGR-002) · Relacionada con SEC-003 y SEC-008 · Lección: L-001

## Síntoma
`npm install` en `apps/sitio` reporta 3 vulnerabilidades (1 crítica, 2 altas). `next` 16.2.10 trae GHSA-6gpp-xcg3-4w24 (bypass de middleware/proxy), varias ejecuciones remotas de código, SSRF y otras. `postcss` ≤ 8.5.22 y `sharp` ≤ 0.35.5-rc.1 llegan como dependencias de `next`. `npm audit fix --force` propone `next@16.5.0`.

## Impacto y severidad
Crítica: el sitio está en producción y un bypass de middleware o una RCE en el framework expone el servidor y cualquier ruta protegida futura (SEC-002). Afecta a todas las apps que usen `apps/sitio`.

## Causa raíz
1. La versión de `next` está fijada exacta y nadie recibe aviso de parches.
2. No hay alertas automáticas de dependencias.
3. La CI no corre `npm audit`, así que nada falla cuando aparece una vulnerabilidad.

## Corrección
Subir `next` y `eslint-config-next` a 16.5.0 (o al último parche estable de 16.x) y verificar lint, tsc, test, test:e2e y build. Si alguna dependencia transitiva sigue marcada, evaluar `overrides` documentados.

## Control preventivo
- Paso de CI `npm audit --omit=dev --audit-level=high` que falla el job `sitio`.
- `.github/dependabot.yml` semanal para npm (`apps/sitio`), pip/uv (`motor`) y github-actions.

## Lección portable
L-001: las dependencias se vigilan y se auditan en la CI.

## Seguridad
Toca la cadena de suministro (SEC-003) y la verificación continua (SEC-008). El control es en sí mismo de seguridad; las acciones de CI siguen fijadas por SHA (SEC-003) y Dependabot no recibe secretos.

## Criterios de aceptación
- **AC1** · `npm audit --omit=dev --audit-level=high` en `apps/sitio` termina sin hallazgos altos ni críticos.
- **AC2** · lint, `tsc`, `npm test`, `npm run test:e2e` y `npm run build` en verde con la versión nueva.
- **AC3** · `.github/dependabot.yml` existe con los tres ecosistemas (npm, pip/uv, github-actions) y frecuencia semanal.
- **AC4** · Demostración de que el control falla: en una rama de prueba, fijar una versión vulnerable conocida hace fallar el paso de audit en la CI.

## Origen
Aparece al ejecutar `npm install` en `apps/sitio` (diciembre de 2026), con `next` 16.2.10.
