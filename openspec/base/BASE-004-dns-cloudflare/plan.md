# Plan · BASE-004 (todo lo ejecuta Daniel)

0. Requisito: BASE-003 T6 hecho (solo los DNS de Hostinger en el registro).
1. Respaldo: Hostinger → Dominios → DNS / Nameservers, captura de todos los registros de la zona.
2. Cloudflare → Add a site → `yellowdata.com.co` → Free. Comparar el escaneo con el respaldo y completar.
3. Colombia Hosting → Administrar nombre de dominio: desactivar DNSSEC si está activo; cambiar los nameservers (`ns1`/`ns2.dns-parking.com`) por los de Cloudflare. Comprobar que no quede ninguno de los anteriores.
   - En Hostinger, verificar que la Web App sigue teniendo el dominio asignado y que el certificado se renueva con el proxy de Cloudflare activo.
4. Esperar el correo de «zona activa». Ajustar SSL/TLS.
5. My Profile → API Tokens → plantilla Edit zone DNS → solo esta zona. Guardar el token y el Zone ID como secretos (no en el chat ni en el repo).
