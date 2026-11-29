import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { hoyEnArgentina } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import type { Linea } from "@/lib/lectura/texto";
import { ModoAula, type ActividadAula, type AlumnoAula } from "./modo-aula";

export const metadata: Metadata = { title: "Modo aula" };
export const viewport: Viewport = { themeColor: "#CBE8F7" };

/**
 * Modo aula: la tablet (o el celular) que abrió el docente pasa a los chicos.
 * Los chicos no tienen cuenta: eligen su animalito y leen. Todo se guarda con
 * la sesión del docente.
 */
export default async function PaginaModoAula({ params }: PageProps<"/aula/[id]">) {
  const { id } = await params;
  const { supabase } = await requerirMiembro();

  const { data: aula } = await supabase.from("aulas").select("id, nombre, grado").eq("id", id).maybeSingle();
  if (!aula) notFound();

  const hoy = hoyEnArgentina();
  const [{ data: alumnos }, { data: asignaciones }] = await Promise.all([
    supabase
      .from("alumnos")
      .select("id, apodo, grado, avatar")
      .eq("aula_id", id)
      .eq("activo", true)
      .order("apodo"),
    supabase
      .from("asignaciones")
      .select("id, desde, hasta, texto:textos(id, titulo, nivel, contenido, aprobado_en)")
      .eq("aula_id", id)
      .lte("desde", hoy)
      .or(`hasta.is.null,hasta.gte.${hoy}`)
      .order("creado", { ascending: false }),
  ]);

  const actividades: ActividadAula[] = (
    (asignaciones ?? []) as unknown as {
      id: string;
      texto: {
        id: string;
        titulo: string;
        nivel: number;
        contenido: Linea[];
        aprobado_en: string | null;
      } | null;
    }[]
  )
    .filter((a) => a.texto?.aprobado_en)
    .map((a) => ({
      asignacionId: a.id,
      textoId: a.texto!.id,
      titulo: a.texto!.titulo,
      nivel: a.texto!.nivel,
      lineas: a.texto!.contenido.map((l) => ({ numero: l.numero, texto: l.texto })),
    }));

  const lista = (alumnos ?? []) as AlumnoAula[];
  const { data: hechas } = lista.length
    ? await supabase
        .from("lecturas")
        .select("alumno_id, asignacion_id")
        .in(
          "alumno_id",
          lista.map((a) => a.id),
        )
        .in(
          "asignacion_id",
          actividades.map((a) => a.asignacionId).concat("00000000-0000-0000-0000-000000000000"),
        )
    : { data: [] };
  const leidas: Record<string, string[]> = {};
  for (const h of (hechas ?? []) as { alumno_id: string; asignacion_id: string }[]) {
    (leidas[h.alumno_id] ??= []).push(h.asignacion_id);
  }

  return (
    <ModoAula
      aula={{ id: aula.id as string, nombre: aula.nombre as string, grado: aula.grado as number }}
      alumnos={lista}
      actividades={actividades}
      leidas={leidas}
    />
  );
}
