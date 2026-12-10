# BASE-009 · Skills y agentes para construir sectores

> Story points: **5** · Responsable: Daniel Silva · Depende de: BASE-008, SEC-001

## Problema
Cada sector nuevo repite el mismo trabajo: investigar el sector, crear su paquete, generar datos sintéticos, armar la micro app demo, escribir sus specs y revisar la seguridad. Hecho a mano o con prompts distintos cada vez, el resultado cambia de calidad de un sector a otro.

## Decisión
**No una skill por sector, sino skills por tarea más el conocimiento del sector como datos.**
- Una skill por sector duplicaría las mismas instrucciones (crear paquete, micro app, seguridad) y se desactualizarían por separado.
- Lo propio de cada sector (regulación, actores, glosario, flujos típicos, fuentes públicas) vive en `sectores/<id>/conocimiento.md`, y las skills genéricas lo leen.
- Una skill específica de sector solo se crea si ese sector tiene un procedimiento que no se repite en otros (por ejemplo, certificados ICA e INVIMA en agro), y se documenta por qué.

## Requisitos
- **R1** Skills del repo en `.claude/skills/` (versionadas con el código), «limpias»: solo instrucciones; lo ejecutable va como código del proyecto en `scripts/`, con pruebas.
- **R2** Skill **`escribir-spec`**: crea una spec en el formato de `project.md`, con sección «Seguridad» y criterios de aceptación verificables.
- **R3** Skill **`construir-sector`**: a partir de `sectores/<id>/conocimiento.md` crea o completa el paquete (`sector.json`, corpus, datos sintéticos), la micro app demo en modo local y las specs `<ID>-001` del sector.
- **R4** Skill **`datos-sinteticos`**: genera datos realistas y reproducibles (semilla fija) sin datos de personas reales, con su generador como código del proyecto.
- **R5** Skill **`revisar-seguridad`**: revisa un cambio contra SEC-001 a SEC-012 y entrega hallazgos con severidad y archivo.
- **R6** **Agentes en `.claude/agents/`** con modelo por rol: `Explore` (Haiku, solo lectura; se llama así para reemplazar al integrado), `implementer` (Sonnet, construye con R2–R4 y corre pruebas) y `revisor-seguridad` (Sonnet, solo lectura, usa R5 y no ve la conversación del implementer). La sesión principal actúa como líder: cuida calidad y seguridad e interviene solo si el implementer se atasca (`CLAUDE.md`).
- **R7** Ningún agente hace commits, push ni despliegues (AGENTS.md); todo termina en cambios listos para revisión humana.
- **R8** Toda demo de un sector vive dentro de `/sectores/<id>` con el Navbar y el Footer del sitio; nunca en una ruta aislada. `escribir-spec` lo exige en las specs de demos y `construir-sector` genera la demo dentro de esa sección y la agrega a la prueba e2e de «Navbar presente» (ERR-005, L-005).

## Seguridad
- Las skills nunca piden ni escriben secretos o datos personales reales.
- `revisar-seguridad` se ejecuta antes de que Daniel apruebe cualquier PR de un sector.

## Criterios de aceptación
- **AC1** · Con `construir-sector` y un `conocimiento.md` de salud se obtiene SAL-001 funcionando en modo local, sin editar a mano más que el conocimiento.
- **AC2** · `revisar-seguridad` detecta en un cambio de prueba un IDOR y una llave expuesta sembrados a propósito.
