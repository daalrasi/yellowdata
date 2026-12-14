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
4. **Salida definitiva (2026-12-14): reemplazar `orjson` por `meteorjson`.** `orjson` sigue sin versión corregida, pero Trail of Bits publicó `meteorjson` 3.13.0, una copia con las correcciones, y LangChain la adoptó.
   - Se actualizan juntas `langgraph-checkpoint-sqlite` (≥ 3.2.0), `langgraph-sdk` (≥ 0.4.17), `langsmith` (≥ 0.16.12) y el resto de la familia LangChain. Subir solo una parte deja la API sin arrancar (PR 171 de Dependabot): la memoria seguía importando `orjson`, que ya no se instalaba.
   - `orjson` sale del lock y se borran las 4 excepciones.

### Qué corrige `meteorjson` 3.13.0
Comprobado en su código, no solo en el anuncio:

| Aviso | Corrección incluida en la versión 3.13.0 |
|---|---|
| 4403 | PR 57, claves con el mismo hash |
| 4404 y 4406 | PR 2, comprueba el espacio en cada escritura |
| 4405 | PR 67, rechaza un `memoryview` soltado |

Tiene dos avisos propios, de severidad media y sin corrección al 2026-12-14: GHSA-qqhf-38q8-r27p (retiene memoria al serializar dataclasses creadas al vuelo) y GHSA-qrww-563p-hxwh (cierra el proceso si una zona horaria falla al calcular su desfase). `pip-audit` no los ve, porque solo están en el repositorio. La memoria del perfil no los activa: solo guarda `{"valor": texto}`. Las trazas podrían hacerlo, así que **siguen bloqueadas hasta que una persona confirme qué versión de `meteorjson` corrige los dos avisos** y la registre en el código. Subir de versión no basta para desbloquearlas. También se bloquean si `orjson` vuelve a instalarse.

`meteorjson` es temporal: Trail of Bits lo mantiene hasta el 2027-05-31.

## Control preventivo
`motor/scripts/auditar_dependencias.py` lee el resultado de `pip-audit` y el archivo de excepciones. La CI falla si:
- hay una vulnerabilidad que no está en las excepciones;
- una excepción venció;
- un aviso exceptuado **ya tiene versión corregida**, para obligar a actualizar;
- una excepción sobra, porque el aviso ya no aparece;
- el resultado de `pip-audit` falta o no se puede leer.

Además, la excepción y la auditoría se atan así:
- **Versión exacta.** Cada excepción lleva `version` y vale solo para aviso + paquete + esa versión. Si `orjson` sube a una versión que sigue afectada, la CI falla y pide revisar la excepción. El bloqueo de las trazas no depende de las excepciones: solo se levanta con la versión revisada a mano (`proteccion_trazas.py`).
- **Aprobación registrada.** Si `aprobado_por` contiene «pendiente», el control falla: un riesgo aceptado necesita el nombre de quien lo aprobó. La auditoría queda en rojo por este motivo hasta que Daniel apruebe.
- **Cobertura contra el export del lock.** La CI pasa el export a `--requisitos`: falla si algún paquete del lock no aparece en el JSON de `pip-audit` (que descarta sin avisar lo que no aplica a su plataforma) o si el export viene vacío. Solo se permiten `pywin32` y `httpx2-jsfetch`, y solo con el marcador de plataforma que los excluye de Linux.
- **Trivy no lo vigila.** El escaneo de la imagen usa `--ignore-unfixed`, así que no ve avisos sin versión corregida: este riesgo lo vigila solo `pip-audit` con este control.
- **APIs de tracing que se saltan el entorno.** Una prueba con `ast` falla si en `motor/src` o `motor/scripts` aparece `tracing_context`, `traceable`, `LangChainTracer`, `tracing_v2_enabled`, `set_tracing` o `configure` de langsmith. `scripts/langsmith_dataset.py` se niega a subir mientras las trazas estén bloqueadas.

Con la migración se agregan:
- **`orjson` no vuelve.** Una prueba falla si `orjson` aparece en `motor/uv.lock`.
- **La API se importa en la imagen.** La CI importa la API dentro de la imagen construida y comprueba que `orjson` no está; antes solo importaba `torch`, y por eso el job de la imagen quedó en verde con la API rota.
- **Dependencias temporales con fecha.** El archivo de excepciones admite `[[temporal]]` (paquete, motivo, responsable y `vence`). La CI falla si la fecha pasa o si el paquete ya no está en el lock. La fecha no puede quedar a más de 180 días. `meteorjson` vence el **2027-05-01**, un mes antes del fin de su mantenimiento.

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
- **AC4** · Mientras hubo excepciones (hasta T8), la auditoría pasaba con ellas y fallaba al quitarlas. Desde T8 aplica AC6.
- **AC6** · `orjson` no está en el lock, no quedan excepciones y la auditoría pasa. Prueba automática para el lock.
- **AC7** · Con `orjson` instalado, o con un `meteorjson` que nadie haya revisado (cualquier versión, también una más nueva o preliminar), las trazas siguen apagadas. Prueba automática.
- **AC8** · La memoria del perfil guarda y lee con `meteorjson`, incluida una base creada con la versión anterior. Prueba automática.
- **AC9** · La CI falla si la API no se puede importar dentro de la imagen, y si una dependencia temporal vence o sobra.
- **AC5** · ruff, format y pytest con cobertura ≥ 85 % en verde.

## Origen
Lo encontró el líder el 2026-12-14 al revisar qué faltaba para cerrar la primera parte. Los avisos se publicaron desde el 2026-12-10, después de la última auditoría en verde.
