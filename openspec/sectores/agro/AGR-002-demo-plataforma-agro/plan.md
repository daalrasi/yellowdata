# Plan · AGR-002

1. **Pruebas en el sitio:** agregar Vitest (y Testing Library para AC3) a `apps/sitio` con script `npm test`, y sumarlo al job `sitio` de `.github/workflows/ci.yml`.
2. **Datos:** `apps/sitio/scripts/generar-datos-agro.mjs` con semilla fija → `sectores/agro/datos/*.json` (productores, productos, rutas, ofertas). El sitio los importa desde una copia en `apps/sitio/data/sectores/agro/` generada por el mismo script, igual que el corpus de seguros.
3. **Dominio:** `apps/sitio/lib/agro/` con tipos, `calculos.ts` (R9), esquema de validación del estado guardado y el estado de la demo (contexto de React + `localStorage` con try/catch).
4. **Rutas:** `apps/sitio/app/apps/agro/` con `page.tsx` (marketplace), `producto/[id]/page.tsx` (detalle + simulador), `productor/page.tsx` y `operador/page.tsx`; layout con selector de rol, banner de demo y marca del operador.
5. **Componentes:** `apps/sitio/components/agro/` (tarjeta de producto, filtros, simulador, tabla de ofertas, formulario de ficha por pasos, indicadores, selector de marca).
6. **Entrada:** sector «Agro» en `lib/demo-data.ts` / sección de demos, con enlace a `/apps/agro`.
7. **Pruebas:** AC2–AC4 con Vitest; AC1, AC5 y AC6 con un recorrido de Playwright (local; en la CI si el tiempo lo permite).
8. **Revisión:** `revisor-seguridad` sobre el cambio completo.

## Decisiones
- Sin backend: todo es estático y del navegador, por eso funciona en cPanel y en modo local sin costo.
- El diseño es propio; las pantallas de GestAgro.T solo sirven como referencia de flujos.
- Fotos: íconos o ilustraciones propias; nada de fotos con personas reconocibles ni marcas.

## Riesgos
- Que parezca un producto terminado: el banner de demo y los textos lo dejan claro.
- Crecimiento del bundle: cargar los datos de agro solo en `/apps/agro`.
