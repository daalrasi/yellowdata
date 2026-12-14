# Plan · ERR-007

1. **Inventario.** `grep -n "str(exc)\|{exc}" motor/src/sb_asistente/view motor/src/sb_asistente/controller/agente.py` y confirmar cada ubicación de la spec; revisar también `mcp.py` y `whatsapp.py`.
2. **Mensajes fijos.** Reemplazar cada texto con la excepción por un mensaje constante (constantes en `view/errores.py` si ya existe un lugar común) y registrar el detalle con `logger` (tipo de excepción, sin rutas).
3. **Streaming.** En `transmitir`, el evento de error lleva un detalle fijo (p. ej. «No se pudo completar la respuesta») y el detalle real va al log.
4. **Prueba de control.** `motor/tests/test_errores_sin_fuga.py`: parametrizada por ruta (HTTP, JSON-RPC y streaming) con una excepción sembrada cuyo mensaje contiene una ruta absoluta; afirma que la respuesta no la contiene y que el log sí registra el tipo.
5. **Lección** L-007 en `~/.claude/skills/registrar-error/lecciones.md`.
6. **Verificar:** ruff, format, pytest con cobertura ≥ 85 % y `pip-audit`.
7. **Demostrar AC4** en una copia temporal, sin rama ni push.

## Inventario (T1)

Búsqueda en todo `motor/src` de `str(exc)`, `{exc}`, `repr(exc)`, `exc.args`, `format_exc` y `detail=`. Líneas del código antes de la corrección. Los ayudantes comunes están en `motor/src/sb_asistente/controller/fallos.py` (`mensaje_con_id`, `registrar_fallo`, `sanear`, `texto_publico`); `view/errores.py` ya cubría el 500 genérico y no cambia.

| Archivo:línea | Tipo | Antes | Corrección |
|---|---|---|---|
| `view/api.py:235` | HTTP 503 | `f"No hay capturas en Bronze: {exc}..."` | mensaje fijo «ejecute make data» + id |
| `view/api.py:249` | HTTP 503 | `f"No se pudo consultar el sitio: {exc}"` | «El servicio externo no respondió; intenta de nuevo» + id |
| `view/api.py:318` | HTTP 503 | `f"La base de conocimiento no está lista: {exc}"` | mensaje fijo + id |
| `view/api.py:367` | HTTP 503 | `f"Faltan datos para esta herramienta: {exc}"` | «Datos no listos: ejecute make data» + id |
| `view/api.py:369` | HTTP 404 | `str(exc.args[0])` (KeyError) | «No se encontró lo solicitado» |
| `view/api.py:388` | HTTP 422 | `str(exc)` (ValueError genérico) | «Solicitud inválida: revisa los datos enviados» + id |
| `view/api.py:390` | HTTP 503 | `f"Faltan datos: {exc}"` | «Datos no listos» + id |
| `view/api.py:586` | HTTP 503 | `f"...no está lista: {exc}"` (`/fotos`) | mensaje fijo + id |
| `view/api.py:114, 529, 531, 582, 584` | HTTP 403/422/503 | `str(exc)` de excepciones propias | se conservan vía `texto_publico(exc)`: clases del motor con texto constante (`AccesoDenegadoError`, `DocumentoInvalidoError`, `LectorNoDisponibleError`, `ImagenInvalidaError`, `VisionNoDisponibleError`) |
| `view/rpc.py:478` | JSON-RPC | `str(exc)` (AccesoDenegadoError) | `texto_publico(exc)` (texto propio y constante) |
| `view/rpc.py:480` | JSON-RPC | `str(exc.args[0])` (KeyError) | «No se encontró lo solicitado» + id |
| `view/rpc.py:482` | JSON-RPC | `f"Datos no listos: {exc}"` | «Datos no listos: ejecute make data» + id |
| `view/rpc.py:484` | JSON-RPC | `str(exc)` (ValueError) | «Solicitud inválida» + id |
| `controller/agente.py:436` | evento SSE `error` | `str(exc) or type(exc).__name__` | «No se pudo completar la respuesta; intenta de nuevo» + id |
| `model/vision/deteccion.py:133` | texto que sube a HTTP 503 | `f"...YOLO ({exc})"` | mensaje fijo; el tipo va al log |
| `model/datos.py:194` | resultado de la tool al LLM y al usuario | `str(exc)` de `ValidationError` de pydantic (valores, versión, enlace) | «Parámetros inválidos: campos»; `DatosError` (texto propio) se conserva |

Revisados y sin cambio: `controller/whatsapp.py:96,110` (`AccesoDenegadoError`, texto constante propio); `model/agente.py:200` (`ValueError` propio de `identificar`, texto constante); `model/llm/vector_store.py:142` (`EmbeddingSetupError` con `{exc}`; solo lo ve quien corre el CLI y la API lo trata como 500 genérico o como evento genérico); `view/cli.py` (terminal de quien opera, no un cliente de la API); `view/mcp.py` y `view/api_client.py` (sin respuestas con excepciones).

El id de correlación es `uuid4().hex[:8]`: va al cliente como «(ref: xxxxxxxx)» y al log con el tipo y un mensaje sin rutas (`sanear`).

## Decisiones
- Mensajes fijos y en español, sin variantes por tipo de excepción salvo el código HTTP.
- El detalle se registra por tipo, no por mensaje, para no volver a escribir rutas ni datos personales en los logs (SEC-007).

## Riesgos
- Pruebas existentes que afirman el texto actual de los errores: se actualizan a los mensajes fijos.
- Perder diagnóstico: se compensa con el log y el `logger.exception` donde haga falta la traza.

## Evidencia AC4

Copia temporal en el scratchpad (`.../scratchpad/ac4/`, fuera del repositorio; sin rama ni push). En la copia se reintrodujo en `/preguntas`:
`raise HTTPException(503, f"La base de conocimiento no está lista: {exc}") from exc`
y se corrió `PYTHONPATH=<copia>/src python -m pytest tests/test_errores_sin_fuga.py`. Resultado: **2 failed, 46 passed**.

- `test_estatico_ninguna_excepcion_llega_al_cliente[view/api.py]`: «view/api.py:330 usa la excepción «exc»».
- `test_http_devuelve_mensaje_fijo_y_registra_el_detalle[_post_preguntas...]`: la respuesta contenía la ruta sembrada.

En el repositorio real la misma prueba pasa (2122 passed, cobertura 93.55 %).
