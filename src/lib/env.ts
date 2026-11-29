import "server-only";
import { z } from "zod";

/**
 * Variables de entorno del servidor, validadas con Zod.
 *
 * Ninguna lleva el prefijo NEXT_PUBLIC_: el navegador nunca habla directo con
 * Supabase ni con los proveedores de IA, así que ninguna clave llega al cliente.
 */
const esquemaEnv = z.object({
  SUPABASE_URL: z.url(),
  // Clave "publishable" (antes "anon"). Es segura solo porque RLS protege todas las tablas.
  SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
});

export type EnvServidor = z.infer<typeof esquemaEnv>;

let cache: EnvServidor | undefined;

/** Lee y valida el entorno una sola vez. Falla con un mensaje claro si falta algo. */
export function envServidor(): EnvServidor {
  if (cache) return cache;
  const resultado = esquemaEnv.safeParse(process.env);
  if (!resultado.success) {
    // Solo nombres de variables, nunca valores.
    const faltan = resultado.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Variables de entorno inválidas o faltantes: ${faltan}. Mirá .env.example.`);
  }
  cache = resultado.data;
  return cache;
}
