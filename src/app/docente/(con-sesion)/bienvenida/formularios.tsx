"use client";

import { useActionState, useState } from "react";
import { Aviso } from "@/componentes/aviso";
import { BotonEnviar } from "@/componentes/boton-enviar";
import { Campo } from "@/componentes/campo";
import { crearOrganizacion, unirmeAOrganizacion, type EstadoBienvenida } from "./acciones";

const inicial: EstadoBienvenida = {};

export function FormulariosBienvenida() {
  const [modo, setModo] = useState<"unirme" | "crear">("unirme");
  const [estadoUnirme, accionUnirme] = useActionState(unirmeAOrganizacion, inicial);
  const [estadoCrear, accionCrear] = useActionState(crearOrganizacion, inicial);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3" role="group" aria-label="¿Qué querés hacer?">
        {(
          [
            ["unirme", "Tengo un código"],
            ["crear", "Crear organización"],
          ] as const
        ).map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            aria-pressed={modo === valor}
            onClick={() => setModo(valor)}
            className={`min-h-16 rounded-2xl border-2 px-3 font-bold ${
              modo === valor ? "border-tinta bg-tinta text-crema" : "border-borde bg-white"
            }`}
          >
            {etiqueta}
          </button>
        ))}
      </div>

      {modo === "unirme" ? (
        <form action={accionUnirme} className="flex flex-col gap-5" noValidate>
          <Campo
            id="codigo"
            etiqueta="Código de tu escuela"
            ayuda="Te lo pasa quien administra Nico en tu escuela u organización."
            error={estadoUnirme.errores?.codigo}
            autoComplete="off"
          />
          <Campo
            id="nombre"
            etiqueta="Tu nombre (como te verán otros docentes)"
            error={estadoUnirme.errores?.nombre}
          />
          {estadoUnirme.mensaje && <Aviso tipo="error">{estadoUnirme.mensaje}</Aviso>}
          <BotonEnviar enviando="Sumándote…">Sumarme</BotonEnviar>
        </form>
      ) : (
        <form action={accionCrear} className="flex flex-col gap-5" noValidate>
          <Campo
            id="organizacion"
            etiqueta="Nombre de la escuela u organización"
            error={estadoCrear.errores?.organizacion}
            autoComplete="organization"
          />
          <Campo
            id="nombre"
            etiqueta="Tu nombre (como te verán otros docentes)"
            error={estadoCrear.errores?.nombre}
          />
          <p className="text-tinta-suave">
            Vas a quedar como administradora o administrador: podés invitar docentes y ver todas las aulas.
          </p>
          {estadoCrear.mensaje && <Aviso tipo="error">{estadoCrear.mensaje}</Aviso>}
          <BotonEnviar enviando="Creando…">Crear organización</BotonEnviar>
        </form>
      )}
    </div>
  );
}
