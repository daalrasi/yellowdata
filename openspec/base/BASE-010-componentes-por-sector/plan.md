# Plan · BASE-010

Cada fase deja el repo funcionando; no hay cambio que dependa de otro sin terminar.

## Fase 1 · Documentación y `sector.json` (sin mover código)
1. Ampliar el esquema de BASE-008 con `stack` y `rag` (R1, R8, R9).
2. Crear o actualizar `sector.json` de seguros, agro y salud con su stack.
3. Actualizar `project.md`: estructura, tabla de arquitectura y **regla 2** («motor común» pasa a «stack propio por sector; compartido solo con dos usos»).
4. Prueba de import entre sectores (R3) aunque hoy pase vacía.
- Riesgo: bajo. Revertir: revertir los archivos de documentación.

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
