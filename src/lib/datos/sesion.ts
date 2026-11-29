import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { crearClienteServidor } from "@/lib/supabase/server";

export interface Miembro {
  id: string;
  rol: "admin" | "docente";
  nombre_visible: string;
  organizacion: { id: string; nombre: string; guardar_audio: boolean; consentimiento_version: string };
}

/**
 * Usuario logueado y su membresía. Valida la sesión contra Supabase Auth en
 * cada request (no confía solo en la cookie). Cacheado por request.
 */
export const sesionActual = cache(async () => {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, usuario: null, miembro: null };

  const { data } = await supabase
    .from("miembros")
    .select(
      "id, rol, nombre_visible, organizacion:organizaciones(id, nombre, guardar_audio, consentimiento_version)",
    )
    .eq("id", user.id)
    .maybeSingle();

  return { supabase, usuario: user, miembro: (data as Miembro | null) ?? null };
});

/** Para páginas y acciones que necesitan un docente con organización. */
export async function requerirMiembro() {
  const s = await sesionActual();
  if (!s.usuario) redirect("/docente/ingresar");
  if (!s.miembro) redirect("/docente/bienvenida");
  return { supabase: s.supabase, usuario: s.usuario, miembro: s.miembro };
}

/** Registra una acción sensible en la auditoría de la organización. Nunca falla la acción principal. */
export async function auditar(
  accion: "exportar_csv" | "corregir_lectura" | "escuchar_audio" | "borrar_alumno" | "borrar_datos",
  objeto: string,
) {
  const { supabase, miembro } = await requerirMiembro();
  const { error } = await supabase
    .from("eventos_auditoria")
    .insert({ organizacion_id: miembro.organizacion.id, miembro_id: miembro.id, accion, objeto });
  if (error) console.error("No se pudo registrar el evento de auditoría", error.code);
}
