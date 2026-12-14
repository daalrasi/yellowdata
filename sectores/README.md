# Paquetes por sector

Cada sector es una carpeta con lo que necesita su demo:

| Archivo | Para qué |
|---|---|
| `sector.json` | Nombre, estado, fuentes públicas, intenciones y fragmentos fijados del modo local, stack propio y reglas del RAG (ver abajo) |
| corpus | Texto público en fragmentos. El sitio lo lee de `apps/sitio/data/sectores/<sector>/corpus.json`, que genera `apps/sitio/scripts/corpus-desde-gold.mjs` |
| datos sintéticos | Clientes, pólizas o casos inventados para las demos (sin datos reales de personas) |

Seguros es el primer sector y la plantilla de los demás.

## Campos de `sector.json`
El formato está en [`sector.schema.json`](sector.schema.json) (documentación) y lo valida `node scripts/validar-sectores.mjs`, también en la CI. Falla con el sector, el campo y el motivo si falta el archivo o un campo obligatorio, si un valor no es válido, si el `id` no coincide con la carpeta o si hay campos desconocidos. Las rutas (`corpus`, `stack.lockfile`, `stack.rutas_codigo`, `stack.ci`) deben existir.

| Campo | Obligatorio | Qué es |
|---|---|---|
| `id` | sí | Igual al nombre de la carpeta |
| `nombre`, `caso` | `nombre` sí | Nombre del sector y de su demo |
| `estado` | sí | `demo`, `en-construccion` o `produccion` |
| `fuentes` | sí | URLs https públicas del corpus; lista vacía si solo hay datos sintéticos |
| `corpus`, `intenciones`, `fijados` | solo con RAG | Van juntos: si hay `corpus`, `intenciones` (no vacía) y `fijados` son obligatorios; sin `corpus` no se declaran (agro y salud no los tienen) |
| `stack` | sí | `lenguaje`, `gestor`, `lockfile` (ruta desde la raíz), `ci` (`{workflow, job}` o lista de ellos), `imagen` (nombre o `null`), `despliegue` y `rutas_codigo`. Todas las claves deben existir; con `estado: en-construccion` pueden ser `null` mientras no se decidan |
| `rag` | sí | `coleccion` (el id del sector, o `null` si aún no tiene corpus), `consulta_a` (otros sectores cuya colección puede consultar; por defecto `[]`) y `embeddings` (por defecto `false`) |

`stack.rutas_codigo` lista las carpetas o archivos que son código propio del sector. Reglas del validador: debe incluir `sectores/<id>`; las rutas son relativas, sin `.`, `..` ni barra final; no puede ser una raíz amplia (`apps`, `apps/sitio`, `apps/sitio/lib`, `apps/sitio/components`, `apps/sitio/app`, `sectores`, `scripts`, `.github`, etc.); y dos sectores no pueden declarar la misma ruta ni una dentro de la otra. Además, `sector.json` debe ser un archivo regular (no un enlace simbólico) de menos de 256 KB.

**CI por sector:** la CI corre por rutas (`.github/filtros-sectores.yml`). Si agregas una ruta a `stack.rutas_codigo`, agrégala también al filtro de tu sector, y un lockfile nuevo necesita su entrada en `.github/dependabot.yml`; `node scripts/verificar-ci-sectores.mjs` falla si falta cualquiera. El único check obligatorio en GitHub es `ci-ok` («CI completa»).

La prueba `node scripts/revisar-imports-sectores.mjs` falla si el código de un sector importa algo de las `rutas_codigo` de otro (BASE-010 R3), si `compartido/**` importa algo de cualquier sector (R4) o si hay un `import()`/`require()`/`importlib` con argumento que no es un literal (no se puede verificar a dónde apunta). El código común sí se puede importar.

**Límite del chequeo:** solo revisa los archivos dentro de las `rutas_codigo` de cada sector y `compartido/`. La vitrina común (`apps/sitio` fuera de esas rutas) queda fuera, porque su trabajo es presentar a todos los sectores (BASE-010 R5) y revisarla marcaría falsos positivos. Por eso no es transitivo: si un sector importa un módulo común que importa a otro sector, la prueba no lo detecta. Se cubre con la revisión humana en el PR y manteniendo la vitrina sin lógica de sector.
