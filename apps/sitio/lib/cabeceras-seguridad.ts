/**
 * Cabeceras de seguridad de la app (SEC-005 R2, BASE-003 T12). Módulo sin dependencias: lo usan
 * `next.config.ts`, `proxy.ts` (modo AGRO_ONLY) y `lib/agro/solo-agro.ts`.
 */

/** Cabeceras que se envían iguales desde la app y desde Caddy (sin valores contradictorios). */
export const CABECERAS_BASICAS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)",
};

/**
 * CSP mínima del modo normal (Hostinger). Es mínima a propósito: solo cierra lo que no puede romper la
 * página (marcos ajenos, `<base>`, plugins y destinos de formularios). No restringe `script-src` ni
 * `style-src` porque el sitio completo usa scripts y estilos en línea (Next, framer-motion) y una política
 * estricta exige un nonce por petición en todas las rutas. Esa CSP con nonce para todo el sitio llega con
 * BASE-011 (rediseño); el modo AGRO_ONLY ya la tiene desde `proxy.ts`.
 */
export const CSP_MINIMA = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";

/** Cabeceras extra del modo normal. HSTS sin `includeSubDomains` ni `preload` por ahora (6 meses). */
export const CABECERAS_MODO_NORMAL: Record<string, string> = {
  "X-Frame-Options": "DENY",
  "Strict-Transport-Security": "max-age=15552000",
  "Content-Security-Policy": CSP_MINIMA,
};

/**
 * Cabeceras que `next.config.ts` aplica a todas las rutas. En AGRO_ONLY solo las básicas: HSTS lo pone
 * Caddy y la CSP con nonce la pone `proxy.ts`.
 */
export function cabecerasDeLaApp(soloAgro: boolean): { key: string; value: string }[] {
  const todas = soloAgro ? CABECERAS_BASICAS : { ...CABECERAS_BASICAS, ...CABECERAS_MODO_NORMAL };
  return Object.entries(todas).map(([key, value]) => ({ key, value }));
}
