# Tareas · BASE-003

- [x] T1 Modo local del chat con BM25 y detección automática en vivo/local (asistente)
- [x] T2 `npm run cpanel` y guía en el README de `apps/sitio/` (asistente)
- [x] T3 Probado: build, chat local y paquete standalone con la API apagada (asistente)
- [x] T4 Confirmar Node.js en el hosting: Hostinger Business admite 18, 20, 22 y 24 (Daniel, 2026-12-14)
- [x] T5 Confirmar desde dónde se sirve hoy el dominio: Hostinger Website Builder, con DNS mezclados (asistente, 2026-12-14)
- [x] T6 Dejar solo los DNS de Hostinger en Colombia Hosting (Daniel, 2026-12-16: el registro ya muestra solo ns1 y ns2.dns-parking.com)
- [x] T7 Prueba automática del paquete: `node server.js` con Node 22, sin `.env` (asistente)
- [x] T8 Crear la Web App en el dominio temporal y subir el paquete (Daniel, 2026-12-14: responde en `favored-lemonchiffon-cheetah-68.hostingersite.com`)
- [ ] T9 Copia del sitio de Website Builder y paso de `yellowdata.com.co` a la Web App, después de BASE-011 (Daniel)
- [ ] T10 Verificar AC1–AC4 y, con `curl -sI https://yellowdata.com.co/`, que las cabeceras de T12 lleguen sin duplicados ni faltantes a través de la CDN de Hostinger (Daniel y asistente)
- [x] T11 Guía de despliegue del README: de cPanel a Hostinger Web App (asistente)
- [x] T12 Cabeceras de seguridad en el sitio público (SEC-005 R2: HSTS, nosniff, Referrer-Policy, frame-ancestors) y sin `x-powered-by`; la CSP con nonce queda para BASE-011 (asistente)
