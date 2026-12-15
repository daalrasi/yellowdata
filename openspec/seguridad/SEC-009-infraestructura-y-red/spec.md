# SEC-009 · Infraestructura, red y servidores

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEC-001

## Problema
Un servidor con SSH por contraseña, puertos abiertos de más o un registro DNS olvidado apuntando a una IP liberada se toma sin tocar la aplicación.

## Requisitos
- **R1** **Servidores endurecidos:** SSH solo con llave y sin root, firewall que solo expone 80/443, actualizaciones automáticas de seguridad, fail2ban.
- **R2** **Contenedores** sin root, sistema de archivos de solo lectura donde se pueda, sin `--privileged` y con límites de memoria y CPU.
- **R3** **Cloudflare** delante del sitio: WAF con reglas administradas, límite de peticiones y protección DDoS; el origen solo acepta tráfico de Cloudflare.
- **R4** **Toma de subdominios:** «demo abajo» (BASE-005) borra el registro DNS antes de destruir la máquina; revisión periódica de registros que apunten a recursos inexistentes.
- **R5** **Hosting compartido (Hostinger para el sitio, cPanel para VikMaq):** cuenta con 2FA, sin integraciones de terceros con el repo ni la cuenta, acceso por SFTP con llave si se usa, sin FTP plano, y permisos mínimos en archivos.
- **R6** Servicios internos (base de datos, Qdrant, MCP) nunca expuestos a internet.

## Criterios de aceptación
- **AC1** · Un escaneo de puertos al servidor de demo solo muestra 80 y 443.
- **AC2** · Ningún registro DNS de la zona apunta a una IP sin máquina.
