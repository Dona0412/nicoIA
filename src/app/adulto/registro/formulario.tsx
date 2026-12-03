"use client";

import { useActionState } from "react";
import { Aviso } from "@/componentes/aviso";
import { BotonEnviar } from "@/componentes/boton-enviar";
import { Campo } from "@/componentes/campo";
import { registrarse, type EstadoFormulario } from "../acciones";

const inicial: EstadoFormulario = { estado: "inicial" };

export function FormularioRegistro() {
  const [estado, accion] = useActionState(registrarse, inicial);

  if (estado.estado === "ok") return <Aviso tipo="ok">{estado.mensaje}</Aviso>;

  return (
    <form action={accion} className="flex flex-col gap-5" noValidate>
      <Campo
        id="email"
        etiqueta="Tu email"
        tipo="email"
        autoComplete="email"
        error={estado.errores?.email}
        valorInicial={estado.email}
      />
      <Campo
        id="contrasena"
        etiqueta="Elegí una contraseña"
        tipo="password"
        autoComplete="new-password"
        ayuda="Al menos 10 caracteres, con mayúsculas, minúsculas y números."
        error={estado.errores?.contrasena}
      />
      <Campo
        id="repetirContrasena"
        etiqueta="Repetí la contraseña"
        tipo="password"
        autoComplete="new-password"
        error={estado.errores?.repetirContrasena}
      />

      <div className="flex flex-col gap-2">
        <label className="flex items-start gap-3 text-lg">
          <input
            type="checkbox"
            name="soyAdulto"
            value="si"
            required
            aria-describedby={estado.errores?.soyAdulto ? "soyAdulto-error" : undefined}
            className="mt-1 size-7 shrink-0 accent-naranja"
          />
          <span>Soy mayor de edad y la persona responsable del chico o la chica que va a usar Nico.</span>
        </label>
        {estado.errores?.soyAdulto && (
          <p id="soyAdulto-error" className="text-base font-semibold text-rojo">
            {estado.errores.soyAdulto}
          </p>
        )}
      </div>

      {estado.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <BotonEnviar enviando="Creando la cuenta…">Crear cuenta</BotonEnviar>
    </form>
  );
}
