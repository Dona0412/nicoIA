import { NextResponse, type NextRequest } from "next/server";
import { construirCsp, generarNonce } from "@/lib/seguridad/cabeceras";
import { actualizarSesion } from "@/lib/supabase/proxy";

/**
 * Corre antes de cada página:
 *  1. Genera un nonce nuevo y arma la Content Security Policy.
 *  2. Refresca la sesión de Supabase del adulto.
 *  3. Protege las rutas del docente (/docente, salvo ingresar y registro) y el
 *     modo aula (/aula), que usa la sesión del docente que abrió la tablet.
 */
export async function proxy(request: NextRequest) {
  const nonce = generarNonce();
  const { protocol, hostname } = request.nextUrl;
  const esHttpLocal = protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");
  const csp = construirCsp({ nonce, esDesarrollo: process.env.NODE_ENV === "development", esHttpLocal });

  // Next.js lee la CSP de la request para ponerle el nonce a sus propios scripts.
  const cabecerasRequest = new Headers(request.headers);
  cabecerasRequest.set("x-nonce", nonce);
  cabecerasRequest.set("Content-Security-Policy", csp);

  const { respuesta, usuario } = await actualizarSesion(request, cabecerasRequest);

  const { pathname } = request.nextUrl;
  const esRutaPublica = pathname === "/docente/ingresar" || pathname === "/docente/registro";
  const esRutaProtegida = /^\/(docente|aula)(\/|$)/.test(pathname) && !esRutaPublica;
  let salida: NextResponse = respuesta;

  if (esRutaProtegida && !usuario) {
    salida = NextResponse.redirect(new URL("/docente/ingresar", request.url));
    // Conservar las cookies que haya actualizado Supabase.
    for (const cookie of respuesta.cookies.getAll()) salida.cookies.set(cookie);
  } else if (esRutaPublica && usuario) {
    salida = NextResponse.redirect(new URL("/docente", request.url));
    for (const cookie of respuesta.cookies.getAll()) salida.cookies.set(cookie);
  }

  salida.headers.set("Content-Security-Policy", csp);
  // Las páginas con sesión no se cachean en el navegador ni en la CDN.
  salida.headers.set("Cache-Control", "private, no-store");
  return salida;
}

export const config = {
  matcher: [
    {
      // Todo menos estáticos, imágenes optimizadas y archivos públicos.
      source: "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
