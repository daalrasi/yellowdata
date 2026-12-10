/**
 * Modo `AGRO_ONLY=1` (AGR-004, R9): la imagen del Droplet sirve solo la Plataforma Agro.
 * Toda la decisión de rutas vive aquí, como función pura y sin acceso a la petición, para probarla
 * sin levantar Next. Lo usa `proxy.ts` (Next 16) y `next.config.ts`.
 *
 * Seguridad (SEC-005): el destino de una redirección sale de una constante fija; nunca del host de la
 * petición ni de un parámetro. Rutas ambiguas (`//x`, `\x`, `%2F%2Fx`, `..`) no se reenvían.
 */

/** Sitio principal (cPanel). Constante fija: el host nunca se toma de la petición. */
export const SITIO_PRINCIPAL = "https://yellowdata.com.co";

/**
 * Destino de `/`. Se eligió la demo (`/sectores/agro/plataforma`) y no la página del sector
 * (`/sectores/agro`) porque AGR-004 AC1 pide que la URL del Droplet cargue la demo con su banner.
 */
export const DESTINO_RAIZ = "/sectores/agro/plataforma";

const PREFIJO_AGRO = ["sectores", "agro"];
const ARCHIVOS_PERMITIDOS = new Set(["favicon.ico"]);

export type Decision =
  | { tipo: "permitir" }
  | { tipo: "no-encontrado" }
  | { tipo: "redirigir"; destino: string };

/** El modo se activa solo con el valor exacto "1" (en el build y en la ejecución). */
export function modoSoloAgro(valor: string | undefined = process.env.AGRO_ONLY): boolean {
  return valor === "1";
}

function decodificar(segmento: string): string | null {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return null;
  }
}

/** Un segmento decodificado es peligroso si puede cambiar la ruta o el host al reenviarlo. */
function segmentoPeligroso(decodificado: string): boolean {
  return (
    decodificado === "." ||
    decodificado === ".." ||
    decodificado.includes("/") ||
    decodificado.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(decodificado)
  );
}

/**
 * Decide qué hacer con una ruta (`pathname` tal como llega, con su codificación) y su `search`.
 * - `/` → redirige a la demo (ruta relativa: no usa el host de la petición).
 * - `/sectores/agro`, `/sectores/agro/**`, `/_next/**` y `/favicon.ico` → se sirven.
 * - `/api` y `/api/**` → 404 (nunca se redirige: no existe en esta imagen).
 * - Cualquier otra → 308 a `SITIO_PRINCIPAL` + la misma ruta; si la ruta es ambigua, a `SITIO_PRINCIPAL/`.
 */
export function decidirRuta(pathname: string, search = ""): Decision {
  if (typeof pathname !== "string" || !pathname.startsWith("/")) {
    return { tipo: "redirigir", destino: `${SITIO_PRINCIPAL}/` };
  }
  if (pathname === "/") return { tipo: "redirigir", destino: DESTINO_RAIZ };

  // Una sola barra final es normal; cualquier otro segmento vacío (`//`) es ambiguo.
  const crudos = pathname.slice(1).replace(/\/$/, "").split("/");
  const decodificados = crudos.map(decodificar);

  // `/api` se decide primero y también con codificación (`/%61pi`): Next decodifica antes de enrutar.
  if ((decodificados[0] ?? crudos[0]).toLowerCase() === "api") return { tipo: "no-encontrado" };

  const ambigua = decodificados.some((s, i) => s === null || s === "" || segmentoPeligroso(s) || crudos[i] === "");
  if (ambigua) return { tipo: "redirigir", destino: `${SITIO_PRINCIPAL}/` };

  const [primero, segundo] = decodificados as string[];
  if (primero === "_next") return { tipo: "permitir" };
  if (decodificados.length === 1 && ARCHIVOS_PERMITIDOS.has(primero)) return { tipo: "permitir" };
  if (primero === PREFIJO_AGRO[0] && segundo === PREFIJO_AGRO[1]) return { tipo: "permitir" };

  // Los segmentos ya se validaron: se reenvía la ruta original (con su codificación).
  const consulta = search.startsWith("?") && !/[\r\n]/.test(search) ? search : "";
  return { tipo: "redirigir", destino: `${SITIO_PRINCIPAL}${pathname}${consulta}` };
}

/** Cabeceras que se envían iguales desde la app y desde Caddy (sin valores contradictorios). */
export const CABECERAS_BASICAS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), fullscreen=(self)",
};

/**
 * CSP con nonce por petición (SEC-005 R2). Sin `'unsafe-inline'` en `script-src`.
 * `style-src` también usa nonce; `style-src-attr 'unsafe-inline'` cubre solo atributos `style=""`
 * (React/framer-motion los renderizan en el HTML), que un nonce no puede autorizar y que no ejecutan código.
 * No lleva `upgrade-insecure-requests`: HTTP→HTTPS lo hacen Caddy y HSTS.
 */
export function construirCsp(nonce: string, dev = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
