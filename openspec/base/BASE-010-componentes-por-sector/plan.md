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
  - Crear `.github/CODEOWNERS` que exija su revisión sobre `sectores/*/sector.json`, `.claude/hooks/` y `.claude/settings.json`: quien cambie `rutas_codigo` o los hooks puede debilitar los controles. **Ampliado en la fase 2:** también `.github/**` (workflows, `filtros-sectores.yml`, `dependabot.yml`), `scripts/**` (los verificadores y sus pruebas) y `.gitlab-ci.yml`; sin eso, un PR puede debilitar el control y sus pruebas a la vez (ver «Fase 2 · Cómo quedó»). Activar «Require review from Code Owners» en la protección de rama.
  - Para la fase 4: el filtro de colecciones del RAG se aplica en el servidor (o en el módulo) y lee `rag.consulta_a` desde `sector.json`; nunca lo acepta como argumento del llamante ni del navegador.
- Ni el sitio ni el motor leen `sector.json` (el sitio solo importa `data/sectores/seguros/corpus.json`), así que los campos nuevos no los afectan.

## Fase 2 · CI y Dependabot por sector
1. En `.github/workflows/ci.yml`, un job por sector con filtro por rutas (`paths` o `dorny/paths-filter` fijado por SHA) y auditoría propia (SEC-003). `apps/sitio` sigue con el suyo.
2. `.github/dependabot.yml` con una entrada por directorio y ecosistema.
3. Verificar con dos PR de prueba que cada filtro solo dispara su job.
- Riesgo: una ruta mal puesta deja un sector sin CI. Mitigación: job «verificar-filtros» que falla si un directorio con `sector.json` no tiene job. Revertir: restaurar `ci.yml` anterior.

### Fase 2 · Cómo quedó
- **Filtros en un archivo aparte** (`.github/filtros-sectores.yml`, usado por `dorny/paths-filter@ceb8a2b…` (v4.0.3, por SHA) con `filters:` como ruta). Se eligió esto y no filtros en línea dentro de `ci.yml` porque el archivo tiene un formato mínimo (nombre y lista de patrones) que `scripts/verificar-ci-sectores.mjs` lee sin dependencias; leer el YAML de un paso de `ci.yml` exigiría un parser completo o regex frágiles. Cada filtro incluye `.github/workflows/ci.yml` y el propio archivo de filtros (el verificador lo exige).
- **Los filtros de un PR salen de la rama base, no del PR** (hallazgo alto de la revisión de seguridad): si no, un PR podría editar `.github/filtros-sectores.yml` para que sus propios jobs queden «skipped». El job `cambios` trae la base con `git fetch --depth=1` (el nombre de la rama pasa por `env`), guarda `git show origin/<base>:.github/filtros-sectores.yml` como `filtros-base.yml` en el workspace y `paths-filter` lee esa ruta relativa (el modo de ruta relativa es el documentado; no se usó una ruta absoluta para no depender de si la acción la admite). Si la base aún no tiene el archivo (el PR que lo introduce), no hay filtro y corre todo. Una salida vacía (filtro que la base aún no define) también corre el job: solo un `false` explícito lo omite. Consecuencia: un cambio a los filtros rige desde el PR siguiente, y el PR que los cambia se prueba con los viejos (más el run completo del push a main o develop).
- **Límite que el filtro no resuelve:** el workflow, el verificador y sus pruebas corren desde el PR, así que un PR puede debilitarlos (por ejemplo quitar `if` de un job o la verificación de `controles-repo`). Solo lo impiden CODEOWNERS y la protección de rama sobre `.github/**`, `scripts/**` y `.gitlab-ci.yml` (tarea de Daniel, arriba, y T7). Mientras eso no exista, la revisión humana de esos archivos es obligatoria.
- **Mapa de filtros a jobs** (el job `cambios` expone una salida por filtro):

  | Filtro | Cubre | Jobs que dispara |
  |---|---|---|
  | `seguros` | `motor/**`, `sectores/seguros/**`, las `rutas_codigo` de seguros en el sitio y, fuera del motor, lo que leen sus pruebas: `.gitlab-ci.yml` y `.github/workflows/**` | `motor` (incluye su `uv sync`, `pip-audit --extra vision`, ruff y pytest) |
  | `agro` | `rutas_codigo` de agro, `apps/sitio/package-lock.json`, `apps/sitio/Dockerfile`, `sectores/agro/**` | `sitio`, `e2e`, `scripts-agro` |
  | `sitio` | `apps/sitio/**` y `deploy/agro/**` (la prueba `solo-agro.test.ts` lee `deploy/agro/Caddyfile`) | `sitio`, `e2e` |
  | `scripts` | `deploy/agro/**` | `scripts-agro` |
  | (ninguno) | — | `secretos` (gitleaks) y `controles-repo` corren siempre |

  `sitio` y `e2e` corren si cambia `sitio` o `agro`: agro vive dentro de `apps/sitio` y comparte su lockfile, así que su auditoría (`npm audit`), lint, tipos, pruebas, build y e2e son los del job `sitio` y `e2e` (lo declara `sectores/agro/sector.json`). Lo mismo para la auditoría de seguros: el job `motor` audita con `uv export --extra vision | pip-audit`. Se confirmó que cada sector tiene su auditoría en el job que declara. No se creó la salida `controles` del diseño: `controles-repo` corre siempre (es barato y protege a los propios filtros), así que no necesita filtro.
- **Cuándo se filtra:**
  - `pull_request`: se filtra por rutas.
  - `push` a main o develop, `schedule` y `workflow_dispatch` (se agregó este disparador para poder lanzar la CI completa a mano): corre todo. En push es la red de seguridad si un filtro quedara mal, y evita depender del commit anterior (`before` es nulo en una rama nueva y puede no existir tras un force-push, y con la base por defecto de `paths-filter` en develop compararía contra main). Sigue sin correr `e2e`, `scripts-agro` ni `controles-repo` en `schedule`, como antes: el cron solo audita dependencias y busca secretos.
  - Las salidas se calculan en un paso con `env:` (sin `${{ }}` dentro de `run:`); el job `cambios` pide solo `contents: read` y `pull-requests: read`.
- **`ci-ok`** (job final, «CI completa»): `if: always()` y `needs` con todos los jobs; exige `success` en `cambios` y `secretos` (y en `controles-repo`, salvo en `schedule`, donde no corre) y acepta `skipped` solo en `motor`, `sitio`, `e2e` y `scripts-agro` (los que el filtro o el cron pueden omitir). Cualquier otro resultado (failure, cancelled o un `skipped` inesperado) lo hace fallar; también falla si `needs` llega vacío o no es un objeto (`test -n` y `jq -e`). Los omitidos por el filtro no dejan el PR pendiente. Es el **único check que debe marcarse como obligatorio** y reemplaza a «Motor (Ruff + Pytest)» y «Sitio (lint, tipos, pruebas y build)», que ahora pueden quedar «skipped» y por eso ya no sirven como requeridos.
- **Dependabot:** se agregó `docker` para `/apps/sitio` (la imagen de agro sale de ese Dockerfile). Queda una entrada por cada directorio de lockfile y de Dockerfile de los sectores: `npm` `/apps/sitio`, `uv` `/motor`, `docker` `/motor`, `docker` `/apps/sitio`.
- **Verificación automática (`scripts/verificar-ci-sectores.mjs`, con pruebas, en `controles-repo`):** por cada sector con estado distinto de `en-construccion`, (1) cada job de `stack.ci` que esté en `ci.yml` tiene `if` con una salida de `cambios`, el filtro existe, `cambios` la declara y cubre todas las `rutas_codigo`, el lockfile y `ci.yml`; (2) el directorio del lockfile tiene su entrada de Dependabot con el ecosistema de `stack.gestor` (y `docker` si hay un Dockerfile ahí). Además exige que `ci-ok` liste en `needs` todos los jobs de `ci.yml` (un job nuevo fuera de `ci-ok` podría fallar sin bloquear). Reglas añadidas tras la revisión de seguridad:
  - El `if` de cada job con filtro debe estar en una sola línea y ser exactamente `needs.cambios.outputs.X == 'true'`, unidos solo con `||`, opcionalmente dentro de `github.event_name != 'schedule' && (...)`. Se rechazan `!=`, `== 'false'`, `&&` entre salidas, `if` multilínea y comentarios. El job debe tener `needs: cambios`.
  - Todo filtro usado por un job debe incluir `.github/workflows/ci.yml` y `.github/filtros-sectores.yml`.
  - `cambios` y `secretos` no pueden tener `if`; `controles-repo` solo el del cron; `cambios` debe leer `filtros-base.yml` (la copia de la base).
  - **Archivos externos que leen las pruebas:** una lista declarada a mano en el verificador (`ARCHIVOS_EXTERNOS`: para `seguros`, `.gitlab-ci.yml` y los workflows de `motor/tests/test_despliegue.py`; para `sitio`, `deploy/agro/Caddyfile` de `solo-agro.test.ts`) exige que el filtro correspondiente los incluya. No se puede deducir del código, así que quien agregue una prueba que lea un archivo fuera de su sector debe agregarlo a esa lista y al filtro; la revisión humana cubre lo que se olvide.
  - Límites: los jobs de `motor-imagen.yml` y `agro-imagen.yml` usan su propio `paths:` nativo y solo se valida que existan; el parser es mínimo y rechaza lo que no entiende (patrones con `!` o comodines, `directories:` en Dependabot).
- **Límites de `paths-filter` en PR (documentados, sin mitigar en el filtro):** la API de GitHub devuelve como máximo 3000 archivos por PR; en un PR más grande el filtro podría no ver un archivo y omitir un job. La acción no expone el número de archivos cambiados (solo qué filtros coincidieron), así que no se puede forzar «todo en true» por tamaño. Los renombres se evalúan por la ruta nueva, según la API: mover un archivo fuera de la carpeta de un sector puede no disparar el job del sector de origen. Se compensa con que el push a main o develop corre todo, y con revisar a mano los PR muy grandes o que muevan archivos entre sectores.
- **No se pudo probar en local:** `act` no está instalado y de todos modos no ejecuta `paths-filter` contra un PR real. Se validó el YAML, que todas las acciones estén por SHA y que no haya `${{ }}` en `run:` (la prueba `motor/tests/test_despliegue.py` ahora incluye `ci.yml`). La verificación real es T7.
- **Instrucciones para Daniel (T7):**
  1. Abrir un PR de prueba hacia `develop` que toque **solo** `apps/sitio/lib/agro/` (o `sectores/agro/`). Esperado: corren `cambios`, `secretos`, `sitio`, `e2e`, `scripts-agro`, `controles-repo` y `ci-ok`; `motor` aparece «skipped».
  2. Abrir otro PR que toque **solo** `motor/` (por ejemplo un comentario en un archivo del paquete). Esperado: corren `cambios`, `secretos`, `motor`, `controles-repo` y `ci-ok`; `sitio`, `e2e` y `scripts-agro` aparecen «skipped». En ambos casos `ci-ok` debe quedar verde.
  3. Opcional: un PR que solo toque `deploy/agro/` debe correr solo `scripts-agro`. Un PR de solo documentación no corre ningún job de sector y `ci-ok` queda verde.
  4. Reglas de rama (creadas el 2026-12-14 en Settings → Rules): `main` solo recibe PR con **«CI completa»** (`ci-ok`) en verde, sin aprobaciones obligatorias, y no se puede borrar ni forzar; `develop` acepta push directo, pero no se puede borrar ni forzar. Los PR hacia `develop` corren la CI, aunque el check no es obligatorio allí.
  4b. `.github/CODEOWNERS` con «Require review from Code Owners» queda para cuando haya un segundo revisor: GitHub no deja aprobar los PR propios y hoy Daniel es la única persona con acceso. Prueba de seguridad: en un PR de prueba, borrar `apps/sitio/**` y `motor/**` de `.github/filtros-sectores.yml` y tocar solo `motor/`: `motor` debe correr igual (se usan los filtros de la base).
  5. Si algún PR no corre lo esperado, corregir `.github/filtros-sectores.yml` y volver a probar; para revertir, restaurar `ci.yml` anterior y los dos checks obligatorios.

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
