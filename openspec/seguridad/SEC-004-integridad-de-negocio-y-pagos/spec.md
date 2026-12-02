# SEC-004 · Integridad de negocio y pagos

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEC-002

## Problema
En un marketplace el atacante no necesita entrar al servidor: le basta editar el precio que envía el navegador, mandar un webhook de pago falso o disparar la misma compra 50 veces en paralelo.

## Requisitos
- **R1** **Precios, comisiones, descuentos y totales los calcula el servidor** desde la base de datos; el navegador solo envía ids y cantidades, que se validan (rangos, existencias).
- **R2** **Webhooks de pago** solo se aceptan con firma verificada del proveedor, marca de tiempo reciente y consulta de confirmación al proveedor; nunca se marca pagado por un parámetro de la URL de retorno.
- **R3** **Idempotencia:** cada webhook y cada operación de pago se procesa una sola vez (llave de idempotencia guardada).
- **R4** **Concurrencia:** operaciones sobre inventario, saldo o cupos usan transacciones con bloqueo o actualizaciones condicionales (`UPDATE … WHERE stock >= n`) para evitar condiciones de carrera.
- **R5** **Límite de peticiones** por usuario y por IP en endpoints sensibles (ofertas, pagos, registro, chat).
- **R6** Registro de auditoría de cambios de precio, estado de pedidos y pagos.
- **R7** **Valores imposibles:** cantidades negativas o cero, decimales fuera de rango y monedas distintas se rechazan; redondeo monetario definido en un solo lugar.
- **R8** **Cupones y promociones:** de un solo uso por cuenta cuando aplique, validados en el servidor y con registro.
- **R9** **Estados de pedido** con máquina de estados en el servidor: no se puede pasar de «pendiente» a «entregado» sin los pasos intermedios.

## Criterios de aceptación
- **AC1** · Pruebas: un pedido con precio alterado en el cuerpo se cobra al precio del servidor; un webhook sin firma válida se rechaza; 50 compras simultáneas del último kilo dejan el inventario en 0, no negativo.
