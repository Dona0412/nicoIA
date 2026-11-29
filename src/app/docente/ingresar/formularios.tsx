"use client";

import { useActionState, useState } from "react";
import { Aviso } from "@/componentes/aviso";
import { BotonEnviar } from "@/componentes/boton-enviar";
import { Campo } from "@/componentes/campo";
import { ingresarConContrasena, ingresarConMagicLink, type EstadoFormulario } from "../acciones-auth";

const inicial: EstadoFormulario = { estado: "inicial" };

type Modo = "magic-link" | "contrasena";

export function FormulariosIngreso() {
  const [modo, setModo] = useState<Modo>("magic-link");
  const [estadoLink, accionLink] = useActionState(ingresarConMagicLink, inicial);
  const [estadoPass, accionPass] = useActionState(ingresarConContrasena, inicial);

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-bold">¿Cómo querés entrar?</legend>
        <div className="grid grid-cols-2 gap-3">
          <BotonModo activo={modo === "magic-link"} onClick={() => setModo("magic-link")}>
            Con un link por email
          </BotonModo>
          <BotonModo activo={modo === "contrasena"} onClick={() => setModo("contrasena")}>
            Con contraseña
          </BotonModo>
        </div>
      </fieldset>

      {modo === "magic-link" ? (
        <form action={accionLink} className="flex flex-col gap-5" noValidate>
          <Campo
            id="email"
            etiqueta="Tu email"
            tipo="email"
            autoComplete="email"
            error={estadoLink.errores?.email}
            valorInicial={estadoLink.email}
          />
          {estadoLink.mensaje && (
            <Aviso tipo={estadoLink.estado === "ok" ? "ok" : "error"}>{estadoLink.mensaje}</Aviso>
          )}
          <BotonEnviar enviando="Enviando…">Mandame el link</BotonEnviar>
        </form>
      ) : (
        <form action={accionPass} className="flex flex-col gap-5" noValidate>
          <Campo
            id="email"
            etiqueta="Tu email"
            tipo="email"
            autoComplete="email"
            error={estadoPass.errores?.email}
            valorInicial={estadoPass.email}
          />
          <Campo
            id="contrasena"
            etiqueta="Tu contraseña"
            tipo="password"
            autoComplete="current-password"
            error={estadoPass.errores?.contrasena}
          />
          {estadoPass.mensaje && <Aviso tipo="error">{estadoPass.mensaje}</Aviso>}
          <BotonEnviar enviando="Entrando…">Entrar</BotonEnviar>
        </form>
      )}
    </div>
  );
}

function BotonModo({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`min-h-16 rounded-2xl border-2 px-3 text-base font-bold transition-colors ${
        activo ? "border-tinta bg-tinta text-crema" : "border-borde bg-white text-tinta"
      }`}
    >
      {children}
    </button>
  );
}
