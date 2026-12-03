import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refresca la sesión de Supabase en cada request (rota el token si venció) y
 * devuelve el usuario. Debe correr en el proxy para que los Server Components
 * siempre lean una sesión válida.
 *
 * `cabecerasRequest` son las cabeceras que se le pasan a la app (incluye el nonce de la CSP).
 */
export async function actualizarSesion(request: NextRequest, cabecerasRequest: Headers) {
  let respuesta = NextResponse.next({ request: { headers: cabecerasRequest } });

  const url = process.env.SUPABASE_URL;
  const clave = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) {
    // Sin configuración no hay sesión posible; la app mostrará el error al usarla.
    return { respuesta, usuario: null };
  }

  const supabase = createServerClient(url, clave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaSetear) {
        for (const { name, value } of cookiesParaSetear) request.cookies.set(name, value);
        // Las cabeceras que ve la app son una copia: hay que pasarle las cookies nuevas.
        cabecerasRequest.set("cookie", request.cookies.toString());
        respuesta = NextResponse.next({ request: { headers: cabecerasRequest } });
        for (const { name, value, options } of cookiesParaSetear) {
          respuesta.cookies.set(name, value, options);
        }
      },
    },
  });

  // getUser() valida el token contra Supabase Auth (no confía solo en la cookie).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { respuesta, usuario: user };
}
