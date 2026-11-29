import Link from "next/link";

/** Piezas de interfaz del panel docente. Botones de al menos 44 px de alto (tablet y celular). */

const BASE_BOTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 text-base font-bold transition-colors disabled:opacity-60";
export const ESTILO_BOTON = {
  primario: `${BASE_BOTON} bg-naranja text-white hover:bg-naranja-oscuro`,
  secundario: `${BASE_BOTON} border-2 border-tinta bg-white text-tinta hover:bg-crema`,
  peligro: `${BASE_BOTON} border-2 border-rojo bg-white text-rojo hover:bg-red-50`,
  texto: "font-bold text-naranja-oscuro underline underline-offset-4",
} as const;

export function BotonLink({
  href,
  children,
  variante = "primario",
}: {
  href: string;
  children: React.ReactNode;
  variante?: keyof typeof ESTILO_BOTON;
}) {
  return (
    <Link href={href} className={ESTILO_BOTON[variante]}>
      {children}
    </Link>
  );
}

export function Tarjeta({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl border border-borde bg-white p-4 sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function Titulo({ children, detalle }: { children: React.ReactNode; detalle?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-extrabold sm:text-3xl">{children}</h1>
      {detalle && <p className="text-tinta-suave">{detalle}</p>}
    </header>
  );
}

export function Subtitulo({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl font-extrabold">{children}</h2>;
}

const TONOS = {
  neutro: "bg-crema text-tinta",
  alerta: "bg-red-100 text-rojo",
  ok: "bg-green-100 text-verde",
  aviso: "bg-amber-100 text-amber-900",
} as const;

export function Insignia({
  tono = "neutro",
  children,
}: {
  tono?: keyof typeof TONOS;
  children: React.ReactNode;
}) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-bold ${TONOS[tono]}`}>
      {children}
    </span>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl border-2 border-dashed border-borde p-6 text-center text-tinta-suave">
      {children}
    </p>
  );
}

export const ESTILO_CAMPO =
  "min-h-11 w-full rounded-2xl border-2 border-borde bg-white px-3 text-base focus:border-tinta";
