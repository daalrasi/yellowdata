# Plan · BASE-003

1. **Modo local** (hecho): `lib/local/busqueda.ts` (BM25), `lib/local/motor.ts` (intención, fragmentos fijados, respuesta extractiva), `lib/en-vivo.ts` (detección por `/health`). Rutas `chat`, `skills`, `acceso`, `historial` y `perfil` usan la detección.
2. **Paquete** (hecho): `npm run cpanel` = build standalone + `scripts/empaquetar-cpanel.mjs` → `apps/sitio/cpanel/`. El nombre viene del primer destino; sirve igual para la Web App de Hostinger.
3. **DNS (Daniel, ya):** en Colombia Hosting → Administrar nombre de dominio, dejar solo `ns1.dns-parking.com` y `ns2.dns-parking.com`. Quitar `ns3` y `ns4.colombiahosting.com`. Así el sitio de hoy carga para todos mientras se publica el nuevo.
4. **Prueba del paquete (asistente).** Comprobar que el paquete arranca con Node 22 solo con `node server.js`, sin `npm install`, y con `PORT` y `HOSTNAME` del entorno. Así lo ejecuta la Web App. Agregar una prueba automática que lo verifique, que el paquete no lleve `.env` y que exista `server.js`.
5. **Web App en Hostinger (Daniel, con guía):**
   1. Sitios web → Añadir sitio web → **Web App** → subir el `.zip` de `apps/sitio/cpanel/`.
   2. Node.js 22.x, sin comando de compilación (va compilado) y archivo de entrada `server.js`.
   3. Primero en el dominio temporal que da Hostinger, para verificar AC1, AC3 y AC4 sin tocar el sitio de hoy.
   4. Luego asignar `yellowdata.com.co` a la Web App. Guardar antes una copia del sitio de Website Builder.
6. **Verificación.** AC1–AC4 en incógnito y DNS desde tres resolutores.

## Riesgos
- **Hostinger exige compilar en el servidor.** Si no acepta el paquete ya compilado, se sube el código con un comando de compilación. Hay que vigilar la memoria y quitar del paquete todo lo que no sea del sitio.
- **El reemplazo borra el sitio de Website Builder.** Se guarda una copia, o capturas y textos, antes del paso 5.4.
- **Renovación del 2026-12-25.** Se deja renovar: Hostinger es el destino.
- **Colombia Hosting (después de publicar).** Pedir a soporte que el dominio principal del cPanel pase a `vikmaq.com.co` antes de bajar el plan; si no, VikMaq puede quedar fuera. Antes, copia de seguridad del cPanel y revisión de **Email Accounts**.
