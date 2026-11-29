"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { NOMBRE_ESTADO } from "@/lib/datos/formato";
import { corregirPalabra } from "../../acciones";

export interface PalabraRevision {
  id: string;
  posicion: number;
  palabra_esperada: string;
  palabra_oida: string | null;
  estado: string;
  estado_detectado: string | null;
  pista_usada: number;
  corregida_por_docente: boolean;
}

const COLORES: Record<string, string> = {
  leida: "bg-green-100 text-verde",
  repetida: "bg-green-100 text-verde",
  autocorregida: "bg-sky-100 text-sky-900",
  mal_leida: "bg-red-100 text-rojo",
  salteada: "bg-amber-100 text-amber-900 line-through",
};
const ESTADOS = ["leida", "autocorregida", "repetida", "mal_leida", "salteada"] as const;

/** El texto con cada palabra coloreada por estado. Tocar una palabra permite corregirla. */
export function CorreccionLectura({ palabras }: { palabras: PalabraRevision[] }) {
  const [elegida, setElegida] = useState<PalabraRevision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();

  function corregir(estado: string) {
    if (!elegida) return;
    const id = elegida.id;
    setError(null);
    iniciar(async () => {
      const r = await corregirPalabra(id, estado);
      if (!r.ok) setError(r.mensaje ?? "No se pudo guardar.");
      else {
        setElegida(null);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="font-lectura text-2xl leading-[2.2]">
        {palabras.map((p) => (
          <span key={p.id}>
            <button
              type="button"
              onClick={() => setElegida(p)}
              aria-pressed={elegida?.id === p.id}
              aria-label={`${p.palabra_esperada}: ${NOMBRE_ESTADO[p.estado]}${p.pista_usada ? `, pista ${p.pista_usada}` : ""}`}
              className={`relative rounded-lg px-1 ${COLORES[p.estado] ?? ""} ${
                elegida?.id === p.id ? "outline-4 outline-tinta" : ""
              } ${p.pista_usada ? "underline decoration-amber-500 decoration-4 underline-offset-4" : ""}`}
            >
              {p.palabra_esperada}
              {p.corregida_por_docente && (
                <span aria-hidden="true" className="absolute -top-2 -right-1 text-xs">
                  ✎
                </span>
              )}
            </button>{" "}
          </span>
        ))}
      </p>

      {elegida && (
        <div
          className="flex flex-col gap-3 rounded-2xl border-2 border-tinta bg-crema p-4"
          role="dialog"
          aria-label="Corregir palabra"
        >
          <p>
            <strong className="font-lectura text-xl">{elegida.palabra_esperada}</strong>
            {elegida.palabra_oida && <> · se oyó “{elegida.palabra_oida}”</>}
            {elegida.pista_usada > 0 && <> · usó pista {elegida.pista_usada} de 3</>}
            {elegida.corregida_por_docente && elegida.estado_detectado && (
              <> · Nico había marcado: {NOMBRE_ESTADO[elegida.estado_detectado]}</>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {ESTADOS.map((e) => (
              <button
                key={e}
                type="button"
                disabled={pendiente}
                onClick={() => corregir(e)}
                aria-pressed={elegida.estado === e}
                className={`min-h-11 rounded-xl border-2 px-3 font-bold aria-pressed:border-tinta ${COLORES[e]} border-transparent`}
              >
                {NOMBRE_ESTADO[e]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setElegida(null)}
              className="min-h-11 px-3 font-bold underline"
            >
              Cancelar
            </button>
          </div>
          {error && (
            <p role="alert" className="font-semibold text-rojo">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
