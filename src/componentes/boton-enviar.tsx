"use client";

import { useFormStatus } from "react-dom";

/** Botón grande (≥ 88 px de alto, pensado para el dedo) que se deshabilita mientras se envía. */
export function BotonEnviar({ children, enviando }: { children: React.ReactNode; enviando: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className="min-h-[88px] w-full rounded-3xl bg-naranja px-6 text-xl font-bold text-white shadow-md transition-colors hover:bg-naranja-oscuro disabled:opacity-70"
    >
      {pending ? enviando : children}
    </button>
  );
}
