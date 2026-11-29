import { z } from "zod";

/** Normaliza el email: sin espacios y en minúsculas. */
const email = z
  .string({ error: "Escribí tu email." })
  .trim()
  .toLowerCase()
  .min(1, "Escribí tu email.")
  .max(254, "Ese email es demasiado largo.")
  .pipe(z.email("Revisá el email, parece que no está bien escrito."));

/** Mismas reglas que supabase/config.jsonc: 10+ caracteres, minúsculas, mayúsculas y números. */
export const contrasenaNueva = z
  .string({ error: "Escribí una contraseña." })
  .min(10, "La contraseña tiene que tener al menos 10 caracteres.")
  .max(72, "La contraseña puede tener como máximo 72 caracteres.")
  .regex(/[a-z]/, "Agregá al menos una letra minúscula.")
  .regex(/[A-Z]/, "Agregá al menos una letra mayúscula.")
  .regex(/[0-9]/, "Agregá al menos un número.");

export const esquemaIngresoContrasena = z.object({
  email,
  contrasena: z.string().min(1, "Escribí tu contraseña.").max(72),
});

export const esquemaIngresoMagicLink = z.object({ email });

export const esquemaRegistro = z
  .object({
    email,
    contrasena: contrasenaNueva,
    repetirContrasena: z.string(),
    // Confirmación de que quien se registra es mayor de edad y trabaja en educación.
    soyAdulto: z.literal("si", { error: "Confirmá que sos mayor de edad y trabajás en educación." }),
  })
  .refine((d) => d.contrasena === d.repetirContrasena, {
    path: ["repetirContrasena"],
    message: "Las contraseñas no coinciden.",
  });

/** Tipos de token que acepta /auth/confirm (ver plantillas de email). */
export const esquemaConfirmacion = z.object({
  token_hash: z
    .string()
    .min(10)
    .max(200)
    .regex(/^[A-Za-z0-9_-]+$/),
  type: z.enum(["signup", "email"]),
});

/** Convierte los errores de Zod en { campo: mensaje } para mostrarlos en el formulario. */
export function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const issue of error.issues) {
    const campo = String(issue.path[0] ?? "formulario");
    salida[campo] ??= issue.message;
  }
  return salida;
}
