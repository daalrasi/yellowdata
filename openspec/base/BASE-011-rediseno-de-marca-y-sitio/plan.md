# Plan · BASE-011

1. **Inventario (asistente).** Leer el sitio anterior, sus cinco secciones con textos y fotos, y el sitio nuevo, con sus rutas, componentes, tokens actuales y fuentes. Resultado: tabla de contenido por página (qué se conserva, qué se reescribe y qué se elimina) y hoja de contacto con las 40 fotos agrupadas por tema.
2. **Marca (asistente con la skill `brand`, decide Daniel).** Propósito, público, voz y 3 direcciones visuales distintas, cada una con paleta, tipografía y concepto de logo. Se muestran en una página de comparación para ver en el navegador integrado. Daniel elige.
3. **Logo (asistente con la skill `design`, aprueba Daniel).** Variantes del concepto elegido, refinado en SVG limpio con sus versiones completa, símbolo y monocromática, más favicon e icono de Apple. Se comprueba a 24, 32 y 512 px.
4. **Sistema de diseño (asistente con `design-system`).** *Tokens* en `globals.css` y el tema de Tailwind, escalas de tipografía y espaciado, y componentes base (botón, tarjeta, sección, cabecera de página) en `components/ui`. Se reemplazan la paleta mostaza y Geist si la dirección elegida lo pide.
5. **Páginas institucionales.** Rutas `/servicios`, `/industrias`, `/carreras` y `/sobre-nosotros`, más la portada rediseñada. Textos con la voz nueva y fotos elegidas de `recursos/`, optimizadas a `public/`.
6. **Interactividad (asistente con `ui-ux-pro-max`).** Los tres elementos de R12, accesibles y con `prefers-reduced-motion`.
7. **Casos y sectores.** Aplicar los *tokens* a `/casos/**` y `/sectores/**` sin cambiar su lógica.
8. **Pruebas.** SVG seguros, colores fuera de *tokens*, imágenes ≤ 300 KB con `alt`, axe, movimiento reducido y rutas en la e2e de Navbar. Lighthouse móvil.
9. **Revisión en el navegador integrado.** Celular y escritorio, claro y oscuro si existe modo oscuro. Capturas para Daniel.
10. **Revisión de seguridad, limpieza de `recursos/` y aprobación de Daniel.** Después se arma el paquete y se sigue con BASE-003 T8–T10.

## Decisiones
- **Rediseño antes de publicar:** evita subir dos sitios y cambiar el dominio dos veces.
- **Las fotos como materia prima, no como diseño:** el sitio anterior se apoyaba en fotos genéricas. La marca nueva decide cuántas usar; pueden ser pocas.
- **Sin agente ni Website Builder de Hostinger:** el sitio vive en el repo, con CI y revisiones (BASE-003 R6).
- **Una sola web:** las secciones institucionales y los casos o sectores conviven en `apps/sitio`, no en dos sitios.

## Riesgos
- **Alcance grande (8 puntos):** se entrega por partes. La marca y el logo (pasos 2–3) se aprueban antes de tocar páginas.
- **El modo `AGRO_ONLY` y su CSP:** cada cambio de *tokens* o componentes corre `npm run test:e2e:agro`.
- **Lighthouse con fotos grandes:** formato AVIF o WebP, tamaños responsivos con `next/image` y prioridad solo para la imagen principal.
- **Textos de carreras:** si no hay vacantes reales, la página invita a escribir y no publica cargos inventados.
