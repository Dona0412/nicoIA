import { NextResponse, type NextRequest } from "next/server";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esquemaConfirmacion } from "@/lib/validacion/auth";

/**
 * Destino de los links de los emails (confirmación de cuenta y magic link).
 * Verifica el token_hash del lado del servidor y deja la sesión en cookies.
 * No acepta un parámetro de "redirigir a" para evitar open redirects.
 */
export async function GET(request: NextRequest) {
  const datos = esquemaConfirmacion.safeParse({
    token_hash: request.nextUrl.searchParams.get("token_hash"),
    type: request.nextUrl.searchParams.get("type"),
  });
  if (!datos.success) return NextResponse.redirect(new URL("/docente/ingresar?error=link", request.url));

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: datos.data.token_hash,
    type: datos.data.type,
  });
  if (error) return NextResponse.redirect(new URL("/docente/ingresar?error=link", request.url));

  return NextResponse.redirect(new URL("/docente", request.url));
}
