import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sesionActual } from "@/lib/datos/sesion";
import { salir } from "../../acciones-auth";
import { FormulariosBienvenida } from "./formularios";

export const metadata: Metadata = { title: "Bienvenida" };

export default async function Bienvenida() {
  const { usuario, miembro } = await sesionActual();
  if (miembro) redirect("/docente");

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold">¡Bienvenida, bienvenido!</h1>
        <p className="text-lg text-tinta-suave">
          Para empezar, sumate a tu escuela con el código que te pasaron, o creá la organización si sos quien
          la administra.
        </p>
      </header>
      <FormulariosBienvenida />
      <form action={salir} className="flex flex-col gap-2 text-center">
        <p className="text-sm text-tinta-suave">
          Entraste como <strong className="font-semibold text-tinta">{usuario?.email}</strong>
        </p>
        <button type="submit" className="w-full text-center font-bold text-tinta-suave underline">
          Salir
        </button>
      </form>
    </main>
  );
}
