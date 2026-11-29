import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvatarCirculo } from "@/componentes/avatar";
import { GraficoPpm } from "@/componentes/grafico-ppm";
import { ESTILO_BOTON, Insignia, Subtitulo, Tarjeta, Titulo, Vacio } from "@/componentes/ui";
import { fechaCorta, fechaHora, NOMBRE_GRADO, numero } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import { referencia } from "@/lib/lectura/referencias";
import { separarEnSilabas } from "@/lib/lectura/silabas";
import { cambiarActivoAlumno } from "../../acciones";
import { FormularioBorrarAlumno } from "../../formularios";

export const metadata: Metadata = { title: "Alumno" };

interface Lectura {
  id: string;
  inicio: string;
  ppm_correctas: number;
  precision: number;
  palabras_totales: number;
  pistas_usadas: number;
  revisada_en: string | null;
  texto: { titulo: string } | null;
}

export default async function PaginaAlumno({ params }: PageProps<"/docente/alumnos/[id]">) {
  const { id } = await params;
  const { supabase } = await requerirMiembro();

  const { data: alumno } = await supabase
    .from("alumnos")
    .select(
      "id, apodo, grado, avatar, activo, consentimiento_version, consentimiento_fecha, aula:aulas(id, nombre)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!alumno) notFound();
  const aula = alumno.aula as unknown as { id: string; nombre: string };

  const { data: lecturasData } = await supabase
    .from("lecturas")
    .select(
      "id, inicio, ppm_correctas, precision, palabras_totales, pistas_usadas, revisada_en, texto:textos(titulo)",
    )
    .eq("alumno_id", id)
    .order("inicio", { ascending: false })
    .limit(200);
  const lecturas = (lecturasData ?? []) as unknown as Lectura[];

  // Palabras que más cuestan en las últimas 10 lecturas.
  const ultimas = lecturas.slice(0, 10).map((l) => l.id);
  const { data: dificiles } = ultimas.length
    ? await supabase
        .from("palabras_leidas")
        .select("palabra_esperada, estado, pista_usada")
        .in("lectura_id", ultimas)
        .or("estado.in.(mal_leida,salteada),pista_usada.gt.0")
        .limit(2000)
    : { data: [] };
  const conteo = new Map<string, { palabra: string; veces: number }>();
  for (const p of (dificiles ?? []) as { palabra_esperada: string }[]) {
    const clave = p.palabra_esperada.toLowerCase();
    const actual = conteo.get(clave) ?? { palabra: p.palabra_esperada, veces: 0 };
    actual.veces++;
    conteo.set(clave, actual);
  }
  const masDificiles = [...conteo.values()].sort((a, b) => b.veces - a.veces).slice(0, 8);

  const ref = referencia(alumno.grado as number);
  const serie = [...lecturas]
    .reverse()
    .slice(-20)
    .map((l) => ({ fecha: fechaCorta(l.inicio), ppm: Number(l.ppm_correctas) }));

  return (
    <>
      <nav aria-label="Ubicación" className="text-sm">
        <Link href={`/docente/aulas/${aula.id}`} className={ESTILO_BOTON.texto}>
          ← {aula.nombre}
        </Link>
      </nav>
      <div className="flex items-center gap-4">
        <AvatarCirculo clave={alumno.avatar as string} tamano="medio" />
        <Titulo detalle={`${NOMBRE_GRADO[alumno.grado as number]} · ${lecturas.length} lecturas`}>
          {alumno.apodo as string}
        </Titulo>
        {!alumno.activo && <Insignia tono="aviso">Oculto del modo aula</Insignia>}
      </div>

      <Tarjeta className="flex flex-col gap-3">
        <Subtitulo>Palabras correctas por minuto</Subtitulo>
        {serie.length ? (
          <GraficoPpm puntos={serie} meta={ref.metaPpm} />
        ) : (
          <Vacio>Todavía no leyó. Abrí el modo aula para que lea su primera lectura.</Vacio>
        )}
      </Tarjeta>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Tarjeta className="flex flex-col gap-3">
          <Subtitulo>Lecturas</Subtitulo>
          {lecturas.length === 0 ? (
            <Vacio>Sin lecturas todavía.</Vacio>
          ) : (
            <div className="-mx-4 overflow-x-auto sm:mx-0">
              <table className="w-full min-w-[30rem] text-left">
                <thead className="text-sm text-tinta-suave">
                  <tr className="border-b border-borde">
                    <th className="px-4 py-2">Fecha</th>
                    <th className="px-2 py-2">Texto</th>
                    <th className="px-2 py-2 text-right">ppm correctas</th>
                    <th className="px-2 py-2 text-right">Precisión</th>
                    <th className="px-4 py-2">Revisión</th>
                  </tr>
                </thead>
                <tbody>
                  {lecturas.map((l) => (
                    <tr key={l.id} className="border-b border-borde last:border-0">
                      <td className="px-4 py-2">
                        <Link
                          href={`/docente/lecturas/${l.id}`}
                          className="font-bold underline underline-offset-4"
                        >
                          {fechaHora(l.inicio)}
                        </Link>
                      </td>
                      <td className="px-2 py-2">{l.texto?.titulo ?? "—"}</td>
                      <td className="px-2 py-2 text-right font-bold tabular-nums">
                        {numero(l.ppm_correctas, 1)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{numero(l.precision, 0)}%</td>
                      <td className="px-4 py-2">
                        {l.revisada_en ? <Insignia tono="ok">Revisada</Insignia> : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>

        <div className="flex flex-col gap-6">
          <Tarjeta className="flex flex-col gap-3">
            <Subtitulo>Palabras que más cuestan</Subtitulo>
            {masDificiles.length === 0 ? (
              <p className="text-tinta-suave">Ninguna por ahora.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-borde">
                {masDificiles.map((p) => (
                  <li key={p.palabra} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      <span className="font-lectura text-lg font-bold">{p.palabra}</span>{" "}
                      <span className="text-sm text-tinta-suave">
                        {separarEnSilabas(p.palabra).join(" · ")}
                      </span>
                    </span>
                    <Insignia>{p.veces}×</Insignia>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-sm text-tinta-suave">
              Mal leídas, salteadas o con pista en las últimas 10 lecturas.
            </p>
          </Tarjeta>

          <Tarjeta className="flex flex-col gap-3">
            <Subtitulo>Datos y privacidad</Subtitulo>
            <p className="text-sm text-tinta-suave">
              Consentimiento versión {alumno.consentimiento_version as string}, registrado el{" "}
              {fechaCorta(alumno.consentimiento_fecha as string)}.
            </p>
            <form action={cambiarActivoAlumno}>
              <input type="hidden" name="alumnoId" value={id} />
              <input type="hidden" name="activo" value={alumno.activo ? "no" : "si"} />
              <button type="submit" className={ESTILO_BOTON.secundario}>
                {alumno.activo ? "Ocultar del modo aula" : "Volver a mostrar en el modo aula"}
              </button>
            </form>
            <details>
              <summary className="cursor-pointer font-bold text-rojo">Borrar todos sus datos</summary>
              <div className="mt-3">
                <FormularioBorrarAlumno alumnoId={id} apodo={alumno.apodo as string} />
              </div>
            </details>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
