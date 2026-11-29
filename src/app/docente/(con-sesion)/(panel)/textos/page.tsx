import type { Metadata } from "next";
import Link from "next/link";
import { BotonLink, Insignia, Titulo, Vacio } from "@/componentes/ui";
import { fechaCorta } from "@/lib/datos/formato";
import { requerirMiembro } from "@/lib/datos/sesion";

export const metadata: Metadata = { title: "Lecturas" };

export default async function Textos() {
  const { supabase } = await requerirMiembro();
  const { data } = await supabase
    .from("textos")
    .select(
      "id, titulo, nivel, cantidad_palabras, aprobado_en, creado, autor:miembros!textos_creado_por_fkey(nombre_visible)",
    )
    .order("creado", { ascending: false });
  const textos = (data ?? []) as unknown as {
    id: string;
    titulo: string;
    nivel: number;
    cantidad_palabras: number;
    aprobado_en: string | null;
    creado: string;
    autor: { nombre_visible: string } | null;
  }[];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Titulo detalle="Los textos aprobados los puede usar cualquier docente de la organización.">
          Lecturas
        </Titulo>
        <BotonLink href="/docente/textos/nuevo">Nueva lectura</BotonLink>
      </div>
      {textos.length === 0 ? (
        <Vacio>Todavía no hay lecturas. Sacale una foto a una ficha, subí un PDF o pegá un texto.</Vacio>
      ) : (
        <ul className="flex flex-col divide-y divide-borde rounded-3xl border border-borde bg-white">
          {textos.map((t) => (
            <li key={t.id}>
              <Link
                href={`/docente/textos/${t.id}`}
                className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-crema"
              >
                <span>
                  <span className="block font-bold">{t.titulo}</span>
                  <span className="text-sm text-tinta-suave">
                    Nivel {t.nivel} · {t.cantidad_palabras} palabras · {fechaCorta(t.creado)}
                    {t.autor ? ` · ${t.autor.nombre_visible}` : ""}
                  </span>
                </span>
                {t.aprobado_en ? (
                  <Insignia tono="ok">Aprobada</Insignia>
                ) : (
                  <Insignia tono="aviso">Para revisar</Insignia>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
