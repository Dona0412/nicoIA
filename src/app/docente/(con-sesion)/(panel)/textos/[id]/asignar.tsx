"use client";

import { useActionState } from "react";
import { Aviso } from "@/componentes/aviso";
import { ESTILO_CAMPO } from "@/componentes/ui";
import { asignarTexto, type EstadoAccion } from "../../acciones";
import { CampoTexto, Enviar } from "../../formularios";

export function FormularioAsignacionTexto({
  textoId,
  aulas,
}: {
  textoId: string;
  aulas: { id: string; nombre: string }[];
}) {
  const [estado, accion] = useActionState(asignarTexto, {} as EstadoAccion);
  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end" noValidate>
      <input type="hidden" name="textoId" value={textoId} />
      <div className="flex flex-col gap-1">
        <label htmlFor="aulaId" className="font-bold">
          Aula
        </label>
        <select id="aulaId" name="aulaId" defaultValue={aulas[0]?.id} className={ESTILO_CAMPO}>
          {aulas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>
      </div>
      <CampoTexto id="desde" etiqueta="Desde (opcional)" type="date" error={estado.errores?.desde} />
      <CampoTexto id="hasta" etiqueta="Hasta (opcional)" type="date" error={estado.errores?.hasta} />
      <Enviar enviando="Asignando…">Asignar</Enviar>
      {estado.mensaje && (
        <div className="sm:col-span-4">
          <Aviso tipo={estado.ok ? "ok" : "error"}>{estado.mensaje}</Aviso>
        </div>
      )}
    </form>
  );
}
