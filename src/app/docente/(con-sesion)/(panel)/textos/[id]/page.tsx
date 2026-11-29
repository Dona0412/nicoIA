import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ESTILO_BOTON, Insignia, Subtitulo, Tarjeta, Titulo } from "@/componentes/ui";
import { fechaCorta } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import { lineasATexto, type Linea } from "@/lib/lectura/texto";
import { borrarTexto } from "../../acciones";
import { FormularioAsignacionTexto } from "./asignar";
import { RevisionTexto } from "./revision";

export const metadata: Metadata = { title: "Lectura" };

export default async function PaginaTexto({ params }: PageProps<"/docente/textos/[id]">) {
  const { id } = await params;
  const { supabase, miembro } = await requerirMiembro();
  const { data: t } = await supabase
    .from("textos")
    .select(
      "id, titulo, contenido, nivel, cantidad_palabras, aprobado_en, creado_por, material:materiales(tipo)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!t) notFound();

  const lineas = t.contenido as (Linea & { dudosas?: string[] })[];
  const aprobado = !!t.aprobado_en;
  const puedoEditar = t.creado_por === miembro.id || miembro.rol === "admin";
  const material = t.material as unknown as { tipo: string } | null;

  const [{ data: aulas }, { count: usos }] = await Promise.all([
    supabase.from("aulas").select("id, nombre").order("nombre"),
    supabase.from("lecturas").select("id", { count: "exact", head: true }).eq("texto_id", id),
  ]);

  return (
    <>
      <nav aria-label="Ubicación" className="text-sm">
        <Link href="/docente/textos" className={ESTILO_BOTON.texto}>
          ← Lecturas
        </Link>
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <Titulo
          detalle={`Nivel ${t.nivel} · ${t.cantidad_palabras} palabras${material ? ` · desde ${material.tipo === "texto" ? "texto pegado" : material.tipo === "pdf" ? "PDF" : "foto"}` : ""}`}
        >
          {t.titulo as string}
        </Titulo>
        {aprobado ? (
          <Insignia tono="ok">Aprobada el {fechaCorta(t.aprobado_en as string)}</Insignia>
        ) : (
          <Insignia tono="aviso">Para revisar</Insignia>
        )}
      </div>

      {!aprobado && puedoEditar ? (
        <Tarjeta className="flex flex-col gap-3">
          <Subtitulo>Revisá el texto antes de usarlo</Subtitulo>
          <p className="text-tinta-suave">
            Compará con la ficha original. Nico mide la lectura contra este texto, así que tiene que estar
            igual que en el papel.
          </p>
          <RevisionTexto
            id={id}
            titulo={t.titulo as string}
            contenido={lineasATexto(lineas)}
            nivel={t.nivel as number}
            dudosas={lineas.flatMap((l) => l.dudosas ?? [])}
          />
        </Tarjeta>
      ) : (
        <Tarjeta className="flex flex-col gap-3">
          <div className="font-lectura text-xl leading-loose">
            {lineas.map((l) => (
              <p key={l.numero}>{l.texto}</p>
            ))}
          </div>
          {!aprobado && (
            <p className="text-tinta-suave">Lo tiene que aprobar quien lo cargó o una persona admin.</p>
          )}
        </Tarjeta>
      )}

      {aprobado && (
        <Tarjeta className="flex flex-col gap-3">
          <Subtitulo>Asignar a un aula</Subtitulo>
          {(aulas ?? []).length ? (
            <FormularioAsignacionTexto
              textoId={id}
              aulas={(aulas ?? []) as { id: string; nombre: string }[]}
            />
          ) : (
            <p className="text-tinta-suave">Primero creá un aula en “Mis aulas”.</p>
          )}
          <p className="text-sm text-tinta-suave">Leída {usos ?? 0} veces.</p>
        </Tarjeta>
      )}

      {puedoEditar && (usos ?? 0) === 0 && (
        <form action={borrarTexto}>
          <input type="hidden" name="textoId" value={id} />
          <button type="submit" className="font-bold text-rojo underline underline-offset-4">
            Borrar esta lectura
          </button>
        </form>
      )}
    </>
  );
}
