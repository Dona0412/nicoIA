import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvatarCirculo } from "@/componentes/avatar";
import { BotonLink, ESTILO_BOTON, Insignia, Subtitulo, Tarjeta, Titulo, Vacio } from "@/componentes/ui";
import { fechaCorta, NOMBRE_GRADO, numero, haceDias } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import { necesitaAyuda, PRECISION_ALERTA, referencia, sugerencia } from "@/lib/lectura/referencias";
import { cambiarActivoAlumno, quitarAsignacion } from "../../acciones";
import { FormularioAlumno, FormularioAsignacion } from "../../formularios";

export const metadata: Metadata = { title: "Aula" };

interface Alumno {
  id: string;
  apodo: string;
  grado: number;
  avatar: string;
  activo: boolean;
}
interface Lectura {
  id: string;
  alumno_id: string;
  inicio: string;
  ppm_correctas: number;
  precision: number;
}

export default async function PaginaAula({ params, searchParams }: PageProps<"/docente/aulas/[id]">) {
  const { id } = await params;
  const { filtro } = await searchParams;
  const { supabase, miembro } = await requerirMiembro();

  const { data: aula } = await supabase.from("aulas").select("id, nombre, grado").eq("id", id).maybeSingle();
  if (!aula) notFound();

  const [{ data: alumnosData }, { data: asignaciones }, { data: textos }] = await Promise.all([
    supabase.from("alumnos").select("id, apodo, grado, avatar, activo").eq("aula_id", id).order("apodo"),
    supabase
      .from("asignaciones")
      .select("id, desde, hasta, texto:textos(id, titulo, nivel, cantidad_palabras)")
      .eq("aula_id", id)
      .order("creado", { ascending: false }),
    supabase
      .from("textos")
      .select("id, titulo, nivel, cantidad_palabras")
      .not("aprobado_en", "is", null)
      .order("creado", { ascending: false }),
  ]);
  const alumnos = (alumnosData ?? []) as Alumno[];

  const { data: lecturasData } = alumnos.length
    ? await supabase
        .from("lecturas")
        .select("id, alumno_id, inicio, ppm_correctas, precision")
        .in(
          "alumno_id",
          alumnos.map((a) => a.id),
        )
        .order("inicio", { ascending: false })
        .limit(1000)
    : { data: [] };
  const lecturas = ((lecturasData ?? []) as Lectura[]).map((l) => ({
    ...l,
    ppm_correctas: Number(l.ppm_correctas),
    precision: Number(l.precision),
  }));

  const hace7dias = haceDias(7);
  const filas = alumnos
    .filter((a) => a.activo)
    .map((a) => {
      const suyas = lecturas.filter((l) => l.alumno_id === a.id);
      const [ultima, anterior] = suyas;
      const medidas = suyas
        .slice(0, 2)
        .map((l) => ({ ppmCorrectas: l.ppm_correctas, precision: l.precision }));
      return {
        alumno: a,
        ultima,
        tendencia: ultima && anterior ? Math.sign(ultima.ppm_correctas - anterior.ppm_correctas) : null,
        semana: suyas.filter((l) => new Date(l.inicio).getTime() >= hace7dias).length,
        alerta: necesitaAyuda(a.grado, medidas[0]),
        sugerencia: sugerencia(a.grado, medidas),
      };
    });
  const soloAyuda = filtro === "ayuda";
  const visibles = soloAyuda ? filas.filter((f) => f.alerta) : filas;
  const enAlerta = filas.filter((f) => f.alerta).length;
  const inactivos = alumnos.filter((a) => !a.activo);
  const ref = referencia(aula.grado as number);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Titulo detalle={NOMBRE_GRADO[aula.grado as number]}>{aula.nombre as string}</Titulo>
        <div className="flex flex-wrap gap-2">
          <BotonLink href={`/aula/${id}`}>Abrir modo aula</BotonLink>
          <a href={`/docente/aulas/${id}/csv`} className={ESTILO_BOTON.secundario} download>
            Exportar CSV
          </a>
        </div>
      </div>

      <Tarjeta className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Subtitulo>¿A quién escucho esta semana?</Subtitulo>
          <nav aria-label="Filtro" className="flex gap-2">
            <Link
              href={`/docente/aulas/${id}`}
              aria-current={!soloAyuda ? "page" : undefined}
              className="rounded-xl border-2 border-borde px-3 py-1.5 font-bold aria-[current=page]:border-tinta aria-[current=page]:bg-tinta aria-[current=page]:text-crema"
            >
              Todos ({filas.length})
            </Link>
            <Link
              href={`/docente/aulas/${id}?filtro=ayuda`}
              aria-current={soloAyuda ? "page" : undefined}
              className="rounded-xl border-2 border-borde px-3 py-1.5 font-bold aria-[current=page]:border-tinta aria-[current=page]:bg-tinta aria-[current=page]:text-crema"
            >
              Necesitan ayuda ({enAlerta})
            </Link>
          </nav>
        </div>
        <p className="text-sm text-tinta-suave">
          Alerta si la última lectura tuvo menos de {ref.alertaPpm} palabras correctas por minuto o menos de{" "}
          {PRECISION_ALERTA}% de precisión. Meta orientativa para {NOMBRE_GRADO[ref.grado]}: {ref.metaPpm} ppm
          correctas. Son referencias provisorias del piloto.
        </p>
        {visibles.length === 0 ? (
          <Vacio>
            {soloAyuda ? "Nadie en alerta. ¡Bien!" : "Todavía no hay chicos en el aula. Agregalos abajo."}
          </Vacio>
        ) : (
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <table className="w-full min-w-[36rem] text-left">
              <thead className="text-sm text-tinta-suave">
                <tr className="border-b border-borde">
                  <th className="px-4 py-2 font-bold">Chico</th>
                  <th className="px-2 py-2 font-bold">Última lectura</th>
                  <th className="px-2 py-2 text-right font-bold">ppm correctas</th>
                  <th className="px-2 py-2 text-right font-bold">Precisión</th>
                  <th className="px-2 py-2 text-right font-bold">Esta semana</th>
                  <th className="px-4 py-2 font-bold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((f) => (
                  <tr key={f.alumno.id} className="border-b border-borde last:border-0">
                    <td className="px-4 py-2">
                      <Link
                        href={`/docente/alumnos/${f.alumno.id}`}
                        className="flex items-center gap-2 font-bold"
                      >
                        <AvatarCirculo clave={f.alumno.avatar} />
                        <span className="underline-offset-4 hover:underline">{f.alumno.apodo}</span>
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-tinta-suave">
                      {f.ultima ? (
                        <Link
                          href={`/docente/lecturas/${f.ultima.id}`}
                          className="underline underline-offset-4"
                        >
                          {fechaCorta(f.ultima.inicio)}
                        </Link>
                      ) : (
                        "Sin lecturas"
                      )}
                    </td>
                    <td className="px-2 py-2 text-right font-bold tabular-nums">
                      {f.ultima ? numero(f.ultima.ppm_correctas, 1) : "—"}
                      {f.tendencia !== null && (
                        <span
                          className={`ml-1 ${f.tendencia > 0 ? "text-verde" : f.tendencia < 0 ? "text-rojo" : "text-tinta-suave"}`}
                          aria-label={f.tendencia > 0 ? "subió" : f.tendencia < 0 ? "bajó" : "igual"}
                        >
                          {f.tendencia > 0 ? "▲" : f.tendencia < 0 ? "▼" : "="}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {f.ultima ? `${numero(f.ultima.precision, 0)}%` : "—"}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{f.semana}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1">
                        {f.alerta && <Insignia tono="alerta">Escuchar</Insignia>}
                        {f.sugerencia === "subir_nivel" && (
                          <Insignia tono="ok">Puede subir de nivel</Insignia>
                        )}
                        {f.sugerencia === "texto_mas_facil" && (
                          <Insignia tono="aviso">Texto más fácil o releer</Insignia>
                        )}
                        {!f.alerta && !f.sugerencia && f.ultima && <Insignia>Bien</Insignia>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>

      <Tarjeta className="flex flex-col gap-4">
        <Subtitulo>Lecturas asignadas</Subtitulo>
        {(asignaciones ?? []).length === 0 ? (
          <Vacio>
            Todavía no hay lecturas asignadas. {(textos ?? []).length === 0 && "Primero cargá una en "}
            {(textos ?? []).length === 0 && (
              <Link href="/docente/textos/nuevo" className={ESTILO_BOTON.texto}>
                Lecturas
              </Link>
            )}
          </Vacio>
        ) : (
          <ul className="flex flex-col divide-y divide-borde">
            {(
              asignaciones as unknown as {
                id: string;
                desde: string;
                hasta: string | null;
                texto: { id: string; titulo: string; nivel: number; cantidad_palabras: number };
              }[]
            ).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <Link
                    href={`/docente/textos/${s.texto.id}`}
                    className="font-bold underline-offset-4 hover:underline"
                  >
                    {s.texto.titulo}
                  </Link>
                  <p className="text-sm text-tinta-suave">
                    Nivel {s.texto.nivel} · {s.texto.cantidad_palabras} palabras · desde {fechaCorta(s.desde)}
                    {s.hasta ? ` hasta ${fechaCorta(s.hasta)}` : ""}
                  </p>
                </div>
                <form action={quitarAsignacion}>
                  <input type="hidden" name="asignacionId" value={s.id} />
                  <button type="submit" className="font-bold text-rojo underline underline-offset-4">
                    Quitar
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {(textos ?? []).length > 0 && <FormularioAsignacion aulaId={id} textos={textos ?? []} />}
      </Tarjeta>

      <Tarjeta className="flex flex-col gap-4">
        <Subtitulo>Agregar chicos</Subtitulo>
        <p className="text-tinta-suave">
          De cada chico guardamos solo un apodo, el grado y un animalito. Nada de apellidos, DNI ni fotos.
        </p>
        <FormularioAlumno
          aulaId={id}
          grado={aula.grado as number}
          version={miembro.organizacion.consentimiento_version}
        />
        {inactivos.length > 0 && (
          <details className="rounded-2xl bg-crema p-3">
            <summary className="cursor-pointer font-bold">Ocultos del modo aula ({inactivos.length})</summary>
            <ul className="mt-2 flex flex-col gap-2">
              {inactivos.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <AvatarCirculo clave={a.avatar} /> {a.apodo}
                  </span>
                  <form action={cambiarActivoAlumno}>
                    <input type="hidden" name="alumnoId" value={a.id} />
                    <input type="hidden" name="activo" value="si" />
                    <button type="submit" className={ESTILO_BOTON.texto}>
                      Volver a mostrar
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Tarjeta>
    </>
  );
}
