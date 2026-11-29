import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { envServidor } from "@/lib/env";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 * Usa la sesión del docente guardada en cookies httpOnly; todas las consultas
 * pasan por Row Level Security con el usuario logueado.
 */
export async function crearClienteServidor() {
  const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = envServidor();
  const almacen = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return almacen.getAll();
      },
      setAll(cookiesParaSetear) {
        try {
          for (const { name, value, options } of cookiesParaSetear) {
            almacen.set(name, value, options);
          }
        } catch {
          // Desde un Server Component no se pueden escribir cookies. No pasa nada:
          // el proxy refresca la sesión en cada request.
        }
      },
    },
  });
}
