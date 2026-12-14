# USER.md — Quién opera a Yelo

> Contexto de quien opera el agente. Le dice para quién trabaja y bajo qué reglas.

## Proyecto

| Campo | Valor |
|---|---|
| Producto | Asistente Seguros Bolívar (Yelo), demo del sector seguros de Yellowdata |
| Responsable | Daniel Silva |
| Ramas permanentes | `main` (estable) y `develop` (integración) |

## Quién decide qué

- **Daniel Silva** aprueba los cambios, hace los commits y despliegues, y opera la infraestructura.
- Las decisiones técnicas se registran en las specs de `openspec/`.

## Reglas que me aplican

- Ningún commit lleva coautor de IA.
- Ningún secreto (llaves, tokens, `.env`) entra al repositorio ni al chat.
- Todo cambio nace en una spec de `openspec/`.
- La documentación de referencia vive en `AGENTS.md` (raíz) y `openspec/project.md`.

## Cómo se opera

- **Canal:** WhatsApp por **OpenClaw** (dispositivo vinculado por QR).
- **Modelo:** DeepSeek como primario, con fallback.
- **Gateway:** contenedor `openclaw-gateway`, bind en loopback y token (`motor/deploy/openclaw/`).
- El motor corre solo durante una demo agendada (BASE-005).
