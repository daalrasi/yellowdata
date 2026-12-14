# AGR-002 · Demo de la Plataforma Agro (fase 0 de AGR-001)

> Story points: **8** · Responsable: Daniel Silva · Depende de: AGR-001 (visión y modelo de negocio). No espera a BASE-008: usa su propio paquete en `sectores/agro/` y se migra al formato común cuando exista.

## Problema
Para vender la Plataforma Agro a GestAgro.T y a otros operadores, y para validar la idea con productores y compradores, hace falta algo que se pueda **usar**, no solo describir. Construir el MVP real (usuarios, base de datos, pagos) antes de validar sería caro y lento.

## Objetivo
Una demo navegable en `yellowdata.com.co/apps/agro` que muestre el ciclo completo (publicar, moderar, comprar, cotizar logística, ofertar, aceptar y cobrar comisión) con **datos sintéticos**, sin registro, sin base de datos y sin costo de operación.

## Requisitos
- **R1 Datos sintéticos reproducibles** en `sectores/agro/datos/` generados con semilla fija por un script del proyecto: ~30 productores ficticios (fincas y asociaciones), ~60 productos en 5 líneas (hortalizas, frutales, procesados, lácteos, granos), departamentos reales de Colombia, unidades, precios por kilo ilustrativos, certificados ficticios (solo el tipo: ICA, INVIMA, sanitario; sin números reales), ~10 rutas (origen, destino, costo por kilo, capacidad) y ~20 ofertas en distintos estados.
- **R2 Selector de rol** visible (Comprador, Productor, Operador): la demo no tiene inicio de sesión; cambiar de rol cambia la vista.
- **R3 Marketplace (comprador):** búsqueda por texto y filtros por línea, departamento y disponibilidad; tarjetas con foto ilustrativa o ícono, origen, cantidad disponible y precio por kilo.
- **R4 Detalle y simulador de compra:** ficha técnica, certificados, y simulador cantidad × precio + logística por ruta = total estimado; «Enviar oferta» la deja en estado pendiente.
- **R5 Panel del productor:** inventario por producto, ofertas recibidas (aceptar o rechazar), y formulario de nueva ficha de 4 pasos que queda «pendiente de moderación».
- **R6 Panel del operador:** indicadores (ventas del mes, comisiones con porcentaje configurable, fichas pendientes, rutas activas), moderación de fichas (aprobar o rechazar) y lista de rutas.
- **R7 Marca blanca:** el operador puede cambiar nombre, color principal y logo de ejemplo entre dos o tres configuraciones de muestra, para mostrar que cada operador tiene su marca.
- **R8 Estado solo en el navegador:** las acciones (ofertas, aprobaciones, fichas nuevas) viven en memoria y en `localStorage` (con try/catch); botón «Reiniciar demo».
- **R9 Cálculos en un solo módulo** (`lib/agro/calculos.ts`): subtotal, logística, comisión y total, con redondeo monetario definido y validación de entradas.
- **R10 Avisos honestos:** banner fijo «Demo con datos ficticios»; ningún nombre real de personas, fincas o asociaciones.
- **R11 Llamado a la acción:** «Agenda una demo con tu operador» lleva a `/#contacto`.
- **R12 Entrada desde el sitio:** el sector **Agro** aparece en la sección de demos por sector y enlaza a `/apps/agro`.
- **R13 Diseño:** moderno, propio de Yellowdata (no copia de las pantallas de referencia), primero celular: sin scroll horizontal a 375 px, accesible por teclado y con contraste AA.

## Fuera de alcance
Registro e inicio de sesión, base de datos, pagos, correos o WhatsApp reales, llamadas a APIs externas o a modelos de IA, carga real de archivos.

## Seguridad
- **Riesgos que toca:** XSS por textos que escribe el visitante (fichas, ofertas) — SEC-005; datos personales — SEC-010; valores imposibles en el simulador — SEC-004; abuso de `localStorage` — SEC-005.
- **Controles:**
  - Todo texto del visitante se muestra escapado (React por defecto); prohibido `dangerouslySetInnerHTML` en la demo.
  - La demo no envía nada a ningún servidor ni a terceros; no pide ni guarda datos personales (el formulario de ficha solo pide datos del producto).
  - `calculos.ts` rechaza cantidades cero, negativas, no numéricas o mayores al disponible, y precios negativos; el total nunca es negativo.
  - Lo que se lee de `localStorage` se valida con un esquema; si no es válido, se descarta y se vuelve a los datos de semilla.
  - Los datos sintéticos no contienen personas reales (verificado en la revisión).

## Criterios de aceptación
- **AC1** · Recorrido completo sin errores en consola: como comprador encuentro un producto y envío una oferta; como productor la acepto; como operador veo la venta y la comisión actualizadas.
- **AC2** · Pruebas automáticas de `calculos.ts`: totales, logística, comisión, redondeo y rechazo de cantidades cero, negativas, no numéricas y mayores al disponible.
- **AC3** · Prueba de seguridad: un texto `<script>alert(1)</script>` en una ficha o una oferta se muestra como texto y no se ejecuta.
- **AC4** · Prueba: un `localStorage` corrupto o manipulado no rompe la demo y vuelve a la semilla.
- **AC5** · Con la pestaña de red abierta, las páginas de `/apps/agro` no hacen peticiones a dominios externos ni a `/api`.
- **AC6** · A 375 px de ancho no hay scroll horizontal; se puede navegar todo con teclado.
- **AC7** · `npm run lint`, `npx tsc --noEmit`, pruebas y `npm run build` en verde en la CI.

> Nota: la ruta de la demo pasa de `/apps/agro` a `/sectores/agro/plataforma` según AGR-003. Los criterios de arriba no se editan.
