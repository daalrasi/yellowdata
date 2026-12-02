# SEC-001 · Línea base de seguridad y modelo de amenazas

> Story points: **3** · Responsable: Daniel Silva · Depende de: —

## Problema
Yellowdata va a manejar usuarios reales, pagos, datos personales, archivos y chatbots. La seguridad no puede quedar para el final: cada spec debe nacer con sus controles y pruebas.

## Requisitos
- **R1** Estándar de referencia: OWASP ASVS nivel 2 para las apps, OWASP Top 10 para web y OWASP Top 10 para aplicaciones con LLM para los chatbots y agentes.
- **R2** Modelo de amenazas por app (`apps/sitio`, `motor`, cada `apps/<sector>`): activos, actores, puntos de entrada y riesgos priorizados.
- **R3** **Toda spec** DEBE incluir una sección «Seguridad» con los riesgos que toca y al menos un criterio de aceptación de seguridad verificable con una prueba automática.
- **R4** Principios: denegar por defecto, mínimo privilegio, el servidor nunca confía en lo que envía el navegador, secretos fuera del código y del navegador, todo registro auditable.
- **R5** Buenas prácticas con IA: el código generado por asistentes pasa por las mismas revisiones y pruebas que el humano; ningún secreto ni dato personal real en prompts; un humano aprueba cada merge.

## Criterios de aceptación
- **AC1** · El documento `seguridad/modelo-amenazas.md` existe y cubre las tres apps.
- **AC2** · La plantilla de spec incluye la sección «Seguridad» y la CI rechaza specs nuevas sin ella.
