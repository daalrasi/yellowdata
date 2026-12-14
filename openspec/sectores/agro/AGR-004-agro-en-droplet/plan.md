# Plan · AGR-004

Esta spec fija el qué y compara opciones; el detalle de infraestructura se cierra con Daniel antes de construir.

## Decisiones (T1, Daniel, 2026-12-09)
- **Empaquetado: opción A**, imagen de `apps/sitio` que sirve solo las rutas de agro (`AGRO_ONLY=1`).
- **Droplet: uno nuevo y permanente**, separado del Droplet temporal del motor (BASE-005).
- Valores por defecto del líder, que Daniel puede cambiar:
  - **Proxy: Caddy**, igual que en `motor/deploy`, con certificados automáticos.
  - **Tamaño:** el Droplet más pequeño que alcance (1 vCPU, 1 GB); Daniel lo confirma al crearlo (T4).
  - **Despliegue manual al principio:** un script, o un workflow con `workflow_dispatch`, que baja la imagen por etiqueta. La CI solo construye, escanea y publica.

## Opciones de empaquetado
| | A. Imagen del sitio con solo las rutas de agro | B. App separada `apps/agro` |
|---|---|---|
| Qué es | Misma base de `apps/sitio`, compilada para servir solo `/sectores/agro/*` en `agro.yellowdata.com.co` | Un nuevo proyecto Next.js en `apps/agro` con su propio `package.json` y despliegue |
| Código | Reutiliza componentes, datos y pruebas; hay que excluir el resto del sitio (variable de build o rutas condicionales) | Hay que mover o compartir `components/agro`, `lib/agro` y datos (paquete compartido o copia) |
| Mantenimiento | Una sola base, un solo lock y una sola CI | Dos bases que pueden divergir |
| Regla de `project.md` | Cumple: «antes de un operador real, el sector es una demo dentro de `apps/sitio`» | Exige un operador real, que todavía no existe |
| Marca blanca futura | Sirve para la demo; para operadores habrá que separar | Es el destino natural de la marca blanca |

**Recomendación: opción A para esta spec.** Cumple la regla 1 de `project.md` (no hay operador real todavía), evita duplicar código y es la más rápida. Cuando exista el primer operador real y se aprueben SEC-002, SEC-004 y SEC-012, se separa a `apps/agro` (opción B) en una spec nueva; el contenedor, el proxy, el DNS y el hardening de esta spec se reutilizan tal cual.

## Droplet: ¿otro permanente?
El Droplet del motor (BASE-005) es temporal: se crea y se destruye por demo y su DNS se borra al bajar. Mezclar ahí una app permanente rompe su modelo de costo y de limpieza. **Recomendación: un Droplet permanente distinto, pequeño** (el más económico que alcance), para la Plataforma Agro, y dejar el del motor como está. Si en el futuro el costo importa, se puede evaluar un solo Droplet con el motor bajo demanda, pero eso se decide en BASE-005, no aquí.

## Pasos (borrador)
1. Resolver la contradicción del `Dockerfile` y `next.config.ts` (comentarios y variable de build; opción A: variable que limita las rutas, por ejemplo `AGRO_ONLY=1`, con redirección de `/` a `/sectores/agro`).
2. Imagen: build multi-etapa, usuario sin root, etiqueta por versión; job de CI que la publica en el Registry de GitLab (BASE-002) y la escanea.
3. Droplet: crear (manual la primera vez) y endurecer según SEC-009; Docker, firewall 80/443, llaves SSH, actualizaciones automáticas, fail2ban.
4. Proxy inverso con HTTPS (por ejemplo Caddy o Nginx) y cabeceras de seguridad; origen restringido a las IP de Cloudflare.
5. DNS: registro `agro` en Cloudflare con proxy (BASE-004).
6. Despliegue: script o workflow manual que baja la imagen por etiqueta y reinicia el contenedor; comprobación de salud y retorno a la versión previa.
7. Pruebas: humo, cabeceras, sin peticiones externas, escaneo de puertos.
8. Actualizar `project.md` (arquitectura) y el README del despliegue.

## Decisiones abiertas para Daniel
- Opción A o B (se recomienda A).
- Droplet nuevo permanente (se recomienda) o compartido.
- Proxy: Caddy (certificados automáticos) o Nginx.
- Tamaño del Droplet y costo mensual aceptable.
- Si el despliegue lo dispara la CI o es manual al principio.

## Riesgos
- Costo mensual fijo que hoy no existe.
- Dos lugares que muestran la demo (cPanel y Droplet): mantenerlas con la misma versión.
- Un servidor permanente es superficie de ataque: SEC-009 no es opcional.
