import Link from "next/link";
import { Nico } from "@/componentes/nico";

/** Portada: el docente entra a su panel; el modo aula se abre desde ahí. */
export default function Inicio() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-8 p-6 text-center">
      <Nico className="w-40" />
      <div className="flex flex-col items-center gap-3">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Leé con Nico</h1>
        <p className="text-xl text-tinta-suave">
          Fluidez lectora para 1º a 3º grado. Vos asignás el texto; cada chico lo lee en voz alta con Nico en
          la tablet o el celular, y vos ves cómo avanza.
        </p>
      </div>
      <Link
        href="/docente"
        className="inline-flex min-h-[72px] items-center justify-center rounded-3xl bg-naranja px-10 text-2xl font-bold text-white shadow-md transition-colors hover:bg-naranja-oscuro"
      >
        Soy docente
      </Link>
      <p className="text-sm text-tinta-suave">
        Los chicos no necesitan cuenta: leen desde el “modo aula” que abre su docente.
      </p>
    </main>
  );
}
