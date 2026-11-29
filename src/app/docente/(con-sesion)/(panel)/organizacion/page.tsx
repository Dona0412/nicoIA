import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Insignia, Subtitulo, Tarjeta, Titulo } from "@/componentes/ui";
import { NOMBRE_GRADO, numero, haceDias } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import { necesitaAyuda } from "@/lib/lectura/referencias";
import { asignarDocente, regenerarCodigo } from "../acciones";
import { FormularioOrganizacion } from "../formularios";

export const metadata: Metadata = { title: "Organización" };

function mediana(v: number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export default async function Organizacion() {
  const { supabase, miembro } = await requerirMiembro();
  if (miembro.rol !== "admin") redirect("/docente");

  const hace7dias = new Date(haceDias(7)).toISOString();
  const [{ data: codigo }, { data: miembros }, { data: aulas }, { data: lecturas }] = await Promise.all([
    supabase.from("codigos_invitacion").select("codigo").maybeSingle(),
    supabase.from("miembros").select("id, nombre_visible, rol").order("nombre_visible"),
    supabase
      .from("aulas")
      .select("id, nombre, grado, alumnos(id, activo, grado), aulas_docentes(miembro_id)")
      .order("grado")
      .order("nombre"),
    supabase
      .from("lecturas")
      .select("alumno_id, inicio, ppm_correctas, precision, segundos_leyendo")
      .order("inicio", { ascending: false })
      .limit(5000),
  ]);

  type Aula = {
    id: string;
    nombre: string;
    grado: number;
    alumnos: { id: string; activo: boolean; grado: number }[];
    aulas_docentes: { miembro_id: string }[];
  };
  type L = {
    alumno_id: string;
    inicio: string;
    ppm_correctas: number;
    precision: number;
    segundos_leyendo: number;
  };
  const todas = (lecturas ?? []) as L[];
  const ultimaPorAlumno = new Map<string, L>();
  for (const l of todas) if (!ultimaPorAlumno.has(l.alumno_id)) ultimaPorAlumno.set(l.alumno_id, l);
  const docentes = (miembros ?? []) as { id: string; nombre_visible: string; rol: string }[];

  const resumen = ((aulas ?? []) as Aula[]).map((a) => {
    const activos = a.alumnos.filter((x) => x.activo);
    const ids = new Set(activos.map((x) => x.id));
    const semana = todas.filter((l) => ids.has(l.alumno_id) && l.inicio >= hace7dias);
    const ultimas = activos.map((x) => ultimaPorAlumno.get(x.id)).filter((l): l is L => !!l);
    return {
      ...a,
      chicos: activos.length,
      minutos: semana.reduce((s, l) => s + Number(l.segundos_leyendo), 0) / 60,
      lecturasSemana: semana.length,
      medianaPpm: mediana(ultimas.map((l) => Number(l.ppm_correctas))),
      enAlerta: activos.filter((x) => {
        const u = ultimaPorAlumno.get(x.id);
        return necesitaAyuda(
          x.grado,
          u && { ppmCorrectas: Number(u.ppm_correctas), precision: Number(u.precision) },
        );
      }).length,
    };
  });

  return (
    <>
      <Titulo detalle="Solo lo ven quienes administran.">{miembro.organizacion.nombre}</Titulo>

      <Tarjeta className="flex flex-col gap-3">
        <Subtitulo>Resumen por aula</Subtitulo>
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[34rem] text-left">
            <thead className="text-sm text-tinta-suave">
              <tr className="border-b border-borde">
                <th className="px-4 py-2">Aula</th>
                <th className="px-2 py-2 text-right">Chicos</th>
                <th className="px-2 py-2 text-right">Lecturas (7 días)</th>
                <th className="px-2 py-2 text-right">Minutos (7 días)</th>
                <th className="px-2 py-2 text-right">Mediana ppm correctas</th>
                <th className="px-4 py-2 text-right">En alerta</th>
              </tr>
            </thead>
            <tbody>
              {resumen.map((a) => (
                <tr key={a.id} className="border-b border-borde last:border-0">
                  <td className="px-4 py-2">
                    <a href={`/docente/aulas/${a.id}`} className="font-bold underline underline-offset-4">
                      {a.nombre}
                    </a>
                    <span className="block text-sm text-tinta-suave">{NOMBRE_GRADO[a.grado]}</span>
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums">{a.chicos}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{a.lecturasSemana}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{numero(a.minutos, 0)}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {a.medianaPpm === null ? "—" : numero(a.medianaPpm, 1)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {a.enAlerta ? <Insignia tono="alerta">{a.enAlerta}</Insignia> : "0"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta className="flex flex-col gap-3">
          <Subtitulo>Invitar docentes</Subtitulo>
          <p className="text-tinta-suave">
            Pasales este código. Se crean la cuenta en Nico y, al entrar, lo escriben para sumarse.
          </p>
          <p className="rounded-2xl bg-crema p-4 text-center font-mono text-3xl font-bold tracking-widest">
            {(codigo?.codigo as string) ?? "—"}
          </p>
          <form action={regenerarCodigo}>
            <button type="submit" className="font-bold underline underline-offset-4">
              Generar un código nuevo (el anterior deja de servir)
            </button>
          </form>
        </Tarjeta>

        <Tarjeta className="flex flex-col gap-3">
          <Subtitulo>Datos de la organización</Subtitulo>
          <FormularioOrganizacion
            nombre={miembro.organizacion.nombre}
            version={miembro.organizacion.consentimiento_version}
          />
          <p className="text-sm text-tinta-suave">
            Privacidad: el audio de las lecturas no se guarda. Las fotos y PDF se procesan una vez y no se
            guardan.
          </p>
        </Tarjeta>
      </div>

      <Tarjeta className="flex flex-col gap-3">
        <Subtitulo>Docentes por aula</Subtitulo>
        <ul className="flex flex-col divide-y divide-borde">
          {resumen.map((a) => {
            const asignados = new Set(a.aulas_docentes.map((d) => d.miembro_id));
            return (
              <li key={a.id} className="flex flex-col gap-2 py-3">
                <span className="font-bold">{a.nombre}</span>
                <div className="flex flex-wrap gap-2">
                  {docentes.map((d) => {
                    const esta = asignados.has(d.id);
                    return (
                      <form key={d.id} action={asignarDocente}>
                        <input type="hidden" name="aulaId" value={a.id} />
                        <input type="hidden" name="docenteId" value={d.id} />
                        <input type="hidden" name="quitar" value={esta ? "si" : "no"} />
                        <button
                          type="submit"
                          aria-pressed={esta}
                          className={`min-h-10 rounded-full border-2 px-3 text-sm font-bold ${
                            esta ? "border-tinta bg-tinta text-crema" : "border-borde bg-white"
                          }`}
                        >
                          {esta ? "✓ " : "+ "}
                          {d.nombre_visible}
                          {d.rol === "admin" ? " (admin)" : ""}
                        </button>
                      </form>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-tinta-suave">Tocá un nombre para sumarlo o quitarlo del aula.</p>
      </Tarjeta>
    </>
  );
}
