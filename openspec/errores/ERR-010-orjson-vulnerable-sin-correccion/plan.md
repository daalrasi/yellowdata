# Plan · ERR-010

1. **Trazas de LangSmith.** Una función en el motor que, si `orjson` es ≤ 3.13.0 y las trazas están pedidas, las apaga antes de que `langsmith` lea el entorno y lo registra en el log. Se llama desde todos los puntos de entrada que construyen el agente (API, CLI y RPC).
2. **Memoria.** `PerfilStore.guardar` valida que cada valor sea `str`.
3. **Excepciones.** `motor/auditoria-excepciones.toml`, una entrada por aviso con `id`, `paquete`, `motivo`, `aprobado_por` y `vence`.
4. **Control.** `motor/scripts/auditar_dependencias.py`, sin dependencias nuevas, con sus pruebas.
5. **CI.** El paso de auditoría de `ci.yml` genera el JSON de `pip-audit` y se lo pasa al script.
6. **Lección L-010** en el catálogo.
7. **Migración a `meteorjson` (2026-12-14, T8 y T9).**
   - **Lock.** `uv lock --upgrade-package` solo a la familia LangChain (langgraph*, langsmith, langchain*, deepagents); `orjson` sale del lock y entra `meteorjson` 3.13.0. Los mínimos suben en `pyproject.toml` (`langgraph-checkpoint-sqlite>=3.2.0`, `langsmith>=0.16.12`) y `langgraph-sdk>=0.4.17`, que es transitiva, va como `constraint-dependencies` de uv (pone el piso sin agregar la dependencia).
   - **Trazas.** `proteccion_orjson.py` pasa a `proteccion_trazas.py` (`serializador_afectado`, `apagar_trazas_si_serializador_afectado`, `METEORJSON_PRIMERA_REVISADA`): bloqueadas si `orjson` está instalado en cualquier versión, y también mientras `METEORJSON_PRIMERA_REVISADA` sea `None` (hoy) o la versión instalada de `meteorjson` no sea una versión final exacta `X.Y.Z` igual o posterior a la revisada (rc, dev, post, `+local`, sufijos o ilegible se bloquean). Subir de versión no desbloquea las trazas: una persona (Daniel Silva) debe comprobar en el código de esa versión que corrige GHSA-qqhf-38q8-r27p y GHSA-qrww-563p-hxwh y escribirla en la constante.
   - **Excepciones.** Se borran las 4 de `orjson`; `auditoria-excepciones.toml` queda con una `[[temporal]]` para `meteorjson` (responsable Daniel Silva, vence 2027-05-01).
   - **Control.** `auditar_dependencias.py` admite `[[temporal]]` (falla si venció, si vence a más de 180 días o si el paquete no está en el lock; el tope es de 180 días y no de 45 como en las excepciones; nunca silencia una vulnerabilidad). Prueba de que `orjson` no vuelve al lock. La CI importa `sb_asistente.view.api` dentro de la imagen, sin red (GitHub y GitLab), y falla si `orjson` está instalado en ella. La prueba `ast` de APIs de tracing cubre además `trace`, `RunTree`, `create_run`/`update_run`, `wrap_*`, `evaluate`/`aevaluate` y `configure` de cualquier submódulo o alias de langsmith, sin marcar métodos homónimos ajenos.
   - **langchain-core 1.9.** Asigna un id a cada mensaje por defecto. El líder comprobó que no afecta al motor: crea mensajes nuevos en cada turno, no lee `id` ni usa `model_copy`.
   - **Memoria.** Prueba de compatibilidad con una base escrita por el lock anterior.

## Alternativas descartadas
- **Bajar `orjson`:** todas las versiones admitidas están afectadas.
- **Un módulo propio que se haga pasar por `orjson`:** habría que mantener una copia falsa de una librería, y un fallo ahí sería difícil de ver.
- **Reemplazar `SqliteStore`:** no elimina `orjson`, porque `langgraph_sdk` lo importa igual, y la memoria no activa ninguno de los fallos.
- **`--ignore-vuln` directo en la CI:** no vence ni avisa cuando aparece la corrección.

## Cuando salga un `meteorjson` revisado, o antes del 2027-05-01 (T12)
1. Si salió un `meteorjson` mayor que 3.13.0: `cd motor && uv lock --upgrade-package meteorjson`. Eso **no** desbloquea las trazas. Para desbloquearlas, una persona lee el código o el changelog de esa versión, confirma que GHSA-qqhf-38q8-r27p y GHSA-qrww-563p-hxwh están corregidos, escribe la versión en `METEORJSON_PRIMERA_REVISADA` (`proteccion_trazas.py`) y deja la evidencia aquí. Con `None` las trazas siguen apagadas.
2. Si no hay versión corregida antes de la fecha, o Trail of Bits deja de mantenerlo (2027-05-31): salir de `meteorjson` (volver a `orjson` corregido, si existe, o a la biblioteca estándar) y borrar la `[[temporal]]`. La CI falla el 2027-05-02 si nadie lo hizo.
3. Si pip-audit llegara a reportar un aviso de `meteorjson`, la `[[temporal]]` no lo cubre: hace falta su `[[excepcion]]`.

## Evidencia
Fecha de las pruebas: 2026-12-14. Se ejecutó el bloque `run` real del paso «Auditar dependencias de Python» de `.github/workflows/ci.yml` (extraído con PyYAML; solo se cambió `/tmp/` por una carpeta de pruebas), desde `motor/`.

**AC4 · con las excepciones del repositorio: pasa.**
```
Found 4 known vulnerabilities in 1 package
Auditoría en verde: 144 dependencias, 4 excepciones vigentes.
exit=0
```

**AC4 · quitando la excepción PYSEC-2026-4404 (copia de `motor/` sin esa entrada): falla.**
```
Found 4 known vulnerabilities in 1 package
ERROR: Vulnerabilidad sin excepción: PYSEC-2026-4404 en orjson 3.13.0.
exit=1
```

**El paso no esconde fallos de pip-audit** (con un `uvx` falso en el PATH):
```
código 3 de pip-audit  -> «pip-audit terminó con el código 3 (no es un hallazgo: es un fallo).»  exit=3
código 0 sin JSON      -> «pip-audit no dejó resultado en ...auditoria.json.»                       exit=1
```

**Qué audita hoy pip-audit (salida real en JSON).** 144 dependencias, ninguna con `skip_reason`. El export del lock trae 146 nombres; `pip-audit` descarta sin avisar, por su marcador de entorno, `pywin32` (`sys_platform == 'win32'`) y `httpx2-jsfetch` (`sys_platform == 'emscripten'`). Ninguno se instala en la imagen (Linux). El JSON no los lista, así que el script los cubre comparando con el export del lock (`--requisitos`): solo permite esos dos y solo con su marcador de plataforma (ver «Revisión de seguridad» abajo). `torch` y `torchvision` sí se auditan gracias al `sed` que quita `+cpu`.

**Revisión de `orjson` en el entorno instalado (3.13.0).** Importan `orjson`: `langgraph.store.sqlite` (memoria del perfil, solo `{"valor": texto}`; el motor no usa filtros en `search`), `langsmith` (trazas, ahora apagadas), `langgraph_sdk` (se importa, no se llama), `qdrant_client` (solo desarrollo) y `fastapi.responses` (`ORJSONResponse`, que el motor no usa). El código del motor no importa `orjson` ni usa `memoryview`. La tabla de la spec se confirma.

**Trazas (T1).** `langsmith.utils.tracing_is_enabled()` lee, por orden, `LANGSMITH_TRACING_V2`, `LANGCHAIN_TRACING_V2`, `LANGSMITH_TRACING` y `LANGCHAIN_TRACING`, y solo acepta el texto exacto `true`; además guarda la lectura en caché (`get_env_var`, `lru_cache`). `proteccion_orjson.apagar_trazas_si_orjson_afectado()` pone las cuatro en `false` y vacía esa caché; la prueba comprueba el resultado con `tracing_is_enabled()` de langsmith. Se llama justo después de cargar el `.env` en `config.py` (lo importan API, CLI, RPC y scripts) y otra vez en `construir_agente`, `build_agent` y `build_llm`.

### Revisión de seguridad (segunda pasada)
- **Cada punto de entrada tiene su prueba.** Se quitó una a una la llamada (reemplazada por `pass`), se corrió `tests/test_proteccion_orjson.py` y se restauró. Con las tres quitadas fallaron `test_importar_config_apaga_las_trazas_en_un_proceso_nuevo` (subproceso con `sys.executable -c`, config.py), `test_build_llm_apaga_las_trazas_aunque_el_entorno_cambie_despues_del_import` (service.py) y `test_build_agent_apaga_las_trazas_aunque_el_entorno_cambie_despues_del_import` (agent.py): 3 failed, 39 passed. Restauradas: 42 passed. `construir_agente` ya tenía su prueba. Las quitas se probaron en conjunto; cada prueba ejercita solo su punto, no se probó cada quita por separado.
- **Prueba no circular.** Las cuatro variables van como tupla literal en la prueba y otra prueba comprueba que coincide con la constante.
- **Excepciones atadas a la versión.** Campo `version = "3.13.0"` obligatorio; un orjson 3.13.1 todavía vulnerable falla la CI con un mensaje que manda a revisar la excepción. (Histórico: entonces una constante `ORJSON_ULTIMA_AFECTADA` se ataba a la versión del TOML; T8 la reemplazó por `METEORJSON_PRIMERA_REVISADA`, que no depende de las excepciones.)
- **Aprobación.** `aprobado_por` con «pendiente» sale con 1. El TOML conserva «pendiente: Daniel Silva» (la aprobación es de Daniel). Auditoría real hoy, bloque real de la CI:
```
Found 4 known vulnerabilities in 1 package
ERROR: Falta la aprobación de PYSEC-2026-4403 (orjson): aprobado_por dice «pendiente: Daniel Silva». ...
(igual para 4404, 4405 y 4406)
exit=1
```
  Con una copia del TOML en el scratchpad con aprobador ficticio (más el script y el lock):
```
Found 4 known vulnerabilities in 1 package
Auditoría en verde: 144 dependencias, 4 excepciones vigentes.   (exit 0)
```
  Esa corrida usa `--requisitos` con el export real: pasa porque `pywin32` y `httpx2-jsfetch` traen su marcador de plataforma.
- **Cobertura contra el lock** (`--requisitos`), con pruebas de: completo, paquete ausente (se nombra), omitidos permitidos con y sin marcador, export vacío, archivo inexistente y normalización de extras y nombres.
- **APIs de tracing que se saltan el entorno:** prueba con `ast` sobre `motor/src` y `motor/scripts` (más una prueba de que el detector reconoce cada API).
- **`scripts/langsmith_dataset.py`** se niega a subir con `orjson_afectado()` (salida 1, mensaje con ERR-010, sin abrir el cliente); `--dry-run` sigue igual.
- **Comportamiento del paso de CI** (`tests/test_ci_auditoria.py`): ejecuta el bloque real con `uv` y `uvx` falsos: uvx con 2, 3 o 127 falla con ese código; sin JSON (con 0 o con 1) falla; JSON vacío falla; `uv export` fallido falla; todo bien (pip-audit con 1 y avisos exceptuados) pasa; paquete del export ausente del JSON falla.
- **Trivy no ve este riesgo:** su escaneo usa `--ignore-unfixed`; solo `pip-audit` con este control lo vigila.
- Resultados: ruff check y format en verde; pytest 2285 passed, 3 skipped, cobertura ≥ 85 %.

(Lo anterior es la evidencia de la primera parte, con `orjson` y sus excepciones; la migración la reemplaza, ver abajo.)

### Evidencia de la migración a `meteorjson` (T8 y T9, 2026-12-14)

**Versiones (`motor/uv.lock`, solo la familia LangChain y lo que arrastra).**

| Paquete | Antes | Después |
|---|---|---|
| `orjson` | 3.13.0 | fuera del lock |
| `meteorjson` | (no estaba) | 3.13.0 |
| `langgraph` | 1.2.24 | 1.3.3 |
| `langgraph-checkpoint` | 4.3.1 | 4.4.0 |
| `langgraph-checkpoint-sqlite` | 3.1.3 | 3.2.0 |
| `langgraph-sdk` | 0.4.9 | 0.4.17 |
| `langsmith` | 0.16.2 | 0.16.12 |
| `langchain` | 1.5.2 | 1.6.0 |
| `langchain-core` | 1.8.4 | 1.9.5 |
| `langchain-anthropic` | 1.7.12 | 1.9.1 |
| `langchain-ollama` | 1.1.0 | 1.2.0 |
| `langchain-openai` | 1.8.5 | 1.8.10 |
| `langchain-google-genai` | 4.4.3 | 4.6.0 |
| `langchain-text-splitters` | 1.1.3 | 1.2.0 |
| `deepagents` | 0.7.41 | 0.7.51 |
| `google-genai` (arrastrada por `langchain-google-genai`) | 3.1.0 | 3.9.0 |

Sin cambios: `langgraph-prebuilt`, `langchain-protocol`, `langchain-deepseek`, `langchain-qdrant` y el resto del lock. Ninguna otra dependencia se tocó. No hubo cambio de comportamiento del motor: la suite completa pasa sin tocar código de producto, salvo el módulo de trazas.

**Quién importa `orjson` o `meteorjson` en el entorno instalado.** `meteorjson`: `langgraph.store.sqlite` (memoria del perfil), `langgraph_sdk` (cliente, solo se importa) y `langsmith._internal._orjson` (trazas; si `meteorjson` falta, `langsmith` cae a `json`). `orjson`, ya no instalado: `fastapi.responses` (`ORJSONResponse`, que el motor no usa), `qdrant_client.common.response_parsing` y `torch.profiler._cuspy.trace`. Los tres lo importan dentro de `try/except ImportError` y siguen con `pydantic_core` o `json`. Nada importa `orjson` sin tenerlo.

**AC8 · una base escrita por el lock anterior se lee con el nuevo (comprobado una vez de verdad).** Con un entorno temporal creado con `git show HEAD:motor/uv.lock` (`langgraph-checkpoint-sqlite` 3.1.3, `orjson` 3.13.0) se escribió una base con datos ficticios y se leyó, actualizó y borró con el entorno nuevo:
```
leido: {'nombre': 'Ana', 'ciudad': 'Cali ñandú', 'empresa': 'Carvajal "S.A." ☃'}
tras actualizar: {'nombre': 'Ana María', 'ciudad': 'Bogotá', 'empresa': 'Carvajal "S.A." ☃'}
borrados: 3 quedan: {}
migraciones antes y después: 0 1 2 3 4
```
La prueba automática (`tests/test_memoria.py`) reproduce esa base con SQL, sin binario: mismo esquema, migraciones 0 a 4 y el JSON compacto guardado como BLOB; comprueba además que lo que escribe la versión nueva tiene el mismo formato en disco.

**AC6 · `orjson` fuera del lock.** `tests/test_lock_sin_orjson.py` falla si `orjson` aparece como paquete, como dependencia de otro (también extras y grupos de desarrollo) o en `pyproject.toml`; una prueba por lugar. `grep -c '"orjson"' motor/uv.lock` da 0.

**AC9 · auditoría con `[[temporal]]`, bloque real de `ci.yml` (pip-audit 2.10.1):**
```
No known vulnerabilities found
Auditoría en verde: 144 dependencias, 0 excepciones vigentes, 1 temporales vigentes.
exit=0
```
Con un TOML sintético (`meteorjson` vencida y una temporal de un paquete que no está en el lock):
```
ERROR: Dependencia temporal vencida: meteorjson venció el 2026-12-01 (responsable: Daniel Silva). Quítala del lock o renueva con motivo.
ERROR: Temporal que sobra: paquete-inexistente ya no está en el lock. Bórrala de las temporales.
exit=1
```

**AC9 · la API se importa dentro de la imagen.** Imagen del motor construida con `docker build motor` (Docker 28.0.4) y el mismo paso del workflow:
```
$ docker run --rm --network none --entrypoint /app/.venv/bin/python <imagen> -c "import sb_asistente.view.api, importlib.util; assert importlib.util.find_spec('orjson') is None, 'orjson esta instalado en la imagen'; print('API importada')"
API importada                      exit=0
/app/.venv/bin/python · meteorjson 3.13.0 · orjson: no instalado
```
Con una imagen derivada que agrega un paquete `orjson` vacío al venv (segunda revisión):
```
AssertionError: orjson esta instalado en la imagen
con orjson exit=1
```
Con una imagen derivada que borra `meteorjson` del venv (lo que hizo el PR 171 con `orjson`):
```
ModuleNotFoundError: No module named 'meteorjson'    (import meteorjson as orjson, en langgraph_sdk/_async/http.py)
paso nuevo exit=1
prueba de humo anterior (import torch, torchvision, ultralytics, cv2): exit=0   <- por eso la CI no lo vio
```
Las imágenes locales de la prueba se borraron. El workflow `motor-imagen.yml` ya se dispara con `motor/**` (lock, `pyproject.toml`, `src`, `Dockerfile`) y con el propio workflow; `tests/test_api_en_la_imagen.py` lo exige para GitHub (`pull_request` y `push`) y para el job `motor` de GitLab, junto con el paso (`--network none`, python del venv, sin `-e`, `--env-file`, volúmenes ni `|| true`, antes de Trivy y de publicar, solo para el motor en GitLab) y 28 pruebas de debilitamiento (17 de GitHub y 11 de GitLab, incluida la de `orjson`).

**Verificaciones finales (desde `motor/`):** `uv lock --check` (211 paquetes), `ruff check .` y `ruff format --check .` en verde, `pytest --cov --cov-fail-under=85`: 2547 passed, cobertura 94.72 % (suite completa tras los cambios de la revisión de seguridad). Verificadores de `scripts/` (permisos, imports de sectores, validar sectores, CI por sector) en verde y `node --test scripts/*.test.mjs`: 91 pass, 0 fail.
