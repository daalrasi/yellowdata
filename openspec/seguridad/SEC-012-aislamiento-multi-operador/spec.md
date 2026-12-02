# SEC-012 · Aislamiento entre operadores

> Story points: **8** · Responsable: Daniel Silva · Depende de: SEC-002

## Problema
En una plataforma de marca blanca, el peor incidente posible es que un operador vea o modifique los productores, ventas o clientes de otro operador.

## Requisitos
- **R1** **El operador sale de la sesión o del dominio verificado**, nunca de un parámetro de la URL o del cuerpo de la petición.
- **R2** **Aislamiento en la base de datos:** cada tabla con `operador_id` y políticas de seguridad por fila (Row Level Security en Postgres) además del filtro en la aplicación.
- **R3** **Archivos por operador** en rutas o buckets separados, con URLs firmadas y de corta duración.
- **R4** **Dominios propios de operadores** solo después de verificar que controlan el dominio (registro TXT).
- **R5** **Administración de Yellowdata** separada de la de cada operador; acceso de soporte a datos de un operador solo con registro y tiempo limitado.
- **R6** Configuración, llaves de integración (pagos, WhatsApp) y límites de gasto separados por operador.

## Criterios de aceptación
- **AC1** · Pruebas automáticas cruzadas: con la sesión del operador A, ninguna ruta de la API devuelve ni modifica datos del operador B, aunque se le pase el id de B.
