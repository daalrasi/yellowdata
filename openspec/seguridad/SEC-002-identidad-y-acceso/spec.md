# SEC-002 · Identidad, sesiones y control de acceso

> Story points: **8** · Responsable: Daniel Silva · Depende de: SEC-001

## Problema
Los ataques más comunes no rompen la criptografía: cambian un id en la URL para ver o editar datos de otro usuario, se registran enviando `rol: admin`, entran a `/admin` porque solo el menú lo oculta, o prueban contraseñas sin límite.

## Requisitos
- **R1** **Sesión validada en el servidor** en cada petición protegida (middleware y también en cada ruta o acción del servidor). Ocultar un botón no es control de acceso.
- **R2** **Cookies de sesión** `HttpOnly`, `Secure`, `SameSite=Lax` o `Strict`, con expiración y rotación al iniciar sesión. Ningún token de sesión en `localStorage`.
- **R3** **Autorización por objeto (anti-IDOR):** toda consulta filtra por el dueño o el operador de la sesión (`operador_id`, `usuario_id`); el id que llega en la URL o el cuerpo nunca basta. Ids no secuenciales (UUID).
- **R4** **Sin asignación masiva:** el registro y la edición de perfil aceptan una lista blanca de campos; `rol`, `operador_id`, `verificado`, `saldo` y similares solo los cambia el servidor.
- **R5** **Roles** con denegar por defecto; el rol administrador solo lo asigna otro administrador desde un flujo auditado; nunca por registro.
- **R6** **`/admin` y APIs de administración** exigen rol en el servidor, segundo factor (MFA) y quedan en el registro de auditoría.
- **R7** **Fuerza bruta:** límite de intentos por IP y por cuenta, bloqueo temporal progresivo, mensajes genéricos («usuario o contraseña incorrectos») y CAPTCHA tras varios fallos.
- **R8** **Contraseñas** con hash Argon2id o bcrypt, longitud mínima 12, verificación contra contraseñas filtradas; recuperación con enlace de un solo uso y vencimiento corto.
- **R9** **CSRF** cubierto en formularios y acciones que cambian estado.
- **R10** **Enumeración de cuentas:** registro, inicio de sesión y recuperación responden igual exista o no el correo.
- **R11** **Cierre de sesión real:** al cambiar contraseña o rol se invalidan todas las sesiones activas; cierre de sesión en todos los dispositivos.
- **R12** **Verificación de correo** antes de publicar, ofertar o recibir pagos.
- **R13** Si se usa OAuth: `state` y PKCE obligatorios; si se usan JWT: algoritmo fijo, vencimiento corto y nunca `alg: none`.
- **R14** **Redirecciones abiertas:** los parámetros `next`/`redirect` solo aceptan rutas internas.

## Criterios de aceptación
- **AC1** · Pruebas automáticas: un usuario A no puede leer ni editar recursos de B cambiando el id; el registro con `rol: admin` crea un usuario normal; `/admin` sin sesión o sin rol responde 401/403 desde el servidor; el intento 11 de inicio de sesión queda bloqueado.
- **AC2** · Las cookies de sesión cumplen los atributos de R2 (verificado en prueba).
