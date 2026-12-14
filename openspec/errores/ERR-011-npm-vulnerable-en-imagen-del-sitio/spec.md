# ERR-011 · `npm` vulnerable dentro de la imagen del sitio

> Severidad: media · Responsable: Daniel Silva · Origen: PR daalrasi/yellowdata#154, workflow «Imagen Agro»

## Síntoma
El 2026-12-14, en el PR de `develop` a `main`, el job «Imagen Agro (build y Trivy)» falla: Trivy encuentra 35 vulnerabilidades con corrección disponible (34 altas y 1 crítica). Todas están en `/usr/local/lib/node_modules/npm/`. La aplicación (`/app`) y los paquetes de Alpine salen con cero.

## Impacto y severidad
- **Riesgo directo bajo:** el contenedor arranca con `node server.js`, sin root, y no ejecuta `npm`. Pero deja a un atacante que logre entrar herramientas para descargar y ejecutar paquetes.
- **Bloquea AGR-004:** sin escaneo en verde, la imagen de agro no se publica.
- **La imagen `sitio` está expuesta igual y nadie lo veía:** sale del mismo Dockerfile, y GitLab la publica en el Registry sin escanearla (SEC-003 T4).

## Causa raíz
- `node:22-alpine` trae `npm`, `corepack` y `yarn`. La etapa final del Dockerfile parte de esa imagen y los conserva, aunque solo hacen falta para compilar.
- La imagen base va por etiqueta, no por digest: su contenido cambia sin que cambie el repo.
- «Imagen Agro» solo corre en PR que tocan ciertas rutas y en `main`, nunca en el push a `develop`. Como todo se subió directo a `develop`, el fallo apareció hasta el PR a `main`.
- ERR-009 corrigió lo mismo en el motor (`pip`, digest y escaneo), pero no se extendió a las demás imágenes.

## Corrección
1. Quitar `npm`, `npx`, `corepack` y `yarn` de la etapa final de `apps/sitio/Dockerfile`.
2. Fijar `node:22-alpine` por digest en las tres etapas.
3. Escanear con Trivy la imagen `sitio` en GitLab antes del push, con las mismas reglas que `motor`.

## Control preventivo
- La CI comprueba, dentro de la imagen construida, que esas herramientas no existen.
- Una prueba falla si algún Dockerfile del repo usa una imagen base sin digest, o si algún job de `.gitlab-ci.yml` publica una imagen sin escanearla antes.
- «Imagen Agro» corre también en el push a `develop` y cada semana, sin publicar.

## Lección portable
L-011 · La imagen final lleva solo lo que se ejecuta: las herramientas de compilación se quedan en la etapa de build. Y una corrección de seguridad se aplica a todas las imágenes que construye el repo (motor, sitio y agro) y al Caddy de agro, no solo a la que falló.

## Seguridad
- **SEC-003 R6:** usuario no root, base mínima y escaneo antes de publicar, ahora en todas las imágenes que construye el repo (motor, sitio y agro) y con el Caddy de agro fijado por digest. Los compose de `motor/deploy` (Caddy sin digest y etiquetas `latest`) no se tocan aquí: se corrigen en BASE-005, antes de publicar el motor.
- **El escaneo no se puede cegar:** Trivy corre desde una carpeta vacía y sin variables `TRIVY_*` (ni un `.trivyignore`, un `trivy.yaml` o una variable del proyecto de GitLab lo callan), y una prueba falla si se versiona un archivo de configuración de Trivy.

## Riesgos aceptados
- **npm sigue en las capas base:** borrar npm en la etapa final no lo quita de las capas heredadas de la imagen base; sigue en el historial de la imagen, pero no es accesible al ejecutar (no hay archivos ni enlaces en el sistema de archivos final). Trivy escanea el sistema de archivos final y sale limpio.
- **Protección de `registry-agro` y de las etiquetas `v*`:** que `publicar` solo corra en `main` y `v*` lo garantiza el workflow, pero la protección del environment `registry-agro` (revisores y ramas) y del ruleset de etiquetas `v*` en GitHub es de AGR-004 T4/T11 (Daniel) y debe existir antes de poner los secretos del Registry.
- Publicar sigue limitado a `main` y a las etiquetas `v*`; correr en `develop` o por horario nunca usa credenciales del Registry.

## Criterios de aceptación
- **AC1** · Trivy, con las reglas de la CI (desde una carpeta vacía y sin variables `TRIVY_*`) (HIGH y CRITICAL con corrección), termina con cero hallazgos en la imagen de agro y en la del sitio completo.
- **AC2** · En la imagen final no existen `npm`, `npx`, `corepack`, `yarn` ni `yarnpkg`, y el contenedor queda sano sirviendo la demo.
- **AC3** · La prueba falla si se quita el digest de una imagen base o el escaneo de un job de GitLab.
- **AC4** · «Imagen Agro» corre en `develop` y por horario sin ejecutar el job `publicar`.

## Origen
Lo encontró el líder el 2026-12-14 al revisar la CI del PR a `main`.
