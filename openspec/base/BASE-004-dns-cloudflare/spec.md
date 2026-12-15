# BASE-004 · DNS de yellowdata.com.co en Cloudflare

> Story points: **2** · Responsable: Daniel Silva

## Problema
La máquina de demo cambia de IP cada vez que se crea. `api.yellowdata.com.co` debe apuntar a ella sin editar el DNS a mano. El dominio sigue registrado y pagado en Colombia Hosting; solo cambia quién maneja el DNS.

**Punto de partida (2026-12-14).** Tras BASE-003 T6, la zona activa es la de Hostinger (`ns1` y `ns2.dns-parking.com`), y el sitio vive en una Web App de Hostinger. No hay correo en uso en `yellowdata.com.co`: Hostinger no tiene buzones, aunque su zona trae MX y SPF de Hostinger. El cPanel de Colombia Hosting queda solo para VikMaq.

## Requisitos
- **R1** El DNS de `yellowdata.com.co` lo sirve Cloudflare (plan Free).
- **R2** El sitio en Hostinger sigue funcionando, con la web detrás del proxy. Los MX y el SPF se copian tal cual si Daniel crea buzones; si no, se decide si se borran. No se agregan registros de cPanel.
- **R3** Un token de API limitado a **Edit zone DNS** de esa sola zona, guardado solo en los secretos del pipeline de demo.
- **R4** SSL/TLS en **Full (strict)** y **Always Use HTTPS**.

## Criterios de aceptación
- **AC1** · Cloudflare marca la zona como activa.
- **AC2** · El sitio funciona igual que antes del cambio, con HTTPS válido (Full strict), y los registros copiados coinciden con el respaldo de la zona de Hostinger.
- **AC3** · Con el token se puede crear y borrar un registro de prueba.
