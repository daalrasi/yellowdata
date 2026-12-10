# AGR-001 · Plataforma Agro multi-operador

> Story points: **13** (por fases) · Responsable: Daniel Silva · Depende de: BASE-003 (fase 0), BASE-008 (datos sintéticos)

## Problema
El productor del campo vende a través de varios intermediarios y recibe un precio bajo; el comprador no sabe qué hay disponible, dónde ni con qué certificados. Los operadores que podrían organizar ese mercado (cooperativas, asociaciones, gremios, empresas como GestAgro.T, programas regionales) no tienen una plataforma propia.

Yellowdata construye **una sola plataforma** y la licencia a muchos operadores, cada uno con su marca. GestAgro.T es el cliente piloto.

## Modelo de negocio
- Quien paga es el **operador**, no el productor.
- Ingresos de Yellowdata: implementación (pago único), licencia mensual por tamaño, participación en la comisión de cada venta del operador, módulos adicionales y proyectos institucionales.
- La plataforma, su código y su diseño son de Yellowdata; el operador recibe una licencia de uso con su marca.

## Requisitos
- **R1 Multi-operador.** Cada operador tiene su marca (nombre, logo, colores, dominio o subdominio), sus usuarios y sus datos separados, sobre el mismo código.
- **R2 Roles.** Productor o transformador, comprador, transportador, moderador del operador y administrador de Yellowdata.
- **R3 Fichas de producto** con línea, descripción técnica, unidad, foto y certificados (PDF), y moderación antes de publicarse.
- **R4 Inventario mensual** por producto, con precio base sugerido.
- **R5 Marketplace** con búsqueda y filtros por línea, ubicación y disponibilidad.
- **R6 Ofertas:** el comprador simula el costo (producto + logística por ruta) y envía una oferta; el productor la acepta o la rechaza.
- **R7 Logística:** rutas con origen, destino, capacidad y costo por kilo.
- **R8 Comisión configurable** por operador (porcentaje por venta cerrada) y reporte de comisiones.
- **R9 Panel del operador:** ventas, usuarios, ofertas, fichas pendientes, rutas y alertas.
- **R10 País configurable:** moneda, idioma, unidades y tipos de certificado como datos, no fijos en el código. Fase 1 solo Colombia (ICA, INVIMA, certificado sanitario).
- **R11 Datos personales:** cumplimiento de la Ley 1581 (autorización de tratamiento, consulta y supresión).
- **R12 Demo pública** en Yellowdata con datos sintéticos, sin registro y sin costo.

## Fuera de alcance (por ahora)
Pagos en línea dentro de la plataforma, financiación o anticipos, otros países, app nativa (fase 1 es web adaptable al celular).

## Seguridad
- **Riesgos principales:** aislamiento entre operadores (SEC-012), control de acceso por rol y por dueño (SEC-002), precios y comisiones manipulados desde el navegador y concurrencia en inventario (SEC-004), fichas y certificados subidos (SEC-005), cuentas y productores falsos (SEC-011), datos personales de productores y compradores (SEC-010).
- **Regla:** la fase 1 no abre a usuarios reales sin cumplir SEC-002, SEC-004, SEC-005, SEC-007, SEC-010, SEC-011 y SEC-012.
- La fase 0 (AGR-002) no maneja datos reales ni servidores; su seguridad está en esa spec.

## Criterios de aceptación
- **AC1 (fase 0)** · `yellowdata.com.co/apps/agro` permite recorrer marketplace, ficha, simulador de compra y panel con datos sintéticos, en modo local.
- **AC2 (fase 1)** · GestAgro.T opera con su marca: al menos 5 productores reales publican fichas aprobadas y 3 compradores envían ofertas.
- **AC3 (fase 2)** · Un segundo operador funciona sobre el mismo código, sin ver datos del primero.

> Nota: la ruta de la demo pasa de `/apps/agro` a `/sectores/agro` según AGR-003. Los criterios de arriba no se editan.
