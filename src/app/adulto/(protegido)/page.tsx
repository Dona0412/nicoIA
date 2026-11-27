import type { Metadata } from "next";
import { crearClienteServidor } from "@/lib/supabase/server";
import { salir } from "../acciones";

export const metadata: Metadata = { title: "Panel" };

/** Panel del adulto (provisorio). El resumen semanal y los ajustes llegan en la etapa 3. */
export default async function PanelAdulto() {
  const supabase = await crearClienteServidor();
  // RLS garantiza que esta consulta solo devuelve la familia del adulto logueado.
  const { data: familia } = await supabase.from("familias").select("email_adulto").maybeSingle();

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold">¡Hola!</h1>
        <p className="text-lg text-tinta-suave">
          Entraste como <strong className="text-tinta">{familia?.email_adulto ?? "persona adulta"}</strong>.
        </p>
      </header>
      <p className="text-lg">Muy pronto vas a ver acá el resumen de lectura y los ajustes.</p>
      <form action={salir}>
        <button
          type="submit"
          className="min-h-[88px] w-full rounded-3xl border-2 border-tinta bg-white px-6 text-xl font-bold"
        >
          Salir
        </button>
      </form>
    </main>
  );
}
