# Plan · SEG-001

1. Script `apps/sitio/scripts/mercado-desde-gold.mjs`: exporta aseguradoras y canales públicos a `apps/sitio/data/sectores/seguros/mercado.json`.
2. `lib/local/mercado.ts`: lista, canales por servicio, enlace de WhatsApp y validación de datos personales (misma regla que el motor).
3. Rutas `aseguradoras`, `canales`, `identificar`, `guia`, `temas`, `comparar`, `sugerencias`, `minis`, `foto`: usar `apiEnVivo()` y caer al motor local.
4. Pruebas con Vitest para `lib/local/*`.
5. Recorrido con Playwright por las seis opciones con la API apagada.
