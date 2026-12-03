import Link from "next/link";

/**
 * Pantalla de inicio provisoria (etapa 0). La pantalla "Hola" del chico, con el
 * botón "¡Vamos a leer!", llega en la etapa 1.
 */
export default function Inicio() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-10 p-6 text-center">
      <div className="flex flex-col items-center gap-4">
        <span aria-hidden="true" className="text-7xl">
          📚
        </span>
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Leé con Nico</h1>
        <p className="text-xl text-tinta-suave">Muy pronto: ¡a leer con Nico!</p>
      </div>
      <Link
        href="/adulto/ingresar"
        className="inline-flex min-h-[88px] min-w-[88px] items-center justify-center rounded-3xl bg-naranja px-10 text-2xl font-bold text-white shadow-md transition-colors hover:bg-naranja-oscuro"
      >
        Soy una persona adulta
      </Link>
    </main>
  );
}
