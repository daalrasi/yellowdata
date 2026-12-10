# Plan · ERR-001

1. Subir `next` y `eslint-config-next` en `apps/sitio/package.json` a 16.5.0 (o último parche 16.x) y regenerar el lock (ver ERR-002 para verificar los binarios de rolldown).
2. Correr `npm audit --omit=dev` y confirmar que no quedan altos ni críticos; revisar notas de versión de `next` por cambios incompatibles.
3. Correr lint, `tsc`, `npm test`, `npm run test:e2e` y `npm run build`.
4. Agregar a `.github/workflows/ci.yml` (job `sitio`) el paso `npm audit --omit=dev --audit-level=high`, con las acciones siguiendo fijadas por SHA.
5. Crear `.github/dependabot.yml`: npm en `/apps/sitio`, pip o uv en `/motor`, github-actions en `/`; semanal.
6. Probar que el control falla (rama de prueba con versión vulnerable) y borrar la rama.

## Decisiones
- `--audit-level=high` y `--omit=dev`: solo lo que llega a producción y lo grave bloquea; lo demás se ve en Dependabot.
- Se prefiere subir la versión a usar `overrides`, que se reserva para dependencias transitivas sin parche.

## Riesgos
- Cambios incompatibles entre 16.2 y 16.5: se cubren con la batería de pruebas.
- Ruido de Dependabot: agrupar por ecosistema.

## Evidencia AC4
El control falla con la versión vulnerable. Se hizo sin rama ni push: en una carpeta temporal (fuera del repo) con el `package.json` y el `package-lock.json` de `HEAD` (con `next` 16.2.10):

```
npm audit --omit=dev --audit-level=high
```

Salida resumida:

```
next  (crítica: GHSA-6gpp-xcg3-4w24, bypass de middleware/proxy; además RCE y SSRF)
postcss  <=8.5.22  (alta)  -> node_modules/next/node_modules/postcss
sharp  <=0.35.5-rc.1  (alta)  -> node_modules/sharp
fix available via `npm audit --force` -> next@16.5.0
3 vulnerabilities (2 high, 1 critical)
EXIT 1
```

Código de salida distinto de 0, así que el paso del job `sitio` falla la CI. Con `next` 16.5.0 el mismo comando termina con `found 0 vulnerabilities` y código 0 (AC1). La carpeta temporal se borró.
