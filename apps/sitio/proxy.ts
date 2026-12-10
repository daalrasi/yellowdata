import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { CABECERAS_BASICAS, construirCsp, decidirRuta, modoSoloAgro } from "@/lib/agro/solo-agro";

/**
 * Proxy de Next 16 (antes `middleware.ts`). Solo actúa con `AGRO_ONLY=1` (AGR-004); sin la variable
 * deja pasar todo y el sitio se comporta como siempre (cPanel, `next start`).
 */
export function proxy(request: NextRequest) {
  if (!modoSoloAgro()) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const decision = decidirRuta(pathname, search);

  if (decision.tipo === "no-encontrado") {
    return conCabeceras(new NextResponse("No encontrado", { status: 404 }));
  }
  if (decision.tipo === "redirigir") {
    // `/` lo redirige `redirects()` de next.config.ts (el proxy no admite Location relativa y no se
    // debe armar con el host de la petición); aquí solo llegan las rutas del sitio principal.
    if (decision.destino.startsWith("/")) return conCabeceras(new NextResponse("No encontrado", { status: 404 }));
    // Los `<Link>` del Navbar y el Footer hacia el sitio principal prefetchean con fetch(): seguir esa
    // redirección sería una petición a otro dominio (la CSP la bloquea y cuenta como externa). Next quita
    // sus cabeceras RSC antes del proxy, pero el navegador marca esas peticiones con Sec-Fetch-Mode
    // distinto de "navigate". Se responde 204 sin Location: Next lo toma como "navegación completa" y al
    // hacer clic el navegador sí recibe el 308. curl y las navegaciones normales no se ven afectados.
    // La respuesta depende de Sec-Fetch-Mode: `Vary` y `no-store` evitan que una caché intermedia
    // (Cloudflare) sirva el 204 a una navegación o el 308 a un prefetch. Ver README: Cloudflare no debe
    // cachear estas redirecciones.
    const variables = { Vary: "Sec-Fetch-Mode", "Cache-Control": "no-store" };
    if (esPeticionDeScript(request)) {
      return conCabeceras(new NextResponse(null, { status: 204, headers: variables }));
    }
    return conCabeceras(new NextResponse(null, { status: 308, headers: { ...variables, Location: decision.destino } }));
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = construirCsp(nonce, process.env.NODE_ENV === "development");
  const cabecerasPeticion = new Headers(request.headers);
  cabecerasPeticion.set("x-nonce", nonce);
  cabecerasPeticion.set("Content-Security-Policy", csp);

  const respuesta = NextResponse.next({ request: { headers: cabecerasPeticion } });
  respuesta.headers.set("Content-Security-Policy", csp);
  return conCabeceras(respuesta);
}

function esPeticionDeScript(request: NextRequest): boolean {
  const modo = request.headers.get("sec-fetch-mode");
  return modo !== null && modo !== "navigate";
}

function conCabeceras(respuesta: NextResponse): NextResponse {
  for (const [nombre, valor] of Object.entries(CABECERAS_BASICAS)) respuesta.headers.set(nombre, valor);
  return respuesta;
}

export const config = {
  // Todo menos `/` (la redirige next.config.ts) y los estáticos de Next y el favicon (esos reciben las
  // cabeceras básicas desde next.config.ts).
  matcher: ["/((?!_next/static|_next/image|favicon.ico).+)"],
};
