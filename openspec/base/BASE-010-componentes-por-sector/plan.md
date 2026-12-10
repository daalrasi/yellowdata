# Plan · BASE-010

Cada fase deja el repo funcionando; no hay cambio que dependa de otro sin terminar.

## Fase 1 · Documentación y `sector.json` (sin mover código)
1. Ampliar el esquema de BASE-008 con `stack` y `rag` (R1, R8, R9).
2. Crear o actualizar `sector.json` de seguros, agro y salud con su stack.
3. Actualizar `project.md`: estructura, tabla de arquitectura y **regla 2** («motor común» pasa a «stack propio por sector; compartido solo con dos usos»).
4. Prueba de import entre sectores (R3) aunque hoy pase vacía.
- Riesgo: bajo. Revertir: revertir los archivos de documentación.

### Fase 1 · Cómo quedó
- **Esquema y validación** (también BASE-008 T1): `sectores/sector.schema.json` documenta el formato; `scripts/validar-sectores.mjs` (Node, sin dependencias) lo valida a mano y comprueba además que el `id` coincida con la carpeta, que existan lockfile, corpus, rutas de código, workflow y job, y que `rag.consulta_a` apunte a sectores reales. Pruebas en `scripts/validar-sectores.test.mjs`.
- **Campos nuevos:** `estado`, `stack` (lenguaje, gestor, lockfile, ci, imagen, despliegue, rutas_codigo) y `rag` (coleccion, consulta_a, embeddings). `corpus`, `intenciones` y `fijados` van juntos y solo para sectores con RAG: agro y salud no los declaran (opcionales según el tipo de sector, en vez de listas vacías, para que un sector sin corpus no aparente tener un RAG vacío). Con `estado: en-construccion` el `stack` puede tener `null`, pero todas sus claves deben existir (salud, SAL-001).
- **`rutas_codigo` de seguros:** `motor/`, `sectores/seguros`, y en el sitio lo que solo usa el asistente de seguros: `components/casos`, `components/robot`, `lib/local`, `lib/asistente.ts`, `lib/acceso.ts`, `lib/en-vivo.ts`, `app/casos/asistente-seguros`, `app/api/asistente` y `data/sectores/seguros`. Se verificó con grep que solo esas piezas se importan entre sí y que ningún código común ni agro las usa. Quedaron fuera por ser de uso general o dudoso: `lib/agent-events.ts` (lo usan también `app/api/agent-events`), `lib/sesiones.ts` y `lib/voz.ts` (solo los usa `components/robot`, pero no hay evidencia de que sean propios de seguros), `lib/process-*` y `components/ui/**`. Esto va contra R5 (el sitio no debe tener lógica propia de un sector): declararlo en `rutas_codigo` hace visible ese acoplamiento y lo protege, pero moverlo a `sectores/seguros/` es decisión de una fase posterior.
- **Prueba de imports (R3, AC3):** `scripts/revisar-imports-sectores.mjs` revisa los .ts, .tsx, .mjs, .js y .py de las `rutas_codigo` de cada sector, resuelve `@/` (apps/sitio/) y rutas relativas, y en Python compara contra los paquetes de los demás sectores. Corre en el job `controles-repo` de `ci.yml`.
- **Evidencia de que falla (copia temporal, no el repo):** se copiaron `sectores/`, `apps/sitio/{app,components,lib}` y `motor/src` y se sembraron en agro un import a seguros en TS y otro en Python. Salida, con código de salida 1:
  ```
  2 import(s) entre sectores (BASE-010 R3: un sector no importa código de otro):
    - sector "agro" importa código del sector "seguros": apps/sitio/lib/agro/sembrado-py.py:1 → "sb_asistente.config"
    - sector "agro" importa código del sector "seguros": apps/sitio/lib/agro/sembrado.ts:1 → "@/lib/local/busqueda"
  ```
  Al borrar los dos archivos sembrados, la misma copia volvió a salir con 0 (`Imports OK: 164 archivo(s) de 3 sector(es)`). En el repo real: `Imports OK: 240 archivo(s) de 3 sector(es)`.
- **Endurecimiento tras la revisión de seguridad:**
  - La prueba de imports revisa también `.jsx`, `.cjs`, `.mts` y `.cts`; resuelve `import()`/`require()` con backticks sin `${` y falla como «import dinámico no resoluble» si el argumento no es literal (también `importlib.import_module` y `__import__` en Python). En Python reconoce varias sentencias por línea (`;`), prefijos como `try:` y paquetes de espacio de nombres (carpetas con `.py` sin `__init__.py`).
  - Solo se ignoran `node_modules`, `.next`, `.venv`, `__pycache__` y `.git`. `dist/`, `build/` y `coverage/` se revisan siempre: es más simple que `git check-ignore`, funciona en copias sin git y no deja un hueco donde esconder código; la CI parte de un checkout limpio, así que no da falsos positivos.
  - `compartido/**` se escanea cuando existe y no puede importar ninguna `rutas_codigo` de un sector (R4).
  - **Límite documentado:** el chequeo no es transitivo. La vitrina común (`apps/sitio` fuera de las rutas de sector) no se revisa porque presenta a todos los sectores (R5) y marcaría falsos positivos; un sector que importe un módulo común que importe a otro sector no se detecta. Hay una prueba que fija ese límite. Se compensa con revisión humana y manteniendo la vitrina sin lógica de sector. Otro límite: `quitarComentarios` no entiende strings, así que un `/*` dentro de un texto puede ocultar imports (comentado en el script).
  - `validar-sectores.mjs` exige `sectores/<id>` en `rutas_codigo`, rechaza `.`, `..`, rutas con barra final y una lista de raíces amplias (`apps`, `apps/sitio`, `apps/sitio/lib`, `apps/sitio/components`, `apps/sitio/app`, `sectores`, `scripts`, `.github`, entre otras), y rechaza rutas iguales o anidadas entre sectores. Se eligió lista explícita y no «mínimo 2 segmentos» porque `motor` (1 segmento) es legítima y `apps/sitio/lib` (3) no. Con los `sector.json` actuales no marcó nada: no hubo que ajustarlos.
  - `sector.json` se lee con `lstat`: se rechaza si es enlace simbólico o no es archivo regular, si pesa más de 256 KB, y el error de JSON dice solo «JSON no válido» (sin el mensaje del parser). La prueba de imports usa la misma lectura y sale con 2 si alguna ruta de `rutas_codigo` no es válida.
- **Tareas para Daniel (no se crearon):**
  - Crear `.github/CODEOWNERS` que exija su revisión sobre `sectores/*/sector.json`, `.claude/hooks/` y `.claude/settings.json`: quien cambie `rutas_codigo` o los hooks puede debilitar los controles.
  - Para la fase 4: el filtro de colecciones del RAG se aplica en el servidor (o en el módulo) y lee `rag.consulta_a` desde `sector.json`; nunca lo acepta como argumento del llamante ni del navegador.
- Ni el sitio ni el motor leen `sector.json` (el sitio solo importa `data/sectores/seguros/corpus.json`), así que los campos nuevos no los afectan.

## Fase 2 · CI y Dependabot por sector
1. En `.github/workflows/ci.yml`, un job por sector con filtro por rutas (`paths` o `dorny/paths-filter` fijado por SHA) y auditoría propia (SEC-003). `apps/sitio` sigue con el suyo.
2. `.github/dependabot.yml` con una entrada por directorio y ecosistema.
3. Verificar con dos PR de prueba que cada filtro solo dispara su job.
- Riesgo: una ruta mal puesta deja un sector sin CI. Mitigación: job «verificar-filtros» que falla si un directorio con `sector.json` no tiene job. Revertir: restaurar `ci.yml` anterior.

## Fase 3 · Mover `motor/` a `sectores/seguros/motor/` (decide Daniel)
Se hace en una sola rama, con `git mv` para conservar historial, y solo cuando la fase 2 está verde.
| Pieza | Cambio | Riesgo | Cómo revertir |
|---|---|---|---|
| `motor/Dockerfile` y contexto de build | Nueva ruta de contexto | Imagen que no construye | Revertir el commit; la imagen anterior sigue en el Registry |
| `.github/workflows/ci.yml` | `working-directory` y filtros | CI sin cubrir el motor | Revertir el commit |
| `.gitlab-ci.yml` | Reglas `changes` y contexto de la imagen | Pipeline que no publica | Revertir; publicar a mano desde la rama anterior |
| Espejo y Registry (BASE-002) | Misma imagen `…/motor`; se decide si el nombre cambia a `…/seguros-motor` | Droplet que descarga una etiqueta que ya no existe | Mantener la etiqueta antigua en paralelo una versión; cambiar el nombre solo con Daniel |
| `Makefile`, `deploy/` y `app.env.example` | Rutas relativas | Scripts de despliegue rotos | Revertir; probar con `make -n` primero |
| BASE-005 (demo arriba) | Ruta de la imagen y de los datos | Demo que no arranca | Probar «demo arriba» en una máquina de prueba antes de aprobar |
| Documentación, `AGENTS.md`, skills de `motor/.claude/` | Rutas | Enlaces rotos | Revertir; prueba de enlaces |
- Requiere cambios en el Registry y en GitLab: **los hace o aprueba Daniel**. Nada se ejecuta sin su visto bueno.
- Antes de empezar: tareas del motor en paralelo (ERR-006, ERR-007) cerradas o con rama fusionada, para evitar conflictos.
- Verificación: pruebas del motor, construcción de la imagen, push de prueba al espejo, imagen publicada con el SHA y «demo arriba» en máquina de prueba.

## Fase 4 · Extraer `compartido/rag` (cuando un segundo sector lo necesite)
1. Disparador: un segundo sector (agro o salud) pide RAG; no antes (R4).
2. Extraer BM25 del motor (Python) y de `busqueda.ts` (TS) a `compartido/rag/{py,ts}` con el formato de corpus (R11) y casos de contrato.
3. Implementar la interfaz de tres operaciones, las colecciones por sector y el filtro de colecciones permitidas (R6–R8).
4. Pruebas de aislamiento y de contrato (AC4, AC6) y arnés de evaluación (AC7).
5. Cada sector depende de `compartido/rag` como paquete versionado, no por importación entre sectores. Embeddings solo si el arnés cumple la regla de R10.
- Riesgo: acoplar sectores por el paquete. Mitigación: cambios compatibles y versión fijada por sector. Revertir: cada sector puede volver a su copia anterior por una versión.

## Decisiones y porqué
- Dos implementaciones del RAG con corpus común: respeta el stack de cada sector y evita un servicio extra.
- Un solo disparador para `compartido/` (dos usos): evita abstracciones prematuras.
- BM25 primero: costo casi cero, sin salida de datos y suficiente para fuentes técnicas con vocabulario propio.
