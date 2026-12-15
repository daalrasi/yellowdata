# BASE-010 · Componentes y stack propios por sector, con RAG compartido

> Story points: **8** · Responsable: Daniel Silva · Depende de: BASE-008, BASE-009 · Relacionada: BASE-002, BASE-005, SEC-003, SEC-012, ERR-006

## Problema
- `motor/` se presenta como el «motor común», pero hoy es el asistente del sector seguros: el paquete `sb_asistente` hace scraping de una aseguradora y RAG sobre pólizas. Los demás sectores no lo usan: la demo agro es estática en el navegador (AGR-002) y salud aún no existe.
- No todos los sectores usan el mismo stack (Python con agentes, Next.js estático, un futuro Postgres con operadores). Forzarlos a un solo motor mezcla dependencias, amplía la superficie de ataque de cada uno y hace que una vulnerabilidad en las dependencias de un sector bloquee la CI de los demás (ERR-006).
- La regla 2 de `project.md` («motor común con paquete por sector») ya no describe la realidad.
- Cuando dos sectores necesiten RAG, la tentación será copiar el código o mezclar sus documentos en un solo índice, lo que degrada la relevancia, rompe el aislamiento (SEC-012) y mezcla fuentes con licencias distintas.

## Objetivo
Que cada sector tenga sus propios componentes, su propio stack y su propia cadena de CI y despliegue, y que lo que dos o más sectores comparten (primero el RAG) viva en un lugar común, con el conocimiento separado por sector.

## Decisiones (Daniel)
1. **Cada sector, su stack.** Los sectores no comparten motor por defecto. `motor/` pasa a ser el motor del sector seguros.
2. **RAG compartido, conocimiento separado.** Un motor de RAG común, con una colección o corpus por sector. La búsqueda entre sectores solo se activa de forma explícita y permitida (ejemplo: agro consulta la colección de seguros para «seguro agrícola»). Nunca un índice mezclado.
3. **BM25 primero.** Los embeddings se agregan solo al sector donde una evaluación demuestre mejora. La producción de seguros usa BM25 (ERR-006).

## Estructura objetivo
```
apps/sitio/            vitrina común (Next.js, Hostinger): presenta los sectores y su modo local
sectores/<id>/         stack propio por sector; sector.json declara su stack
  seguros/motor/       hoy motor/
  agro/                plataforma (hoy en el sitio; AGR-003 y AGR-004)
compartido/            solo lo que usan 2 o más sectores
  rag/                 primer candidato
```

## Requisitos
### Sectores
- **R1** Cada sector DEBE declarar su stack en `sectores/<id>/sector.json` (campo `stack`: lenguaje, gestor de dependencias, lockfile, ruta de la CI, imagen y destino de despliegue). El esquema de BASE-008 se amplía y se valida en la CI.
- **R2** Cada sector DEBE tener su propio lockfile, su job de CI con filtro por rutas, su auditoría de dependencias (SEC-003), su entrada en Dependabot y su despliegue.
- **R3** Un sector NO DEBE importar código de otro. Verificado por una prueba automática que revisa los imports.
- **R4** Algo DEBE entrar a `compartido/` solo cuando lo usan dos sectores; antes vive en el sector que lo creó.
- **R5** `apps/sitio` DEBE seguir siendo la vitrina común y el modo local; no contiene lógica propia de ningún sector más allá de presentarlo.

### RAG compartido (`compartido/rag`)
- **R6** Interfaz mínima de tres operaciones: **indexar** un corpus de un sector, **buscar** en una o varias colecciones permitidas y **citar** fuentes (cada resultado trae `sector`, `fuente`, `url` o ruta y `fragmento_id`).
- **R7** Una colección por sector (`<sector>`), con identificador y licencia de sus fuentes en su manifiesto. No existe índice global.
- **R8** La búsqueda recibe la lista explícita de colecciones permitidas. Sin lista, busca solo en la del sector que llama. Buscar en otro sector exige que el sector que llama lo declare en `sector.json` (`rag.consulta_a`) y queda registrado en la telemetría.
- **R9** La primera implementación DEBE ser BM25. Los embeddings son un complemento opcional por sector: se activan con `rag.embeddings` en `sector.json` y solo con una evaluación que demuestre mejora (R10).
- **R10** DEBE existir un arnés de evaluación por sector: un conjunto de preguntas con los fragmentos esperados, y métricas (acierto en los 3 y 5 primeros, MRR) para BM25 y para BM25 más embeddings. La regla de decisión es: se agregan embeddings a un sector solo si mejoran el acierto en los 5 primeros en al menos 10 puntos porcentuales sobre BM25 con un conjunto de al menos 30 preguntas.
- **R11** Formato de corpus común (JSONL con `id`, `sector`, `fuente`, `url`, `licencia`, `texto`), de modo que dos implementaciones lean el mismo corpus.
- **R12** Un corpus compartido NO DEBE contener datos de ningún operador ni de usuarios; solo fuentes públicas o contenido de Yellowdata con licencia que lo permita.

### Lenguaje del RAG compartido: decisión propuesta
**Dos implementaciones con el mismo formato de corpus y las mismas pruebas de contrato**, no una sola:
- **Python** (donde corre el motor, p. ej. seguros): BM25 ya existe en el motor; se extrae sin reescribir.
- **TypeScript** (donde corre el sitio y la demo agro, en el navegador): `apps/sitio/lib/local/busqueda.ts` ya implementa BM25 en TS y no hay servidor.
- Porqué: obligar a una sola lengua obligaría a que el sitio estático llame a un servicio (costo, disponibilidad y superficie de ataque) o a que el motor Python corra en el navegador. Con un formato de corpus y un conjunto de casos de contrato compartidos, ambas dan los mismos resultados, y las pruebas lo verifican. Alternativa descartada por ahora: una sola implementación en Python detrás de una API; es válida si más adelante un sector con servidor (salud) lo necesita, y no cierra esta decisión.

### Costos (orden de magnitud; los precios se confirman antes de decidir)
| Opción | Costo | Requisitos y riesgos |
|---|---|---|
| BM25 (Python o TS) | Casi cero: corre dentro del proceso existente | Sin llaves, sin salida de datos. Menos eficaz con sinónimos y preguntas en lenguaje libre |
| Embeddings locales | Un servidor permanente con más RAM (en el orden de varios GB) y su costo mensual de máquina | Sin salida de datos; incompatible con el Droplet temporal de BASE-005 si se quiere latencia baja |
| Embeddings por API | Poco por consulta e indexado único, pero recurrente | El texto sale a un tercero (revisar SEC-010) y requiere llave en secretos (SEC-003) con límite de gasto |
| Base vectorial administrada | Opcional; suele tener plan gratuito limitado y luego cobro mensual | Otro proveedor con datos; solo si el volumen lo justifica |

Los valores concretos no se fijan en esta spec: se confirman con la lista de precios vigente antes de activar cualquier opción de pago.

## Fuera de alcance
Mover código ahora (solo la fase 3, con aprobación de Daniel), crear embeddings, elegir proveedor de vectores, y la plataforma agro con usuarios reales (AGR-001 fase 1).

## Seguridad
- **Riesgos que toca:** fuga entre sectores y entre operadores (SEC-012), cadena de suministro por dependencia y por sector (SEC-003), datos enviados a terceros por embeddings (SEC-010), inyección por documentos recuperados (SEC-006), secretos al mover pipelines y Registry (SEC-003, BASE-002).
- **Controles:**
  - La búsqueda solo ve las colecciones permitidas (R8); el filtro se aplica en el servidor o en el módulo, nunca desde un parámetro del navegador.
  - Ningún dato de un operador en un corpus compartido (R12); los datos de operadores van en su propia base con RLS (SEC-012), fuera del RAG compartido.
  - Auditoría de dependencias por sector, de modo que un hallazgo en uno no oculta ni bloquea al otro, pero ninguno se omite (R2).
  - Los fragmentos recuperados se tratan como datos, no como instrucciones (SEC-006).
  - La migración de la fase 3 conserva SHA fijados de acciones y gitleaks; las llaves del Registry no cambian de lugar.

## Criterios de aceptación
- **AC1** · Cada sector existente tiene `sector.json` con `stack` válido según el esquema; la CI falla con mensaje claro si falta o es inválido.
- **AC2** · Cada sector tiene lockfile, job de CI con filtro por rutas, auditoría y entrada de Dependabot; un cambio en `sectores/agro/**` no ejecuta el job de seguros y viceversa; verificado en una ejecución de la CI.
- **AC3** · Prueba automática: ningún archivo de un sector importa código de otro sector.
- **AC4** · Seguridad: prueba automática de que una búsqueda con colecciones permitidas `[A]` no devuelve fragmentos de la colección `B`, ni con consultas diseñadas para coincidir con `B`; y de que una colección no declarada en `rag.consulta_a` es rechazada.
- **AC5** · Seguridad: ninguna prueba ni corpus compartido contiene datos de operadores o personas reales (revisión con gitleaks y una prueba sobre el esquema del corpus).
- **AC6** · Las implementaciones Python y TS de BM25 devuelven el mismo orden de resultados en el conjunto de contrato.
- **AC7** · El arnés de evaluación produce un informe por sector y aplica la regla de R10.
- **AC8** · Tras la fase 3, las pruebas del motor, la construcción de la imagen y su publicación en el Registry funcionan con la nueva ruta, y la demo en vivo (BASE-005) arranca igual.
- **AC9** · `project.md` describe la nueva estructura y la regla 2 revisada.

## Notas
La regla 2 de `project.md` ya se revisó según esta spec (fase 1, T1): «stack propio por sector; algo pasa a `compartido/` solo cuando lo usan dos sectores». ERR-006 mantiene BM25 en producción de seguros.
