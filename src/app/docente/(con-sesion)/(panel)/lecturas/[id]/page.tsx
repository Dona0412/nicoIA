import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvatarCirculo } from "@/componentes/avatar";
import { ESTILO_BOTON, Insignia, Subtitulo, Tarjeta, Titulo } from "@/componentes/ui";
import { fechaHora, numero } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";
import { CorreccionLectura, type PalabraRevision } from "./correccion";

export const metadata: Metadata = { title: "Revisar lectura" };

const MODOS: Record<string, string> = {
  voz_navegador: "Reconocimiento de voz del navegador",
  toque: "El chico tocó las palabras (sin micrófono)",
};

export default async function PaginaLectura({ params }: PageProps<"/docente/lecturas/[id]">) {
  const { id } = await params;
  const { supabase, miembro } = await requerirMiembro();

  const { data: l } = await supabase
    .from("lecturas")
    .select(
      "id, inicio, segundos_leyendo, palabras_totales, palabras_correctas, precision, ppm_correctas, pistas_usadas, proveedor_stt, revisada_en, alumno:alumnos(id, apodo, avatar), texto:textos(id, titulo, cantidad_palabras)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!l) notFound();
  const alumno = l.alumno as unknown as { id: string; apodo: string; avatar: string };
  const texto = l.texto as unknown as { id: string; titulo: string; cantidad_palabras: number };

  const { data: palabras } = await supabase
    .from("palabras_leidas")
    .select(
      "id, posicion, palabra_esperada, palabra_oida, estado, estado_detectado, pista_usada, corregida_por_docente",
    )
    .eq("lectura_id", id)
    .order("posicion");
  const lista = (palabras ?? []) as PalabraRevision[];
  const corregidas = lista.filter((p) => p.corregida_por_docente).length;

  const datos = [
    { valor: numero(l.ppm_correctas as number, 1), texto: "palabras correctas por minuto" },
    { valor: `${numero(l.precision as number, 0)}%`, texto: "precisión" },
    { valor: `${l.palabras_correctas}/${l.palabras_totales}`, texto: "palabras correctas" },
    { valor: numero(l.pistas_usadas as number), texto: "palabras con pista" },
    { valor: `${Math.round(Number(l.segundos_leyendo))} s`, texto: "leyendo" },
  ];

  return (
    <>
      <nav aria-label="Ubicación" className="text-sm">
        <Link href={`/docente/alumnos/${alumno.id}`} className={ESTILO_BOTON.texto}>
          ← {alumno.apodo}
        </Link>
      </nav>
      <div className="flex items-center gap-4">
        <AvatarCirculo clave={alumno.avatar} tamano="medio" />
        <Titulo
          detalle={`${fechaHora(l.inicio as string)} · ${MODOS[l.proveedor_stt as string] ?? l.proveedor_stt}`}
        >
          {texto.titulo}
        </Titulo>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {datos.map((d) => (
          <div key={d.texto} className="rounded-2xl border border-borde bg-white p-3">
            <dt className="text-sm text-tinta-suave">{d.texto}</dt>
            <dd className="text-2xl font-extrabold tabular-nums">{d.valor}</dd>
          </div>
        ))}
      </dl>
      {(l.palabras_totales as number) < texto.cantidad_palabras && (
        <p className="text-tinta-suave">
          Leyó {l.palabras_totales as number} de {texto.cantidad_palabras} palabras: la lectura se terminó
          antes del final.
        </p>
      )}

      <Tarjeta className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Subtitulo>Palabra por palabra</Subtitulo>
          {l.revisada_en ? (
            <Insignia tono="ok">Revisada · {corregidas} corregidas</Insignia>
          ) : (
            <Insignia>Sin revisar</Insignia>
          )}
        </div>
        <p className="text-sm text-tinta-suave">
          Tocá una palabra para corregir lo que marcó Nico. Las métricas se recalculan solas. Verde: leída ·
          celeste: autocorregida · rojo: mal leída · amarillo tachado: salteada · subrayado: usó pista.
        </p>
        <CorreccionLectura palabras={lista} />
        <p className="text-sm text-tinta-suave">
          {miembro.organizacion.guardar_audio
            ? "Esta organización tiene activado guardar el audio; la reproducción llega en la próxima versión."
            : "El audio de la lectura no se guarda (configuración de la organización)."}
        </p>
      </Tarjeta>
    </>
  );
}
