# SEC-005 · Entradas, contenido y archivos

> Story points: **5** · Responsable: Daniel Silva · Depende de: SEC-001

## Problema
Un script en el nombre del perfil se ejecuta en el navegador de todo el que abre la página (XSS almacenado), y un archivo «imagen» que en realidad es una webshell entrega el servidor completo.

## Requisitos
- **R1** **XSS:** toda salida se escapa (React lo hace por defecto; prohibido `dangerouslySetInnerHTML` salvo HTML sanitizado con DOMPurify). Markdown del chat renderizado sin HTML crudo.
- **R2** **Content Security Policy** estricta con nonces, más `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors` y HSTS.
- **R3** **Validación de entradas** con esquemas (zod en TypeScript, Pydantic en Python): tipo, longitud, formato. Rechazar lo que no cumple.
- **R4** **Inyección SQL:** solo consultas parametrizadas u ORM; nada de concatenar texto del usuario.
- **R5** **Archivos subidos:** lista blanca de tipos verificada por contenido (bytes mágicos), no por extensión; las imágenes se re-codifican (eliminan scripts y metadatos); PDFs con tamaño máximo; nombre aleatorio; guardados fuera de la carpeta pública o en almacenamiento de objetos; nunca ejecutables; servidos con `Content-Disposition` y tipo correcto.
- **R6** **SSRF:** las URLs que ingresa un usuario (webhooks, imágenes remotas) se validan contra una lista permitida y nunca apuntan a la red interna.
- **R7** **Clickjacking:** `frame-ancestors 'none'` salvo los dominios que embeban a propósito.
- **R8** **Recorrido de rutas:** ningún nombre de archivo del usuario llega al sistema de archivos sin normalizar y validar.
- **R9** **SVG** subidos se tratan como no confiables (se convierten a PNG o se rechazan); PDFs sin JavaScript embebido.
- **R10** **Inyección en exportaciones CSV/Excel:** celdas que empiezan con `=`, `+`, `-` o `@` se escapan antes de exportar.
- **R11** **ReDoS:** sin expresiones regulares vulnerables sobre texto del usuario; límites de tamaño antes de procesar.
- **R12** **CORS** con lista explícita de orígenes; nunca `*` con credenciales.

## Criterios de aceptación
- **AC1** · Pruebas: un perfil con `<script>` se muestra como texto; un `.php` renombrado a `.jpg` se rechaza; la cabecera CSP está presente en todas las páginas.
