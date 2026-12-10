# Plan · ERR-005

1. La corrección de fondo se hace en AGR-003 (mover, redirigir, pestañas).
2. Agregar la regla a `.claude/skills/escribir-spec/SKILL.md` (sección «Cómo escribirla») y a BASE-009 (requisito de `escribir-spec`).
3. La prueba e2e de Navbar presente se escribe en AGR-003 y se generaliza a todas las rutas de demo de una lista (`/sectores/*`).
4. Demostrar que la prueba falla quitando el Navbar de una página en una rama de prueba.

## Decisiones
- La regla va en la skill de specs porque el error nació en una spec, no en el código.
- La prueba es de ruta, no de componente: detecta también páginas nuevas si se agregan a la lista.

## Riesgos
- Que una demo nueva no se agregue a la lista de la prueba: la regla de la skill pide agregarla.

## Evidencia (diciembre de 2026)
- **T1 (AC2):** la regla «toda demo de un sector vive dentro de `/sectores/<id>` con el Navbar y el Footer del sitio; nunca en una ruta aislada» está en `.claude/skills/escribir-spec/SKILL.md` (sección «Cómo escribirla», viñeta «Demos de un sector») y en BASE-009 como requisito nuevo **R8** (R1 a R7 y los criterios no cambian).
- **T2 y T3:** hechas en AGR-003. La prueba e2e se llama `ERR-005 T3 / AC1: Navbar y Footer del sitio presentes en <ruta>` (`apps/sitio/e2e/agro.spec.ts`) y recorre `/sectores/agro`, `/plataforma`, `/productor`, `/operador` y `/producto/pro-001`. Una demo nueva se agrega a la lista `RUTAS_SECCION`.
- **T4 (AC4):** se comentó `<Navbar />` en `apps/sitio/app/sectores/agro/layout.tsx` y se corrió `npx playwright test -g "ERR-005 T3"`: las 5 pruebas fallaron (`expect(locator).toBeVisible() failed` / `element(s) not found` sobre el enlace «Yellow Data - inicio»). Se revirtió el cambio y las 5 volvieron a pasar (`5 passed`).
- **T5:** L-005 ya está en `~/.claude/skills/registrar-error/lecciones.md` y es genérica (sitios multi-sección en cualquier framework web; regla, motivo, detección automática y alcance completos). No hizo falta editarla.
