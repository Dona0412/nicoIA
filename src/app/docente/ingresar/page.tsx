import type { Metadata } from "next";
import Link from "next/link";
import { FormulariosIngreso } from "./formularios";

export const metadata: Metadata = { title: "Entrar" };

export default async function Ingresar({ searchParams }: PageProps<"/docente/ingresar">) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold">Entrar como docente</h1>
        <p className="text-lg text-tinta-suave">
          Desde acá armás tus aulas, cargás las lecturas y ves cómo vienen leyendo tus alumnos.
        </p>
      </header>
      {error === "link" && (
        <p
          role="alert"
          className="rounded-2xl border-2 border-rojo bg-white p-4 text-lg font-semibold text-rojo"
        >
          El link venció o ya se usó. Pedí uno nuevo.
        </p>
      )}
      <FormulariosIngreso />
      <p className="text-center text-lg">
        ¿Todavía no tenés cuenta?{" "}
        <Link href="/docente/registro" className="font-bold text-naranja-oscuro underline underline-offset-4">
          Creala acá
        </Link>
      </p>
    </main>
  );
}
