# ERR-005 · La demo agro está aislada del sitio

> Severidad: **media** · Responsable: Daniel Silva · Origen: AGR-001 y AGR-002 · Corrige: AGR-003 · Lección: L-005

## Síntoma
`/apps/agro` se ve como una web aparte: no tiene el Navbar ni el Footer de Yellowdata y está fuera de cualquier página de sector. Quien llega por enlace directo no sabe que es parte de Yellowdata ni cómo volver.

## Impacto y severidad
Media: afecta la percepción de marca y la navegación de todo visitante de la demo; no hay riesgo de seguridad.

## Causa raíz
AGR-001 y AGR-002 definieron la ruta `/apps/agro` sin pedir integración con la navegación del sitio, y el proyecto no tiene un patrón de páginas por sector (cada demo decide su ruta).

## Corrección
AGR-003: mover la demo a `/sectores/agro/plataforma` dentro de una sección del sector con el Navbar y el Footer del sitio, y redirigir `/apps/agro/*`.

## Control preventivo
- Regla en la skill `escribir-spec` y en BASE-009: «toda demo vive dentro de `/sectores/<id>` con la navegación del sitio».
- Prueba e2e que verifica que el Navbar del sitio está presente en las páginas de demo.

## Lección portable
L-005: una demo o sección vive dentro de la navegación del producto.

## Seguridad
Sin riesgo directo. Los controles de la demo (sin peticiones externas, sin `dangerouslySetInnerHTML`) se mantienen; ver AGR-003.

## Criterios de aceptación
- **AC1** · AGR-003 completada: la demo se sirve en `/sectores/agro/plataforma` con Navbar y Footer.
- **AC2** · `.claude/skills/escribir-spec/SKILL.md` y la spec BASE-009 contienen la regla «toda demo vive dentro de `/sectores/<id>` con la navegación del sitio».
- **AC3** · Una prueba e2e recorre las páginas de demo y verifica que el Navbar del sitio está presente.
- **AC4** · Demostración de que el control falla: si una página de demo se publica sin el Navbar, la prueba e2e falla.

## Origen
Detectado por Daniel al revisar la demo publicada de AGR-002 (diciembre de 2026).
