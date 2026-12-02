# BASE-006 · Explorar la última demo grabada

> Story points: **3** · Responsable: Daniel Silva · Depende de: BASE-005

## Problema
Fuera de una demo, el visitante solo ve el modo local. Debe poder recorrer lo que pasó en la última demo en vivo: escenarios, pasos de los agentes, tools, tiempos y respuestas.

## Requisitos
- **R1** El snapshot de «demo abajo» (BASE-005) se muestra en el sitio con su fecha: «Última demo en vivo: …».
- **R2** El panel de agentes y el grafo reproducen esa sesión cuando no hay eventos en vivo.
- **R3** Nunca se publica texto escrito por visitantes; solo escenarios preparados y métricas.

## Criterios de aceptación
- **AC1** · Con la API apagada, el panel muestra la última sesión con fecha y la reproduce.
