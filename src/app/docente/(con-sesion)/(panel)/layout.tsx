import Link from "next/link";
import { requerirMiembro } from "@/lib/datos/sesion";
import { salir } from "../../acciones-auth";

/** Panel del docente: requiere sesión Y pertenecer a una organización. */
export default async function LayoutPanel({ children }: LayoutProps<"/docente">) {
  const { miembro } = await requerirMiembro();
  const enlaces = [
    { href: "/docente", texto: "Mis aulas" },
    { href: "/docente/textos", texto: "Lecturas" },
    ...(miembro.rol === "admin" ? [{ href: "/docente/organizacion", texto: "Organización" }] : []),
  ];

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-borde bg-white">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/docente" className="text-lg font-extrabold">
            Nico <span className="text-naranja-oscuro">Aula</span>
          </Link>
          <nav aria-label="Secciones" className="flex flex-1 flex-wrap gap-1">
            {enlaces.map((e) => (
              <Link key={e.href} href={e.href} className="rounded-xl px-3 py-2 font-bold hover:bg-crema">
                {e.texto}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm text-tinta-suave">
            <span className="hidden sm:inline">
              {miembro.nombre_visible} · {miembro.organizacion.nombre}
            </span>
            <form action={salir}>
              <button type="submit" className="rounded-xl px-3 py-2 font-bold text-tinta hover:bg-crema">
                Salir
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6">{children}</main>
    </div>
  );
}
