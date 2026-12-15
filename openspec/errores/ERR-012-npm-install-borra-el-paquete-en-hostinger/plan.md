# Plan · ERR-012

1. **Reproducir.** Descomprimir el zip en `node:22-bookworm-slim` amd64, correr `npm install` y ver que `next` desaparece. Hecho.
2. **Corregir el empaquetador** (`apps/sitio/scripts/empaquetar-cpanel.mjs` y `arbol-paquete.mjs`): dependencias exactas, lock v3 desde el árbol instalado, `.npmrc` y manifiesto. Hecho.
3. **Endurecer el verificador** (`apps/sitio/scripts/verificar-paquete.mjs`):
   - `probarInstalacion` antes del arranque;
   - coherencia de dependencias y lock;
   - origen e integridad;
   - scripts de instalación;
   - nombres, enlaces y carpetas ocultas;
   - manifiesto;
   - secretos en archivos grandes.

   Hecho.
4. **Pruebas** (`verificar-paquete.test.ts`, 35 casos): una por cada regla y una que reproduce el fallo real. Hecho.
5. **CI** (`.github/workflows/sitio-paquete.yml`): verifica con `--lock-proyecto` y `--manifiesto`. Falta verla correr en GitHub.
6. **Despliegue en el dominio temporal de Hostinger** y prueba de páginas, chat local e imágenes. Hecho.
7. **Lección L-012** en el catálogo portable. Hecho.

## Decisiones
- **Lock armado desde el árbol, no con `npm install --package-lock-only`:** este último necesita red y volvería a agregar los paquetes que el standalone poda (`postcss`, los demás `@next/swc-*`). Hostinger los descargaría y el árbol dejaría de ser el verificado.
- **Gestor `npm`, no `bun`:** el paquete solo está probado con npm y Node 22.

## Riesgos
- **Hostinger cambia su proceso de despliegue** (por ejemplo, pasa a `npm ci` o borra `node_modules`). `npm ci` reinstala desde el registro con las mismas versiones e integridades del lock, sin scripts. El sitio arrancaría igual, pero con archivos completos en lugar de podados.
