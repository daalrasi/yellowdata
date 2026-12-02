# BASE-003 · Sitio en cPanel en modo local

> Story points: **3** · Responsable: Daniel Silva · Depende de: BASE-001

## Problema
El sitio corría junto al motor en el Droplet de la demo. Debe vivir de forma permanente y barata en el hosting cPanel de Colombia Hosting (ya pagado), sin depender de que el motor esté encendido.

## Requisitos
- **R1** Sin `ASSISTANT_API_URL`, o si su `/health` no responde, el chat DEBE responder en **modo local**: BM25 sobre `apps/sitio/data/sectores/seguros/corpus.json`, sin LLM y sin costo.
- **R2** El sitio detecta solo el modo (caché de 60 s) y, si la API se cae a mitad de una conversación, sigue en modo local sin error.
- **R3** Ninguna variable es obligatoria en cPanel.
- **R4** `npm run cpanel` arma una carpeta lista para **Setup Node.js App** (`server.js`), sin compilar en el servidor.
- **R5** Los archivos del sitio van fuera de `public_html`, para poder alojar otros sitios en el mismo hosting.

## Criterios de aceptación
- **AC1** · Con la API apagada, «Tuve un siniestro» responde con la línea de emergencias primero y sus fuentes.
- **AC2** · `yellowdata.com.co` carga desde cPanel con HTTPS.
- **AC3** · `/casos/asistente-seguros` muestra «Modo local» sin errores en consola.
