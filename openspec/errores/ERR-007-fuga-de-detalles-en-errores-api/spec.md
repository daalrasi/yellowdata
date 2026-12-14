# ERR-007 · La API filtra detalles internos en sus mensajes de error

> Severidad: **media** · Responsable: Daniel Silva · Origen: revisión de seguridad de ERR-006 (`motor/`) · Relacionada con SEC-006 y SEC-007 · Lección: L-007 (por crear en T5)

## Síntoma
Varias rutas del motor devuelven `str(exc)` o lo incrustan en el mensaje que ve el cliente. Con un `FileNotFoundError` el texto trae rutas absolutas del servidor.

| Lugar | Qué devuelve |
|---|---|
| `motor/src/sb_asistente/view/rpc.py` (~481-482) | `f"Datos no listos: {exc}"` en la respuesta JSON-RPC |
| `motor/src/sb_asistente/view/api.py` (~235, 249, 318, 367, 390 y 586) | `HTTPException(503, f"...: {exc}")` y variantes con `str(exc)` |
| `AgenteAsistente.transmitir` (`motor/src/sb_asistente/controller/agente.py`, ~432-433) | evento de streaming `{"tipo": "error", "detalle": str(exc) ...}` |

Las líneas son aproximadas y se ajustan al implementar (el código cambió con ERR-006).

## Impacto y severidad
Media. Un cliente anónimo, o con código de acceso, puede provocar el error y leer rutas internas, nombres de archivos y mensajes de librerías (versiones, rutas de datos). No da acceso por sí solo, pero facilita ataques posteriores y el streaming puede mostrar texto de excepciones de proveedores de LLM.

## Causa raíz
1. Se usó `str(exc)` como atajo para dar un mensaje «legible» al cliente.
2. No había una regla ni una prueba que exigiera mensajes fijos al cliente y el detalle solo en el log.

## Corrección
Mensajes fijos y en español hacia el cliente (por ejemplo «La base de conocimiento no está lista») y el detalle al logger con el nombre del tipo de excepción, sin la ruta (`logger.warning("...: %s", type(exc).__name__)` o `logger.exception` donde se necesite la traza interna). Los `ValueError` y `KeyError` de validación propia que ya llevan un texto escrito por el motor se revisan caso por caso: solo pueden pasar si el texto es constante y no incluye datos del sistema.

## Control preventivo
Prueba parametrizada en `motor/tests/` que provoca cada una de esas excepciones (con una ruta absoluta sembrada en el mensaje) y verifica que la respuesta HTTP, la respuesta JSON-RPC y el evento de streaming no contienen la ruta ni el texto de la excepción. Si alguien vuelve a incluir `str(exc)`, la prueba falla.

## Lección portable
L-007 (por crear en T5): los errores hacia el cliente son mensajes fijos; el detalle va al log.

## Seguridad
SEC-006 (agentes y su salida) y SEC-007 (datos y registros): no exponer rutas, versiones ni texto de excepciones, y no registrar datos personales ni secretos en el detalle del log.

## Criterios de aceptación
- **AC1** · Ninguna respuesta de `api.py`, `rpc.py` ni evento de `transmitir` contiene `str(exc)` ni rutas del servidor.
- **AC2** · El detalle de cada error queda en el logger sin la ruta.
- **AC3** · La prueba de control existe, corre en la CI y cubre todas las ubicaciones de la tabla.
- **AC4** · Demostración de que el control falla: reintroducir `f"...{exc}"` en una de las rutas (copia temporal) hace fallar la prueba.
- **AC5** · ruff, format, pytest con cobertura ≥ 85 % y `pip-audit` en verde.

## Origen
Hallazgo de la revisión de seguridad de ERR-006 (diciembre de 2026): estaba antes del cambio y no pertenece a ese alcance.
