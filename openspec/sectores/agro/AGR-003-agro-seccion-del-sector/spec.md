# AGR-003 · Agro como sección del sector dentro del sitio

> Story points: **5** · Responsable: Daniel Silva · Depende de: AGR-002 · Corrige: ERR-005

## Problema
La demo de la Plataforma Agro está en `/apps/agro`, aislada: sin el Navbar ni el Footer de Yellowdata, con un encabezado propio y fuera de cualquier página de sector. Se ve como otra web y quien llega por enlace directo no sabe que es de Yellowdata.

## Objetivo
Que Agro sea una sección del sitio en `/sectores/agro`, con la navegación de Yellowdata y dos pestañas: una que explica el sector y otra con la demo.

## Requisitos
- **R1** `apps/sitio` DEBE servir `/sectores/agro` con el Navbar y el Footer del sitio y pestañas al estilo de `components/casos/case-tabs.tsx`.
- **R2** Pestaña **«El sector»** (`/sectores/agro`): qué es la Plataforma Agro, para quién es y el modelo con operador (quién paga, qué recibe el operador, qué recibe el productor), sin datos reales ni nombres de personas.
- **R3** Pestaña **«Plataforma Agro (demo)»** (`/sectores/agro/plataforma`) con las subrutas `productor`, `operador` y `producto/[id]`.
- **R4** El contenido de `app/apps/agro` DEBE moverse a `app/sectores/agro/plataforma` sin reescribir los componentes. El banner de demo, la marca del operador y la barra de roles quedan dentro de la sección de la demo, debajo del Navbar y las pestañas del sitio.
- **R5** `next.config` DEBE redirigir de forma permanente (308) `/apps/agro` y `/apps/agro/:path*` a `/sectores/agro/plataforma` y su subruta equivalente.
- **R6** El enlace de `service-demos-section` y la metadata (título, descripción, canonical, Open Graph) DEBEN apuntar a las rutas nuevas.
- **R7** El Navbar DEBE tener una entrada **«Sectores»** que lleva a `/sectores/agro` (hoy el único sector con sección propia); «Casos» se mantiene para el caso de seguros. Decisión: Sectores y Casos son cosas distintas (sector = plataforma y demo; caso = historia de un proyecto), y las demos de otros sectores se sumarán a «Sectores» cuando existan.
- **R8** Las pruebas e2e existentes DEBEN pasar a las rutas nuevas y agregarse: (a) el Navbar y el Footer del sitio están presentes en `/sectores/agro` y `/sectores/agro/plataforma` y sus subrutas; (b) `/apps/agro` redirige a `/sectores/agro/plataforma`.
- **R9** Se mantienen los requisitos de AGR-002: datos sintéticos, banner de demo, sin registro, sin peticiones externas.

## Fuera de alcance
Cambios al contenido o a la lógica de la demo, páginas de otros sectores, publicación en el Droplet (AGR-004).

## Seguridad
- **Riesgos que toca:** redirecciones abiertas (SEC-005), contenido y enlaces de la sección, y que la demo siga sin salir a la red (SEC-001).
- **Controles:**
  - La redirección es una lista fija en `next.config` con destinos relativos del mismo sitio; no toma el destino de parámetros del navegador.
  - La pestaña «El sector» no incluye datos reales, nombres de personas ni cifras de clientes.
  - La demo mantiene sin `dangerouslySetInnerHTML` y sin peticiones a dominios externos ni a `/api`.

## Criterios de aceptación
- **AC1** · `/sectores/agro` y `/sectores/agro/plataforma` (y `productor`, `operador`, `producto/[id]`) muestran el Navbar y el Footer del sitio; prueba e2e.
- **AC2** · `/apps/agro` y `/apps/agro/operador` responden 308 a `/sectores/agro/plataforma` y `/sectores/agro/plataforma/operador`; prueba e2e.
- **AC3** · A 375 px no hay scroll horizontal con el Navbar y la barra de roles juntos; prueba e2e de `scrollWidth`.
- **AC4** · Navegación por teclado: pestañas, barra de roles y menú del Navbar se pueden recorrer y activar sin ratón.
- **AC5** · Sin peticiones a dominios externos ni a `/api` en las páginas de la sección (se mantiene AC5 de AGR-002); prueba e2e.
- **AC6** · Seguridad: la redirección no acepta destinos externos (una petición con `?next=https://ejemplo.com` no sale del sitio); prueba.
- **AC7** · `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run test:e2e` y `npm run build` en verde en la CI.

## Notas
Corrige ERR-005. Las specs AGR-001 y AGR-002 conservan sus criterios; la ruta de la demo pasa de `/apps/agro` a `/sectores/agro` según esta spec.

## Relación con BASE-010
Agro es un sector con stack propio (`sectores/agro/`, ver BASE-010). Esta spec no cambia sus criterios; el traslado de carpetas, si se hace, ocurre dentro de BASE-010 y no antes de terminar AGR-003.
