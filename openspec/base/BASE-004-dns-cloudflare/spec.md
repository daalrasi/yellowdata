# BASE-004 · DNS de yellowdata.com.co en Cloudflare

> Story points: **2** · Responsable: Daniel Silva

## Problema
La máquina de demo cambia de IP cada vez que se crea. `api.yellowdata.com.co` debe apuntar a ella sin editar el DNS a mano. El dominio sigue registrado y pagado en Colombia Hosting; solo cambia quién maneja el DNS.

## Requisitos
- **R1** El DNS de `yellowdata.com.co` lo sirve Cloudflare (plan Free).
- **R2** El correo, el hosting y los subdominios de cPanel siguen funcionando: MX, `mail`, `webmail`, `cpanel` y `ftp` sin proxy; web con proxy.
- **R3** Un token de API limitado a **Edit zone DNS** de esa sola zona, guardado solo en los secretos del pipeline de demo.
- **R4** SSL/TLS en **Full (strict)** y **Always Use HTTPS**.

## Criterios de aceptación
- **AC1** · Cloudflare marca la zona como activa.
- **AC2** · El sitio, el correo y cPanel funcionan igual que antes del cambio.
- **AC3** · Con el token se puede crear y borrar un registro de prueba.
