# Plan · BASE-003

1. **Modo local** (hecho): `lib/local/busqueda.ts` (BM25), `lib/local/motor.ts` (intención, fragmentos fijados, respuesta extractiva), `lib/en-vivo.ts` (detección por `/health`). Rutas `chat`, `skills`, `acceso`, `historial` y `perfil` usan la detección.
2. **Paquete** (hecho): `npm run cpanel` = build standalone + `scripts/empaquetar-cpanel.mjs` → `apps/sitio/cpanel/`.
3. **Hosting (Daniel):**
   1. Confirmar que cPanel tiene **Setup Node.js App** (sección Software).
   2. Confirmar desde dónde se sirve hoy `yellowdata.com.co` (`nslookup yellowdata.com.co` contra la IP del hosting).
   3. Subir `apps/sitio/cpanel/` a `~/yellowdata-app` por SFTP.
   4. Create Application: root `yellowdata-app`, URL `yellowdata.com.co`, startup `server.js`, Node 22 (o la mayor disponible) → Start.
4. **Verificación.** AC1–AC3 en incógnito.

## Riesgo
Si el plan no tiene Node.js: exportar el sitio estático (sin rutas de API) o mover el sitio a otro hosting. Se decide al confirmar el paso 3.1.
