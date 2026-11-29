import type { Metadata } from "next";
import Link from "next/link";
import { FormularioRegistro } from "./formulario";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function Registro() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold">Crear una cuenta</h1>
        <p className="text-lg text-tinta-suave">
          La cuenta es tuya, como docente. De los chicos solo vamos a pedir un apodo, el grado y un avatar.
        </p>
      </header>
      <FormularioRegistro />
      <p className="text-center text-lg">
        ¿Ya tenés cuenta?{" "}
        <Link href="/docente/ingresar" className="font-bold text-naranja-oscuro underline underline-offset-4">
          Entrá acá
        </Link>
      </p>
    </main>
  );
}
