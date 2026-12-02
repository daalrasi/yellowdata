# SEG-001 · Modo local completo de Yelo

> Story points: **5** · Responsable: Daniel Silva · Depende de: BASE-003

## Problema
En modo local, Yelo ya responde preguntas libres, siniestros y «conocer un seguro», pero estas opciones fallan sin el motor: contactar mi aseguradora (lista y canales), guías y temas, comparar seguros, sugerencias de los mini-robots y analizar una foto.

## Requisitos
- **R1** «Contactar mi aseguradora» DEBE funcionar en local con un registro estático de aseguradoras y canales públicos (exportado de `motor/data/gold/mercado`), incluido el enlace de WhatsApp con el resumen y el rechazo de cédulas, correos y teléfonos.
- **R2** Guías, temas, comparar y sugerencias DEBEN responder en local con el corpus del sector.
- **R3** «Analizar una foto» en local DEBE explicar que se activa en la demo en vivo, sin mostrar error.
- **R4** Ninguna ruta de `/api/asistente/*` devuelve 5xx en modo local.

## Criterios de aceptación
- **AC1** · Con la API apagada, las seis opciones de Yelo terminan su flujo sin mensajes de error.
- **AC2** · Pruebas de la lógica local (búsqueda, intención, canales, rechazo de datos personales).
