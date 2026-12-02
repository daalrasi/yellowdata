# BASE-005 · Demo en vivo agendada

> Story points: **8** · Responsable: Daniel Silva · Depende de: BASE-002, BASE-004

## Problema
Las demos completas (LLM, memoria, recomendador, YOLO, WhatsApp) necesitan una máquina y claves con costo. Deben existir solo mientras dura la demo.

## Requisitos
- **R1** **Demo arriba** (manual, con sector como parámetro): crea la máquina, instala Docker, descarga `motor` del Registry, monta los datos del sector y apunta `api.yellowdata.com.co` a la nueva IP en Cloudflare.
- **R2** **Demo abajo**: exporta los eventos y métricas de la sesión (sin texto de usuarios), los deja disponibles para el sitio, destruye la máquina y borra el registro DNS.
- **R3** Códigos de acceso con vencimiento ajustado a la ventana de la demo.
- **R4** Claves (DigitalOcean, Cloudflare, Anthropic con límite de gasto, Registry) solo en secretos del pipeline.
- **R5** Si «demo abajo» falla, la máquina se destruye igual (no puede quedar cobrando).
- **R6** Decidir dónde corren los jobs (GitHub Actions o GitLab manual) en el plan.

## Criterios de aceptación
- **AC1** · Demo arriba deja el sitio en «En vivo» en menos de 10 minutos.
- **AC2** · Demo abajo deja el sitio en «Modo local» y DigitalOcean sin Droplets ni IP reservadas.
- **AC3** · Costo de una demo de 2 horas < USD 1 (máquina) más los tokens usados.
