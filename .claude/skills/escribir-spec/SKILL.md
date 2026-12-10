---
name: escribir-spec
description: Crea o completa una spec de OpenSpec (spec.md, plan.md y tasks.md) en el formato del proyecto, con sección de Seguridad y criterios de aceptación verificables. Úsala antes de implementar cualquier cambio o cuando una spec esté incompleta.
---

# Escribir una spec

## Antes de escribir
1. Lee `openspec/project.md`: áreas, prefijos de ID, reglas y la tabla de specs (para elegir el siguiente número libre y las dependencias).
2. Lee `openspec/_plantilla/` y respeta su estructura.
3. Si el pedido es ambiguo en algo que cambia lo que se construye (alcance, quién lo usa, datos reales o sintéticos), pregunta antes de escribir. Máximo tres preguntas.

## Cómo escribirla
- **Carpeta:** `openspec/<área>/<ID>-<nombre-corto>/` con `spec.md`, `plan.md` y `tasks.md`.
- **Problema:** lo que pasa hoy y a quién afecta. Sin soluciones.
- **Requisitos (R1…):** cada uno verificable, en presente («DEBE…»). Uno por idea. Nada de «rápido», «seguro» o «amigable» sin medida.
- **Demos de un sector:** toda demo vive dentro de `/sectores/<id>` con el Navbar y el Footer del sitio; nunca en una ruta aislada. La spec lo pide como requisito y agrega la ruta de la demo a la prueba e2e de «Navbar presente» (ERR-005, L-005).
- **Fuera de alcance:** lo que no se hace, para cortar supuestos.
- **Seguridad (obligatoria):** lista los riesgos que toca la spec y las SEC que aplican (`openspec/seguridad/`). Si toca entradas, sesiones, datos de usuarios, pagos, archivos, agentes o secretos, debe haber controles concretos.
- **Criterios de aceptación (AC1…):** comprobables, idealmente con prueba automática; al menos uno de seguridad.
- **plan.md:** pasos en orden, archivos o módulos que toca, decisiones con su porqué y riesgos.
- **tasks.md:** tareas pequeñas con responsable (`asistente` o `responsable`), terminando en pruebas, revisión de seguridad y aprobación humana.

## Al terminar
- Agrega la spec a la tabla de su área en `openspec/project.md` con estado «Pendiente» y sus dependencias.
- No marques nada como hecho. No implementes: la spec se aprueba primero.
- Entrega un resumen de tres líneas: qué resuelve, qué queda fuera y qué decisiones quedan abiertas.
