# Plan · AGR-003

1. **Rutas:** crear `apps/sitio/app/sectores/agro/` con `layout.tsx` (Navbar, pestañas, Footer), `page.tsx` («El sector») y `plataforma/` con el contenido movido de `app/apps/agro/` (`git mv`: `page.tsx`, `productor`, `operador`, `producto/[id]`).
2. **Pestañas:** `components/sectores/sector-tabs.tsx` copiando el patrón de `components/casos/case-tabs.tsx` (aria-current, scroll horizontal en celular), con las dos pestañas de Agro.
3. **Layout de la demo:** `app/sectores/agro/plataforma/layout.tsx` con el `Marco` actual (banner, marca, barra de roles) sin reescribir componentes; ajustar solo enlaces internos a `/sectores/agro/plataforma/...` (constante de ruta base en `lib/agro`).
4. **Contenido de «El sector»:** texto propio, sin datos reales; reutiliza el modelo de negocio de AGR-001 (quién paga, qué recibe cada parte) y un CTA a `/#contacto`.
5. **Redirecciones:** en `next.config.ts`, `redirects()` con `permanent: true` para `/apps/agro` y `/apps/agro/:path*`.
6. **Entradas:** actualizar el enlace en `service-demos-section`, agregar «Sectores» en `components/ui/navbar.tsx`, y la metadata de las páginas nuevas.
7. **Pruebas:** mover los e2e a las rutas nuevas; agregar los de Navbar/Footer presentes, redirección, 375 px con Navbar + barra de roles, y sin peticiones externas.
8. **Revisión:** `revisor-seguridad`.

## Decisiones
- `git mv` y cambio de rutas en lugar de reescribir: el riesgo de regresiones es menor y la historia se conserva.
- Redirección 308 (permanente, conserva el método): el enlace antiguo puede estar en correos o propuestas.
- La barra de roles va debajo de las pestañas del sitio: la navegación del sitio manda y la de la demo es secundaria.

## Riesgos
- Barra de roles más Navbar ocupan alto en celular: probar a 375 px y que la barra sea desplazable o compacta.
- Enlaces internos con `/apps/agro` escritos a mano: buscar con grep y cubrir con la prueba de redirección.
