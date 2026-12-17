import type { NextConfig } from "next";
import path from "path";
import { DESTINO_RAIZ, modoSoloAgro } from "./lib/agro/solo-agro";
import { cabecerasDeLaApp } from "./lib/cabeceras-seguridad";

const nextConfig: NextConfig = {
  // Dos formas de correr este mismo código (AGR-004, R9):
  //  - El sitio completo va a la Web App de Hostinger con `npm run cpanel` (BASE-003).
  //  - La imagen Docker standalone (`NEXT_STANDALONE=1`, ver Dockerfile) la usa la Plataforma Agro en su
  //    Droplet permanente, compilada y ejecutada con `AGRO_ONLY=1` para servir solo `/sectores/agro/**`.
  ...(process.env.NEXT_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // Rutas antiguas de la demo agro (AGR-003, R5). Lista fija con destinos relativos del propio sitio:
  // ningún destino se toma de parámetros del navegador (SEC-005).
  async redirects() {
    return [
      { source: "/apps/agro", destination: "/sectores/agro/plataforma", permanent: true },
      { source: "/apps/agro/:path*", destination: "/sectores/agro/plataforma/:path*", permanent: true },
      // AGRO_ONLY: la raíz lleva a la demo con un destino relativo fijo (proxy.ts no admite Location relativa).
      ...(modoSoloAgro() ? [{ source: "/", destination: DESTINO_RAIZ, permanent: true }] : []),
    ];
  },
  // No publicar la tecnología del servidor (SEC-005 R2), en ambos modos.
  poweredByHeader: false,
  // Cabeceras de seguridad en todas las rutas, incluidos estáticos, /api, 404 y redirecciones (BASE-003 T12).
  // Modo normal: básicas + HSTS + X-Frame-Options + CSP mínima. AGRO_ONLY: solo las básicas (HSTS lo pone
  // Caddy; la CSP con nonce se agrega en proxy.ts).
  async headers() {
    return [{ source: "/:path*", headers: cabecerasDeLaApp(modoSoloAgro()) }];
  },
  turbopack: {
    root: path.join(__dirname),
  },
  // `next dev` no escribe instrucciones para agentes de IA en apps/sitio/AGENTS.md: en este repo viven en el
  // AGENTS.md de la raíz. Las actualizaciones de seguridad las vigilan `npm audit` en la CI y Dependabot.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
