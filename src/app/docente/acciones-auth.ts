"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { crearLimitador } from "@/lib/seguridad/limite-de-tasa";
import { crearClienteServidor } from "@/lib/supabase/server";
import {
  erroresPorCampo,
  esquemaIngresoContrasena,
  esquemaIngresoMagicLink,
  esquemaRegistro,
} from "@/lib/validacion/auth";

/**
 * Server Actions del login del docente.
 *
 * CSRF: Next.js solo acepta Server Actions por POST y compara el Origin con el
 * Host, así que un sitio ajeno no puede dispararlas. Las cookies de sesión de
 * Supabase son httpOnly y SameSite=Lax.
 */

export interface EstadoFormulario {
  estado: "inicial" | "error" | "ok";
  mensaje?: string;
  errores?: Record<string, string>;
  /** Para volver a mostrar el email si hubo un error (nunca la contraseña). */
  email?: string;
}

// 5 intentos por minuto por IP y por acción. Los rechazados también cuentan.
const limitar = crearLimitador({ maximo: 5, ventanaMs: 60_000 });

async function claveCliente(accion: string): Promise<string> {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconocida";
  return `${accion}:${ip}`;
}

async function demasiadosIntentos(accion: string): Promise<EstadoFormulario | null> {
  const { permitido, reintentarEnMs } = limitar(await claveCliente(accion));
  if (permitido) return null;
  const segundos = Math.ceil(reintentarEnMs / 1000);
  return {
    estado: "error",
    mensaje: `Hiciste muchos intentos seguidos. Probá de nuevo en ${segundos} segundos.`,
  };
}

function texto(formData: FormData, campo: string): string {
  const valor = formData.get(campo);
  return typeof valor === "string" ? valor : "";
}

export async function ingresarConContrasena(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const bloqueo = await demasiadosIntentos("ingresar");
  if (bloqueo) return bloqueo;

  const datos = esquemaIngresoContrasena.safeParse({
    email: texto(formData, "email"),
    contrasena: texto(formData, "contrasena"),
  });
  if (!datos.success) {
    return { estado: "error", errores: erroresPorCampo(datos.error), email: texto(formData, "email") };
  }

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: datos.data.email,
    password: datos.data.contrasena,
  });
  if (error) {
    // Mensaje genérico: no revelamos si el email existe.
    const sinConfirmar = error.code === "email_not_confirmed";
    return {
      estado: "error",
      mensaje: sinConfirmar
        ? "Todavía no confirmaste tu email. Buscá el mensaje que te mandamos."
        : "El email o la contraseña no son correctos.",
      email: datos.data.email,
    };
  }

  redirect("/docente");
}

export async function ingresarConMagicLink(
  _previo: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  const bloqueo = await demasiadosIntentos("magic-link");
  if (bloqueo) return bloqueo;

  const datos = esquemaIngresoMagicLink.safeParse({ email: texto(formData, "email") });
  if (!datos.success) {
    return { estado: "error", errores: erroresPorCampo(datos.error), email: texto(formData, "email") };
  }

  const supabase = await crearClienteServidor();
  // shouldCreateUser: false → las cuentas solo se crean desde /docente/registro.
  // Ignoramos el error a propósito para no revelar qué emails están registrados.
  await supabase.auth.signInWithOtp({ email: datos.data.email, options: { shouldCreateUser: false } });

  return {
    estado: "ok",
    mensaje: "Si ese email tiene una cuenta, te mandamos un link para entrar. Revisá tu correo.",
  };
}

export async function registrarse(_previo: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const bloqueo = await demasiadosIntentos("registro");
  if (bloqueo) return bloqueo;

  const datos = esquemaRegistro.safeParse({
    email: texto(formData, "email"),
    contrasena: texto(formData, "contrasena"),
    repetirContrasena: texto(formData, "repetirContrasena"),
    soyAdulto: texto(formData, "soyAdulto"),
  });
  if (!datos.success) {
    return { estado: "error", errores: erroresPorCampo(datos.error), email: texto(formData, "email") };
  }

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signUp({ email: datos.data.email, password: datos.data.contrasena });

  if (error?.code === "weak_password") {
    return {
      estado: "error",
      errores: { contrasena: "Esa contraseña es muy fácil de adivinar. Elegí otra." },
      email: datos.data.email,
    };
  }
  if (error && error.code !== "user_already_exists") {
    return { estado: "error", mensaje: "No pudimos crear la cuenta. Probá de nuevo en un rato." };
  }

  // Misma respuesta exista o no la cuenta (evita enumerar emails).
  return {
    estado: "ok",
    mensaje: "¡Listo! Te mandamos un email para confirmar tu cuenta. Abrilo y tocá el botón.",
  };
}

export async function salir(): Promise<void> {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/docente/ingresar");
}
