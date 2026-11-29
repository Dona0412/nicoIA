import type { Metadata } from "next";
import Link from "next/link";
import { ESTILO_BOTON, Tarjeta, Titulo } from "@/componentes/ui";
import { requerirMiembro } from "@/lib/datos/sesion";
import { NuevaLectura } from "./formularios";

export const metadata: Metadata = { title: "Nueva lectura" };

export default async function NuevaLecturaPagina() {
  await requerirMiembro();
  return (
    <>
      <nav aria-label="Ubicación" className="text-sm">
        <Link href="/docente/textos" className={ESTILO_BOTON.texto}>
          ← Lecturas
        </Link>
      </nav>
      <Titulo detalle="Usá el material que ya tenés: Nico lee el texto y vos lo revisás antes de usarlo.">
        Nueva lectura
      </Titulo>
      <Tarjeta>
        <NuevaLectura visionDisponible={!!process.env.ANTHROPIC_API_KEY} />
      </Tarjeta>
    </>
  );
}
