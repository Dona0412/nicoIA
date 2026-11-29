import type { Metadata } from "next";
import Link from "next/link";
import { Subtitulo, Tarjeta, Titulo, Vacio } from "@/componentes/ui";
import { NOMBRE_GRADO, haceDias } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import { FormularioAula } from "./formularios";

export const metadata: Metadata = { title: "Mis aulas" };

interface FilaAula {
  id: string;
  nombre: string;
  grado: number;
  alumnos: { id: string; activo: boolean }[];
}

export default async function MisAulas() {
  const { supabase, miembro } = await requerirMiembro();
  const hace7dias = new Date(haceDias(7)).toISOString();

  // RLS: un docente recibe solo sus aulas; un admin, todas las de su organización.
  const [{ data: aulas }, { data: lecturas }] = await Promise.all([
    supabase.from("aulas").select("id, nombre, grado, alumnos(id, activo)").order("grado").order("nombre"),
    supabase.from("lecturas").select("alumno:alumnos(aula_id)").gte("inicio", hace7dias),
  ]);

  const lecturasPorAula = new Map<string, number>();
  for (const l of (lecturas ?? []) as unknown as { alumno: { aula_id: string } | null }[]) {
    if (l.alumno) lecturasPorAula.set(l.alumno.aula_id, (lecturasPorAula.get(l.alumno.aula_id) ?? 0) + 1);
  }
  const lista = (aulas ?? []) as FilaAula[];

  return (
    <>
      <Titulo
        detalle={miembro.rol === "admin" ? "Como admin, ves todas las aulas de la organización." : undefined}
      >
        Mis aulas
      </Titulo>

      {lista.length === 0 ? (
        <Vacio>Todavía no tenés aulas. Creá la primera acá abajo.</Vacio>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((a) => (
            <li key={a.id}>
              <Link
                href={`/docente/aulas/${a.id}`}
                className="flex h-full flex-col gap-2 rounded-3xl border border-borde bg-white p-5 hover:border-tinta"
              >
                <span className="text-sm font-bold text-tinta-suave">{NOMBRE_GRADO[a.grado]}</span>
                <span className="text-xl font-extrabold">{a.nombre}</span>
                <span className="text-tinta-suave">
                  {a.alumnos.filter((x) => x.activo).length} chicos · {lecturasPorAula.get(a.id) ?? 0}{" "}
                  lecturas esta semana
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Tarjeta className="flex flex-col gap-4">
        <Subtitulo>Nueva aula</Subtitulo>
        <FormularioAula />
      </Tarjeta>
    </>
  );
}
