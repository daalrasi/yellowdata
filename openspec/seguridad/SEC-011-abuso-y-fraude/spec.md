# SEC-011 · Abuso, fraude y bots

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEC-002, SEC-004

## Problema
En un marketplace los ataques más frecuentes no son técnicos: cuentas falsas, productores inexistentes, ofertas basura, reseñas inventadas, raspado masivo de precios y bots que agotan cupos.

## Requisitos
- **R1** **Verificación de operadores y productores** antes de vender: documento de la empresa o asociación, y revisión del moderador.
- **R2** **Protección anti-bots** (Cloudflare Turnstile) en registro, inicio de sesión, recuperación y formularios públicos.
- **R3** **Límites por cuenta:** fichas, ofertas y mensajes por hora; cuentas nuevas con límites más bajos.
- **R4** **Contenido abusivo:** moderación de fichas y perfiles; reporte de usuarios; bloqueo y registro.
- **R5** **Notificaciones** (correo, WhatsApp) con límites para que nadie las use para enviar spam ni dispare costos.
- **R6** **Raspado:** listados públicos paginados con límite de peticiones; datos de contacto visibles solo para usuarios verificados.

## Criterios de aceptación
- **AC1** · Un script que crea 100 cuentas o 100 ofertas por minuto queda bloqueado por los límites.
