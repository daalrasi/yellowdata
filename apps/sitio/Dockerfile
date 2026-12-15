# syntax=docker/dockerfile:1
# Imagen standalone de apps/sitio. La usa la Plataforma Agro en su Droplet permanente (AGR-004),
# compilada con AGRO_ONLY=1: sirve solo /sectores/agro/** y redirige o niega el resto.
# El sitio completo va a la Web App de Hostinger con `node server.js` (ver README), no con esta imagen.
#
#   docker build --build-arg AGRO_ONLY=1 -t yellowdata-agro:local .
#
# Sin secretos ni variables del asistente: la imagen no recibe ASSISTANT_API_URL ni llaves, y
# .dockerignore deja fuera .env* (SEC-003). AGRO_ONLY debe valer lo mismo al compilar y al ejecutar.

# ERR-011 (SEC-003 R6): la base va fijada por el digest del índice multi-arquitectura (node 22 sobre Alpine).
# Se repite en las tres etapas a propósito: Dependabot (docker, /apps/sitio) solo actualiza referencias
# `imagen:etiqueta@sha256:...` escritas literalmente en cada FROM, no las que salen de un ARG.
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS build
ARG AGRO_ONLY=0
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_STANDALONE=1 AGRO_ONLY=${AGRO_ONLY}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS runtime
ARG AGRO_ONLY=0
WORKDIR /app
# ERR-011: la imagen final lleva solo lo que se ejecuta (`node server.js`). npm, npx, corepack y yarn sirven
# para compilar (etapas deps y build, que no se publican) y son superficie de ataque sin uso aquí: Trivy
# encontró 35 avisos corregibles en el npm empaquetado. Se borran enlaces y carpetas; el healthcheck usa
# `wget` de busybox y deploy/agro no invoca ninguna de estas herramientas.
RUN rm -rf /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg \
        /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 AGRO_ONLY=${AGRO_ONLY}
# UID/GID fijos: el compose usa `user: "10001:10001"` y un sistema de archivos de solo lectura.
RUN addgroup -S -g 10001 app && adduser -S -u 10001 -G app app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
RUN mkdir -p .data .next/cache && chown app:app .data .next/cache
USER app
EXPOSE 3000
# Ruta que existe en los dos modos; en AGRO_ONLY `/` redirige y no sirve para la salud.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3000/sectores/agro/plataforma >/dev/null || exit 1
CMD ["node", "server.js"]
