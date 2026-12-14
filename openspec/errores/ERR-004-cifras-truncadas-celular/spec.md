# ERR-004 · Cifras truncadas en el panel del operador a 375 px

> Severidad: **baja** · Responsable: Daniel Silva · Origen: AGR-002 (panel del operador, R6) · Lección: L-004

## Síntoma
En el panel del operador de la demo agro, el indicador «Ventas del mes» se cortaba a 375 px de ancho («$49.361.5…»).

## Impacto y severidad
Baja: es una demo con datos ficticios, pero un monto cortado se lee como otro valor y daña la credibilidad frente a un operador.

## Causa raíz
El indicador usaba una columna angosta con recorte de texto (`truncate`) y no existía una prueba que mirara las cifras en el ancho mínimo de celular.

## Corrección
**Ya hecha en AGR-002 T10:** el indicador ocupa dos columnas (`col-span-2`) y hay una prueba e2e de `scrollWidth`.

## Control preventivo
- Lo ya hecho: prueba e2e de `scrollWidth` a 375 px.
- Pendiente: regla en `.claude/agents/implementer.md`: «no usar `truncate` en montos ni cifras; probar a 375 px», y revisión de que el resto de indicadores y tablas con cifras (productor, marketplace) no recorten montos.

## Lección portable
L-004: cifras y montos nunca se truncan en pantalla.

## Seguridad
Sin riesgo de seguridad; es un defecto de presentación. No toca entradas, sesiones ni datos.

## Criterios de aceptación
- **AC1** · Hecho: a 375 px «Ventas del mes» se muestra completo (AGR-002 T10).
- **AC2** · Hecho: existe una prueba e2e que compara `scrollWidth` y `clientWidth` en el panel del operador.
- **AC3** · `.claude/agents/implementer.md` contiene la regla «no usar truncate en montos ni cifras; probar a 375 px».
- **AC4** · Demostración de que el control falla: si se agrega `truncate` a un indicador con un monto largo, la prueba e2e a 375 px falla.

## Origen
Detectado al revisar la demo agro en un ancho de celular (diciembre de 2026), durante AGR-002.
