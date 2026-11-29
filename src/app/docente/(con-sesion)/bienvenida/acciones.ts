"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { sesionActual } from "@/lib/datos/sesion";
import { erroresPorCampo } from "@/lib/validacion/auth";

export interface EstadoBienvenida {
  mensaje?: string;
  errores?: Record<string, string>;
}

const nombreVisible = z
  .string()
  .trim()
  .min(1, "Escribí cómo querés que te vean los demás docentes.")
  .max(60, "Usá hasta 60 caracteres.");

const esquemaCrear = z.object({
  organizacion: z.string().trim().min(2, "Escribí el nombre de la escuela u organización.").max(80),
  nombre: nombreVisible,
});

const esquemaUnirme = z.object({
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{10}$/, "El código tiene 10 letras y números."),
  nombre: nombreVisible,
});

const texto = (f: FormData, c: string) => (typeof f.get(c) === "string" ? (f.get(c) as string) : "");

export async function crearOrganizacion(_p: EstadoBienvenida, f: FormData): Promise<EstadoBienvenida> {
  const { supabase, usuario } = await sesionActual();
  if (!usuario) redirect("/docente/ingresar");
  const datos = esquemaCrear.safeParse({
    organizacion: texto(f, "organizacion"),
    nombre: texto(f, "nombre"),
  });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };

  const { error } = await supabase.rpc("crear_organizacion", {
    p_nombre: datos.data.organizacion,
    p_nombre_visible: datos.data.nombre,
  });
  if (error && error.code !== "23505")
    return { mensaje: "No pudimos crear la organización. Probá de nuevo." };
  redirect("/docente");
}

export async function unirmeAOrganizacion(_p: EstadoBienvenida, f: FormData): Promise<EstadoBienvenida> {
  const { supabase, usuario } = await sesionActual();
  if (!usuario) redirect("/docente/ingresar");
  const datos = esquemaUnirme.safeParse({ codigo: texto(f, "codigo"), nombre: texto(f, "nombre") });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };

  const { error } = await supabase.rpc("unirme_a_organizacion", {
    p_codigo: datos.data.codigo,
    p_nombre_visible: datos.data.nombre,
  });
  if (error?.code === "P0002")
    return { errores: { codigo: "Ese código no existe. Pedile uno nuevo a tu directora o director." } };
  if (error && error.code !== "23505") return { mensaje: "No pudimos sumarte. Probá de nuevo." };
  redirect("/docente");
}
