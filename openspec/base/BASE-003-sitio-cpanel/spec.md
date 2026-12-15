# BASE-003 · Sitio en Hostinger (Web App de Node.js) en modo local

> Story points: **3** · Responsable: Daniel Silva · Depende de: BASE-001

## Problema
El sitio corría junto al motor en el Droplet de la demo. Debe vivir de forma permanente y barata, sin depender de que el motor esté encendido.

**Cambio de destino (2026-12-14).** La spec decía «cPanel de Colombia Hosting». Al revisar el dominio se encontró:
- El sitio publicado hoy está en **Hostinger**, en el plan Business Web Hosting, hecho con Website Builder. El plan se renueva en automático el 2026-12-25.
- El cPanel de Colombia Hosting tiene `yellowdata.com.co` como dominio principal, con `public_html` vacío. Ahí vive VikMaq.
- El registro del dominio apuntaba a la vez a los DNS de Colombia Hosting (`ns3`/`ns4`, que llevan a una página de aparcamiento con error 404) y a los de Hostinger. Cada visitante caía en uno u otro casi al azar.

Daniel decidió el 2026-12-14 dejar `yellowdata` en Hostinger, que admite Node.js 22 y 24 en ese plan, y el cPanel solo para VikMaq.

## Requisitos
- **R1** Sin `ASSISTANT_API_URL`, o si su `/health` no responde, el chat DEBE responder en **modo local**: BM25 sobre `apps/sitio/data/sectores/seguros/corpus.json`, sin LLM y sin costo.
- **R2** El sitio detecta solo el modo (caché de 60 s) y, si la API se cae a mitad de una conversación, sigue en modo local sin error.
- **R3** Ninguna variable es obligatoria en el hosting.
- **R4** El sitio se sube **ya compilado**: `npm run cpanel` arma una carpeta standalone con `server.js`, que se sube comprimida a la Web App. No se compila en el servidor.
- **R5** Node.js **22.x** en la Web App, igual que la CI y la imagen de agro.
- **R6** Sin conectar GitHub ni GitLab a Hostinger y sin instalar el «agente de codificación» de Hostinger. Ninguno de los dos es necesario, y ambos darían a un tercero acceso al repo o a la cuenta (SEC-003, SEC-009).
- **R7** Las variables opcionales (`OPENROUTER_API_KEY` y demás) se ponen solo en el panel de la Web App, nunca en el archivo subido.
- **R8** El dominio apunta a un solo proveedor de DNS. Los servidores de nombres del registro coinciden con la zona que sirve el sitio.

## Criterios de aceptación
- **AC1** · Con la API apagada, «Tuve un siniestro» responde con la línea de emergencias primero y sus fuentes.
- **AC2** · `yellowdata.com.co` y `www` cargan el sitio nuevo con HTTPS desde Hostinger, y desde 1.1.1.1, 8.8.8.8 y 9.9.9.9 resuelven a la misma zona.
- **AC3** · `/casos/asistente-seguros` muestra «Modo local» sin errores en consola.
- **AC4** · El archivo subido no contiene `.env` ni ninguna clave.

## Seguridad
- **SEC-003.** Sin integraciones de terceros con el repo; las claves solo van en el panel.
- **SEC-009.** Un solo DNS autoritativo evita que un registro olvidado sirva otra cosa, como el aparcamiento de Colombia Hosting.
