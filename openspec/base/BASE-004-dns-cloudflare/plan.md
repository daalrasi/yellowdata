# Plan · BASE-004 (todo lo ejecuta Daniel)

1. Respaldo: cPanel → Zone Editor, captura de todos los registros.
2. Cloudflare → Add a site → `yellowdata.com.co` → Free. Comparar el escaneo con el respaldo y completar.
3. Colombia Hosting → Administrar nombre de dominio: desactivar DNSSEC si está activo; cambiar los nameservers por los de Cloudflare.
4. Esperar el correo de «zona activa». Ajustar SSL/TLS.
5. My Profile → API Tokens → plantilla Edit zone DNS → solo esta zona. Guardar el token y el Zone ID como secretos (no en el chat ni en el repo).
