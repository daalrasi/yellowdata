# BASE-011 · Rediseño completo de la marca y del sitio

> Story points: **8** · Responsable: Daniel Silva · Depende de: BASE-003 (T7 hecho) · Bloquea: BASE-003 T9 (pasar `yellowdata.com.co` al sitio nuevo)

## Problema
Yellowdata tiene hoy dos caras que no se parecen:
- **El sitio público** (Hostinger Website Builder, enero de 2026) presenta la empresa con cinco secciones: inicio, servicios, industrias, carreras y sobre nosotros. Tiene 40 fotos de Unsplash y un logo que se ve borroso a tamaño de cabecera.
- **El sitio nuevo en Next.js** (`apps/sitio`) muestra los casos y los sectores (seguros y agro), con otra paleta (mostaza, Geist) y sin esas secciones institucionales.

Daniel quiere un rediseño completo: marca nueva, con un logo hecho desde cero y sin partir del anterior, y un solo sitio más interactivo, antes de pasar el dominio al sitio nuevo. Si se publica el sitio nuevo tal como está, se pierde el contenido institucional. Si se publica después de cambiar la marca, habría que rehacerlo.

## Requisitos
### Marca
- **R1** Existe una guía de marca en `openspec/base/BASE-011-rediseno-de-marca-y-sitio/marca.md` con:
  - propósito;
  - público;
  - personalidad y voz, con 3 ejemplos de «así sí / así no»;
  - paleta con valores OKLCH y su uso;
  - tipografías con licencia libre para web;
  - reglas del logo.
- **R2** El logo es nuevo y no reutiliza formas, colores ni tipografía del anterior. Se entrega en SVG vectorial en tres versiones (completa, solo símbolo y monocromática) y se ve nítido a 24 px, 32 px y 512 px. Incluye favicon e icono para Apple (`app/icon.svg` o equivalente y `apple-icon.png`).
- **R3** Daniel elige entre al menos **3 direcciones visuales** distintas (paleta, tipografía y concepto del logo) antes de construir el sistema. La elegida queda registrada en `marca.md` con su fecha.

### Sistema de diseño
- **R4** Los colores, tipografías, radios, espaciados y sombras salen de *tokens* en `app/globals.css` y del tema de Tailwind. Ningún componente nuevo o rediseñado usa colores en código (hex, rgb u OKLCH) fuera de los tokens.
- **R5** El contraste cumple WCAG 2.2 AA: texto normal ≥ 4.5:1 y texto grande y elementos de interfaz ≥ 3:1, en claro y en oscuro si existe modo oscuro.
- **R6** Las animaciones respetan `prefers-reduced-motion`: con esa preferencia no hay movimiento de fondo ni desplazamientos automáticos.

### Contenido y páginas
- **R7** El sitio tiene, con la marca nueva, las secciones institucionales del sitio anterior: inicio, servicios, industrias, carreras y sobre nosotros, en rutas propias con el Navbar y el Footer del sitio. Los textos se reescriben con la voz de R1. Las cifras o afirmaciones sin respaldo no se copian.
- **R8** Los casos y sectores actuales (`/casos/asistente-seguros`, `/sectores/agro/**`) siguen funcionando con la marca nueva. En particular, se conserva lo que ya prueban las e2e: modo local del chat, Navbar presente (ERR-005) y la demo de agro.
- **R9** Las fotos salen solo de `apps/sitio/recursos/fotos-sitio-anterior/` o de otra fuente con licencia registrada. Cada foto que se publica:
  - se copia a `public/`, optimizada (WebP o AVIF, ≤ 300 KB y con `width`/`height`);
  - tiene un texto alternativo descriptivo, o vacío si es decorativa;
  - queda anotada en `marca.md` con la página donde aparece y su autor en Unsplash.
- **R10** Una foto con personas reconocibles no se presenta como el equipo, clientes ni testimonios de Yellowdata.
- **R11** Al cerrar la spec, las fotos de `recursos/` que no se usaron se borran, junto con su fila de `CREDITOS.md`.

### Interactividad
- **R12** Al menos tres elementos interactivos nuevos que sirvan al visitante, no solo como adorno. Por ejemplo: un selector de industria que cambie casos y servicios, una línea de tiempo del proceso de trabajo o un acceso directo a las demos. Todos se usan con teclado y lector de pantalla.
- **R13** El sitio sigue siendo estático donde hoy lo es. La interactividad corre en el navegador y no agrega rutas de API ni variables de entorno.

### Calidad medible
- **R14** En celular (Lighthouse, perfil móvil) la portada y una página institucional obtienen ≥ 90 en Rendimiento, Accesibilidad y Buenas prácticas, y ≥ 95 en SEO.
- **R15** Cada página tiene `title`, `description`, Open Graph con imagen de la marca nueva y un `<h1>` único.

## Fuera de alcance
- Publicar en Hostinger y cambiar el dominio: es BASE-003 T8–T10.
- El agente de codificación de Hostinger, el Website Builder y los plugins de terceros dentro de Hostinger.
- Formularios que guarden datos o envíen correos: el contacto sigue por los canales actuales, enlaces de WhatsApp y correo.
- Rediseñar la lógica del chat de Yelo o de la plataforma agro: solo cambia su aspecto.
- Registro de marca o propiedad intelectual del logo.

## Seguridad
- **SEC-003.** Los recursos de diseño (fuentes, iconos, ilustraciones) se instalan como dependencias fijadas o archivos en el repo, sin cargar nada en tiempo de ejecución desde CDN de terceros. Las fuentes se sirven desde el propio sitio (`next/font`).
- **SEC-005.** Las imágenes y SVG del logo se revisan antes de entrar al repo: SVG sin `<script>`, sin `on*=` y sin referencias externas.
- **SEC-009 y CSP de agro.** El modo `AGRO_ONLY` conserva su CSP con nonce. Los componentes nuevos no necesitan `unsafe-inline` en `script-src` ni dominios externos.
- **SEC-005 R2 en el sitio completo.** Hoy (BASE-003 T12) el sitio público solo tiene una CSP mínima: `frame-ancestors`, `base-uri`, `object-src` y `form-action`, sin `default-src` ni `script-src`. Con el rediseño, todas las rutas del sitio llevan la CSP estricta con nonce: `default-src 'self'`, `script-src` con nonce y `'strict-dynamic'`, y nada de `'unsafe-inline'` en `script-src`. Hasta entonces, SEC-005 R2 queda parcial en el sitio público.
- **Privacidad (SEC-010).** Sin analítica ni píxeles de terceros nuevos.

## Criterios de aceptación
- **AC1** · `marca.md` existe con todo lo de R1 y la dirección elegida por Daniel con fecha (R3).
- **AC2** · Prueba automática: los SVG del logo y de `public/` no tienen `<script>`, `on*=` ni `href` externos (R2, SEC-005).
- **AC3** · Prueba automática: los archivos de componentes nuevos o rediseñados no tienen colores en código fuera de los tokens (R4).
- **AC4** · Las cinco rutas institucionales responden 200, tienen Navbar y Footer y están en la e2e de «Navbar presente» (R7, ERR-005).
- **AC5** · Las e2e actuales del sitio y de agro siguen en verde (R8).
- **AC6** · axe (Playwright) sin violaciones serias ni críticas en la portada y en las cinco rutas institucionales (R5, R12).
- **AC7** · Con `prefers-reduced-motion: reduce` emulado, ninguna animación de fondo corre (R6). Prueba e2e.
- **AC8** · Lighthouse móvil cumple los umbrales de R14. Se guarda el informe.
- **AC9** · Ninguna imagen publicada pasa de 300 KB y todas tienen `alt` (R9). Prueba automática sobre `public/`.
- **AC10** · El paquete de Hostinger (`verificar-paquete.mjs`) sigue en verde y no incluye `recursos/` (R11, BASE-003).
- **AC11** · Pruebas e2e y del paquete: todas las rutas del sitio responden con una CSP que tiene `default-src 'self'` y `script-src` con nonce distinto en cada petición, sin `'unsafe-inline'` en `script-src`, y la consola del navegador no muestra violaciones de CSP (SEC-005 R2).
