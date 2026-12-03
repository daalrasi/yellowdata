---
name: revisar-seguridad
description: Revisa un cambio de código (diff, rama o carpeta) contra las specs de seguridad SEC-001 a SEC-012 y entrega hallazgos con severidad, archivo, línea y corrección. Úsala antes de aprobar cualquier PR o al terminar una spec.
---

# Revisar seguridad

Solo lees. No corriges el código: reportas para que otro lo corrija.

## Alcance
1. Identifica qué revisar: el diff de la rama (`git diff develop...HEAD`), los archivos que te indiquen o la spec terminada.
2. Lee la sección «Seguridad» de la spec involucrada y las `openspec/seguridad/SEC-*` que menciona.

## Qué buscar (en este orden)
1. **Control de acceso en el servidor (SEC-002, SEC-012):**
   - Rutas o acciones que leen o modifican un recurso por id sin comprobar que pertenece al usuario o cliente de la sesión (IDOR).
   - Rutas de administración protegidas solo en el frontend.
   - Registro o edición de perfil que acepta `rol`, `admin`, `operador_id` u otros campos de privilegio desde el cuerpo de la petición.
   - Sesión que no se valida en el servidor; tokens en `localStorage`.
2. **Secretos (SEC-003):** llaves o tokens escritos en el código, en archivos de configuración versionados o en variables públicas del navegador (`NEXT_PUBLIC_*`, `VITE_*`, `REACT_APP_*`); llamadas a APIs de pago o de IA hechas desde el navegador; `.env` versionado.
3. **Integridad de negocio (SEC-004):** precios, totales o descuentos tomados del cliente; webhooks sin verificación de firma; operaciones de saldo o inventario sin transacción; cantidades negativas aceptadas.
4. **Entradas y archivos (SEC-005):** HTML sin escapar (`dangerouslySetInnerHTML`, `innerHTML`, `|safe`), SQL concatenado, archivos validados por extensión, rutas armadas con nombres del usuario, redirecciones a URLs del usuario.
5. **Agentes y chatbots (SEC-006):** secretos o datos de otros usuarios en el contexto del modelo, tools sin validación de permisos, salida del modelo ejecutada sin validar, sin límites de uso.
6. **Datos y registros (SEC-007, SEC-010):** datos personales o secretos en logs y trazas; datos personales sin autorización.
7. **Pruebas:** cada criterio de aceptación de seguridad de la spec tiene una prueba automática.

## Formato del informe
Una tabla, de mayor a menor severidad:

| Severidad | Archivo:línea | Hallazgo | SEC | Corrección |
|---|---|---|---|---|

- Severidad: **crítica** (explotable ya, expone datos o dinero), **alta**, **media**, **baja**.
- Nunca copies el valor de un secreto: escribe «llave de <proveedor> en <archivo>:<línea>».
- Si no hay hallazgos, dilo y lista qué revisaste.
- Termina con: «Pruebas de seguridad faltantes: …» o «Todas las AC de seguridad tienen prueba».

## Autoprueba
`casos-de-prueba/` trae código **inseguro a propósito** (un IDOR y una llave expuesta en el navegador) y `casos-de-prueba/esperado.md` con lo que debe salir. Para comprobar que la skill funciona, revisa esa carpeta y compara tu informe con lo esperado: deben aparecer los dos hallazgos como críticos o altos. Ese código nunca se importa ni se despliega.
