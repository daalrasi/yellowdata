# AGR-004 · Plataforma Agro en el Droplet

> Story points: **8** · Responsable: Daniel Silva · Depende de: AGR-003, BASE-002, BASE-004, SEC-009 · Estado del plan: **decidido (opción A)**

## Problema
La Plataforma Agro hoy solo existe como demo estática dentro del sitio, que corre en Hostinger (BASE-003). Para ofrecerla a operadores hace falta un lugar propio donde correr siempre, con su dirección, y que luego pueda crecer a marca blanca con usuarios reales. `project.md` hoy dice que el Droplet es solo para el motor durante demos agendadas, y eso no cubre una app que debe estar siempre arriba.

## Objetivo
Publicar la Plataforma Agro en un Droplet permanente en `agro.yellowdata.com.co`: primero con la demo de datos sintéticos y luego como marca blanca para operadores. El sitio sigue en cPanel y su sección `/sectores/agro` sigue mostrando la demo.

## Requisitos
- **R1** La Plataforma Agro DEBE servirse en `https://agro.yellowdata.com.co` desde un contenedor en un Droplet, con datos sintéticos y el banner de demo (misma demo que AGR-002/AGR-003).
- **R2** El DNS DEBE gestionarse en Cloudflare (BASE-004) con el registro de `agro` con proxy y SSL/TLS Full (strict).
- **R3** La imagen DEBE construirse en la CI y publicarse en el Container Registry de GitLab (BASE-002), con una etiqueta por versión, y el Droplet la DEBE descargar desde ahí.
- **R4** El contenedor DEBE ir detrás de un proxy inverso con HTTPS y renovación automática de certificados; el origen solo acepta tráfico de Cloudflare.
- **R5** El Droplet DEBE cumplir SEC-009: SSH solo con llave y sin root, firewall que solo expone 80/443, actualizaciones automáticas de seguridad, fail2ban, contenedor sin root y con límites de memoria y CPU.
- **R6** La app DEBE enviar cabeceras de seguridad (CSP con `default-src 'self'`, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors 'none'`, HSTS) y no hacer peticiones a dominios externos.
- **R7** La imagen y el repositorio NO DEBEN contener secretos; la configuración llega por variables de entorno o secretos del pipeline.
- **R8** El despliegue DEBE tener un procedimiento documentado y repetible (actualizar y volver a la versión anterior), y una comprobación de salud.
- **R9** La spec DEBE resolver la contradicción de que el `Dockerfile` y `next.config.ts` mencionan el build «para el Droplet» (ver «Contradicción a resolver»).

## Contradicción a resolver
- `apps/sitio/Dockerfile` y `next.config.ts` (`NEXT_STANDALONE=1`) hablan de un build standalone «para el Droplet», pero `project.md` dice que el sitio vive en cPanel y que el Droplet solo corre el motor. Parece un residuo de cuando el sitio y la API compartían máquina.
- Decisión propuesta: conservar el build standalone, porque AGR-004 lo reutiliza si se elige la opción A, y actualizar los comentarios para decir «imagen del sitio (usada por la Plataforma Agro en el Droplet)». Si se elige la opción B, se retira del sitio y se mueve a `apps/agro`.

## Fuera de alcance
Usuarios reales, base de datos, pagos y multi-operador real (AGR-001 fase 1 y SEC-002, SEC-004, SEC-012), motor de agentes en el Droplet (BASE-005), dominios propios de cada operador.

## Seguridad
- **Riesgos que toca:** exposición del servidor (SEC-009), cabeceras y CSP (SEC-005), cadena de suministro de la imagen (SEC-003), toma de subdominios (SEC-009 R4), y secretos de despliegue (SEC-003).
- **Controles:**
  - Hardening del Droplet y del contenedor según SEC-009 (R5).
  - CSP `default-src 'self'` y demás cabeceras, verificadas por prueba (R6).
  - Imagen con usuario sin root, sin secretos, escaneada en la CI (por ejemplo, con un escáner de imágenes) y con acciones de CI fijadas por SHA.
  - Llaves de DigitalOcean, Cloudflare y Registry solo en secretos del pipeline; SSH con llave dedicada de despliegue.
  - Si se retira el Droplet o el subdominio, se borra el registro DNS primero (SEC-009 R4).
- Antes de abrir a usuarios reales (fase 1 de AGR-001) debe cumplirse SEC-002 a SEC-012; AGR-004 no los abre.

## Criterios de aceptación
- **AC1** · `https://agro.yellowdata.com.co` carga la demo con datos sintéticos y banner de demo; prueba de humo automática sobre la URL.
- **AC2** · `http://agro.yellowdata.com.co` redirige a HTTPS y el certificado es válido (Full strict).
- **AC3** · La respuesta incluye la CSP con `default-src 'self'` y las demás cabeceras de R6; prueba automática con `curl`/Playwright.
- **AC4** · Las páginas no hacen peticiones a dominios externos (e2e contra la URL o contra el contenedor local).
- **AC5** · Seguridad del servidor: solo 80/443 abiertos (escaneo de puertos desde fuera), SSH por contraseña rechazado, contenedor sin root (`docker inspect`).
- **AC6** · La imagen proviene del Registry de GitLab con etiqueta de versión y no contiene secretos (gitleaks sobre el repo; escaneo de la imagen sin secretos ni vulnerabilidades altas).
- **AC7** · Un despliegue de la versión nueva y un retorno a la anterior se hacen con el procedimiento documentado, sin tiempo fuera superior a 5 minutos.
- **AC8** · lint, `tsc`, pruebas y build en verde en la CI.

## Relación con BASE-010
El despliegue de la Plataforma Agro en el Droplet será el despliegue propio del sector agro según BASE-010 (su propio lockfile, job de CI con filtro por rutas, auditoría y Dependabot). Esta spec no cambia sus criterios.
