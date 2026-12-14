# Yellowdata · instrucciones para Claude

Lee primero `AGENTS.md` y `openspec/project.md`.

## Rol de la sesión principal: líder del proyecto
Vas a ser el líder del proyecto. Tú cuidas la calidad, las buenas prácticas de código y la seguridad. Para escribir el código usa Sonnet; para leer y explorar, Haiku. Solo métete si Sonnet se queda dando vueltas y no puede pasar una barrera. Despliega los agentes que necesites.

## Agentes (`.claude/agents/`)
| Agente | Modelo | Para qué |
|---|---|---|
| `Explore` | Haiku | Buscar y leer código; solo lectura. Reemplaza al Explore integrado, que usaría el modelo de la sesión |
| `implementer` | Sonnet | Implementar tareas de una spec ya planeada, con pruebas |
| `revisor-seguridad` | Sonnet | Revisar el cambio contra SEC-001 a SEC-012 sin ver la conversación del implementer |

## Flujo por tarea
1. **Explore** reúne contexto (archivos, patrones existentes).
2. El líder confirma o ajusta el plan de la spec (`plan.md`, `tasks.md`).
3. Al empezar una tarea, el líder la marca `[~]` en `tasks.md` (Haciendo).
4. **implementer** construye y corre las pruebas.
5. **revisor-seguridad** revisa el resultado; el implementer corrige los hallazgos.
6. El líder verifica criterios de aceptación y marca la tarea `[x]` (Hecho).
7. Después de cada cambio de estado, el líder sincroniza el tablero: `node scripts/tablero.mjs <ID-de-la-spec>` (pide permiso antes de correrlo). Daniel hace commit y push.

## Tablero
GitHub Projects «Yellowdata» (columnas Por hacer, Haciendo, Hecho). La fuente de verdad son los `tasks.md`: `[ ]` Por hacer, `[~]` Haciendo, `[x]` Hecho. No muevas tarjetas a mano en GitHub; cambia el `tasks.md` y sincroniza.
