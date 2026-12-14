# ERR-010 · `orjson` vulnerable y sin versión corregida

> Severidad: alta · Responsable: Daniel Silva · Origen: auditoría de ERR-001 y ERR-009, dependencias de `langgraph`

## Síntoma
El 2026-12-14, la auditoría de la CI (`pip-audit` sobre el lock del motor) falla con 4 vulnerabilidades en `orjson` 3.13.0, la última versión publicada. Ninguna tiene versión corregida:

| Aviso | CVE | Qué pasa |
|---|---|---|
| PYSEC-2026-4403 | CVE-2026-111182 | `loads()`: dos claves con el mismo hash se confunden y un valor puede quedar en el campo equivocado |
| PYSEC-2026-4404 | CVE-2026-111186 | `dumps()`: desbordamiento de memoria con listas que mezclan textos y números |
| PYSEC-2026-4405 | CVE-2026-111189 | `loads()`: lectura de memoria liberada con un `memoryview` ya soltado |
| PYSEC-2026-4406 | CVE-2026-120506 | `dumps()`: desbordamiento de memoria al cerrar listas anidadas |

## Impacto y severidad
- Es alta porque 4404 y 4406 pueden tumbar el proceso, filtrar datos de otra petición y, según el aviso de 4404, llegar a ejecutar código.
- Además bloquea la CI: el job `motor` falla en cualquier push.

### Dónde usa `orjson` el motor
| Uso | ¿Datos de usuarios? | ¿Se activa algún fallo? |
|---|---|---|
| Memoria del perfil (`model/memoria.py`, con `SqliteStore` de `langgraph`) | Sí | No. Solo guarda `{"valor": texto}`: sin listas (4404, 4406), con una clave fija que el usuario no controla (4403) y sin `memoryview` (4405) |
| Trazas de LangSmith (`LANGSMITH_TRACING=true`, apagadas por defecto) | Sí, conversaciones completas | **Sí**: serializan listas con contenido del usuario |
| `langgraph_sdk` (cliente de LangGraph remoto) | No: se importa al arrancar, pero el motor no lo llama | No |
| `qdrant_client` | Solo en desarrollo | No está en producción |

## Causa raíz
- `langgraph` y `langsmith` exigen `orjson`, y `langgraph_sdk` lo importa al arrancar, así que no se puede quitar sin reemplazar esas librerías.
- Bajar de versión no sirve: 4403, 4405 y 4406 afectan a todas las versiones que admite `langgraph_sdk` (≥ 3.11.5).
- La auditoría no tenía forma de aceptar un riesgo sin corrección de manera acotada. Las opciones eran dejar la CI en rojo o apagar el control.

## Corrección
1. **Cerrar el camino que sí es explotable.** Mientras `orjson` sea una versión afectada, el motor no activa las trazas de LangSmith, aunque `LANGSMITH_TRACING` diga lo contrario, y lo avisa en el log.
2. **Fijar el límite de la memoria.** `PerfilStore.guardar` rechaza cualquier valor que no sea texto.
3. **Excepción acotada en la auditoría**, solo para esos 4 avisos y ese paquete, con motivo y fecha de vencimiento: **2027-01-11**.
4. Cuando salga una versión corregida: subirla, borrar la excepción y quitar el bloqueo de las trazas.

## Control preventivo
`motor/scripts/auditar_dependencias.py` lee el resultado de `pip-audit` y el archivo de excepciones. La CI falla si:
- hay una vulnerabilidad que no está en las excepciones;
- una excepción venció;
- un aviso exceptuado **ya tiene versión corregida**, para obligar a actualizar;
- una excepción sobra, porque el aviso ya no aparece;
- el resultado de `pip-audit` falta o no se puede leer.

Además, la excepción y la auditoría se atan así:
- **Versión exacta.** Cada excepción lleva `version` y vale solo para aviso + paquete + esa versión. Si `orjson` sube a una versión que sigue afectada, la CI falla y pide revisar la excepción y `ORJSON_ULTIMA_AFECTADA` (`proteccion_orjson.py`); así el bloqueo de las trazas no se levanta en silencio. Una prueba exige que la constante coincida con la versión de las excepciones.
- **Aprobación registrada.** Si `aprobado_por` contiene «pendiente», el control falla: un riesgo aceptado necesita el nombre de quien lo aprobó. La auditoría queda en rojo por este motivo hasta que Daniel apruebe.
- **Cobertura contra el export del lock.** La CI pasa el export a `--requisitos`: falla si algún paquete del lock no aparece en el JSON de `pip-audit` (que descarta sin avisar lo que no aplica a su plataforma) o si el export viene vacío. Solo se permiten `pywin32` y `httpx2-jsfetch`, y solo con el marcador de plataforma que los excluye de Linux.
- **Trivy no lo vigila.** El escaneo de la imagen usa `--ignore-unfixed`, así que no ve avisos sin versión corregida: este riesgo lo vigila solo `pip-audit` con este control.
- **APIs de tracing que se saltan el entorno.** Una prueba con `ast` falla si en `motor/src` o `motor/scripts` aparece `tracing_context`, `traceable`, `LangChainTracer`, `tracing_v2_enabled`, `set_tracing` o `configure` de langsmith. `scripts/langsmith_dataset.py` se niega a subir con `orjson` afectado.

El escaneo de cada lunes vuelve a comprobarlo aunque nadie toque el código.

## Lección portable
L-010 · Una vulnerabilidad sin corrección se acepta por escrito, con alcance, motivo y vencimiento; nunca apagando la auditoría.

## Seguridad
- **SEC-003 (cadena de suministro).** La excepción es un riesgo aceptado por Daniel, no una corrección. Solo cubre los 4 avisos listados.
- **SEC-006 y SEC-010.** Apagar las trazas evita además enviar conversaciones a un tercero.

## Criterios de aceptación
- **AC1** · Con `orjson` afectado y `LANGSMITH_TRACING=true`, el motor arranca con las trazas apagadas y lo registra en el log. Prueba automática.
- **AC2** · `PerfilStore.guardar` rechaza valores que no sean texto. Prueba automática.
- **AC3** · El control falla en los cinco casos de «Control preventivo». Una prueba por caso.
- **AC4** · La auditoría de la CI pasa con el lock actual y falla si se quita la excepción.
- **AC5** · ruff, format y pytest con cobertura ≥ 85 % en verde.

## Origen
Lo encontró el líder el 2026-12-14 al revisar qué faltaba para cerrar la primera parte. Los avisos se publicaron desde el 2026-12-10, después de la última auditoría en verde.
