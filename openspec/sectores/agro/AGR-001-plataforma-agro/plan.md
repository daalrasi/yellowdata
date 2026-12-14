# Plan · AGR-001

Las pantallas de GestAgro.T que tiene Daniel son solo referencia de flujos; Yellowdata diseña las propias.

## Fase 0 · Demo en Yellowdata (sin costo)
Detallada en **AGR-002**.

1. Datos sintéticos: productores, productos por línea y región, rutas y ofertas (BASE-008).
2. Micro app en `apps/sitio/app/apps/agro`: marketplace, detalle con simulador de compra, panel del productor y panel del operador, con estado solo en el navegador.
3. Entrada desde la galería de micro apps y botón «Agenda una demo».

## Fase 1 · Piloto con GestAgro.T
Vive en `apps/agro/`, con su propia web, backend y base de datos (regla de app propia en `project.md`).

1. **Decisiones a tomar antes de construir:**
   - **Base de datos (decisión preliminar de Daniel):** Postgres administrado (Supabase o Neon) por la seguridad por fila que exige SEC-012; arrancar en su plan gratuito y pasar a pago solo con tracción. Revisar precios vigentes al decidir.
   - **Hosting de la app:** la Node.js App del cPanel (ya pagado) o una Droplet pequeña; el criterio es costo mínimo mientras haya pocos operadores.
   - Autenticación (correo y contraseña con verificación, o enlace mágico).
2. Modelo de datos multi-operador: cada tabla con `operador_id`, y aislamiento verificado con pruebas.
3. Construir R1–R9 y R11 en ese orden.
4. Contrato de licencia y tratamiento de datos con GestAgro.T (revisado por abogado).
5. Onboarding acompañado de 5 productores y 3 compradores.

## Fase 2 · Segundo operador
Alta de operador sin tocar código: marca, dominio, comisión, líneas de producto y certificados como configuración.
