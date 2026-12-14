# Plan · ERR-010

1. **Trazas de LangSmith.** Una función en el motor que, si `orjson` es ≤ 3.13.0 y las trazas están pedidas, las apaga antes de que `langsmith` lea el entorno y lo registra en el log. Se llama desde todos los puntos de entrada que construyen el agente (API, CLI y RPC).
2. **Memoria.** `PerfilStore.guardar` valida que cada valor sea `str`.
3. **Excepciones.** `motor/auditoria-excepciones.toml`, una entrada por aviso con `id`, `paquete`, `motivo`, `aprobado_por` y `vence`.
4. **Control.** `motor/scripts/auditar_dependencias.py`, sin dependencias nuevas, con sus pruebas.
5. **CI.** El paso de auditoría de `ci.yml` genera el JSON de `pip-audit` y se lo pasa al script.
6. **Lección L-010** en el catálogo.

## Alternativas descartadas
- **Bajar `orjson`:** todas las versiones admitidas están afectadas.
- **Un módulo propio que se haga pasar por `orjson`:** habría que mantener una copia falsa de una librería, y un fallo ahí sería difícil de ver.
- **Reemplazar `SqliteStore`:** no elimina `orjson`, porque `langgraph_sdk` lo importa igual, y la memoria no activa ninguno de los fallos.
- **`--ignore-vuln` directo en la CI:** no vence ni avisa cuando aparece la corrección.

## Cuando salga la corrección
1. `cd motor && uv lock --upgrade-package orjson`
2. Borrar las entradas de `auditoria-excepciones.toml`.
3. Quitar el bloqueo de las trazas, o dejar que se levante solo por la versión.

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
- **Excepciones atadas a la versión.** Campo `version = "3.13.0"` obligatorio; un orjson 3.13.1 todavía vulnerable falla la CI con un mensaje que manda a revisar la excepción y `ORJSON_ULTIMA_AFECTADA`. Una prueba exige que la constante coincida con la versión del TOML.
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
