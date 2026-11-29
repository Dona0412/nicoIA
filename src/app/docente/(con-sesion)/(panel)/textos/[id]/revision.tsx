"use client";

import { useActionState, useMemo, useState } from "react";
import { Aviso } from "@/componentes/aviso";
import { ESTILO_CAMPO } from "@/componentes/ui";
import { normalizar } from "@/lib/lectura/normalizar";
import { contarPalabras, palabrasDelTexto, textoALineas } from "@/lib/lectura/texto";
import { revisarTexto, type EstadoAccion } from "../../acciones";
import { CampoTexto, Enviar } from "../../formularios";

const inicial: EstadoAccion = {};

/** Revisión obligatoria del docente: corregir el texto detectado y aprobarlo. */
export function RevisionTexto({
  id,
  titulo,
  contenido,
  nivel,
  dudosas,
}: {
  id: string;
  titulo: string;
  contenido: string;
  nivel: number;
  dudosas: string[];
}) {
  const [estado, accion] = useActionState(revisarTexto, inicial);
  const [texto, setTexto] = useState(contenido);
  const dudosasNorm = useMemo(() => new Set(dudosas.map(normalizar)), [dudosas]);
  const lineas = textoALineas(texto);
  const palabras = palabrasDelTexto(lineas);

  return (
    <form action={accion} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="textoId" value={id} />
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <CampoTexto
          id="titulo"
          etiqueta="Título"
          defaultValue={titulo}
          maxLength={120}
          error={estado.errores?.titulo}
        />
        <div className="flex flex-col gap-1">
          <label htmlFor="nivel" className="font-bold">
            Nivel
          </label>
          <select id="nivel" name="nivel" defaultValue={String(nivel)} className={ESTILO_CAMPO}>
            <option value="1">1 · palabras cortas</option>
            <option value="2">2 · oraciones</option>
            <option value="3">3 · cuento largo</option>
          </select>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="contenido" className="font-bold">
            Texto (corregí lo que haga falta)
          </label>
          <textarea
            id="contenido"
            name="contenido"
            rows={12}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className={`${ESTILO_CAMPO} py-2 font-lectura text-lg`}
          />
          {estado.errores?.contenido && (
            <p className="text-sm font-semibold text-rojo">{estado.errores.contenido}</p>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-bold">Así lo va a ver el chico ({contarPalabras(lineas)} palabras)</span>
          <div className="rounded-2xl border border-borde bg-crema p-4 font-lectura text-xl leading-loose">
            {lineas.map((l) => (
              <p key={l.numero}>
                {palabras
                  .filter((p) => p.linea === l.numero)
                  .map((p) => (
                    <span key={p.posicion}>
                      {p.antes}
                      <span
                        className={dudosasNorm.has(p.normalizada) ? "rounded bg-amber-200 px-0.5" : undefined}
                        title={
                          dudosasNorm.has(p.normalizada) ? "Nico no estaba seguro de esta palabra" : undefined
                        }
                      >
                        {p.palabra}
                      </span>
                      {p.despues}{" "}
                    </span>
                  ))}
              </p>
            ))}
          </div>
          {dudosas.length > 0 && (
            <p className="text-sm text-tinta-suave">
              Resaltadas en amarillo: palabras que Nico no pudo leer con seguridad. Revisalas con la ficha.
            </p>
          )}
        </div>
      </div>
      {estado.mensaje && <Aviso tipo={estado.ok ? "ok" : "error"}>{estado.mensaje}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <BotonAprobar />
        <Enviar enviando="Guardando…" variante="secundario">
          Guardar sin aprobar
        </Enviar>
      </div>
    </form>
  );
}

function BotonAprobar() {
  return (
    <button
      type="submit"
      name="aprobar"
      value="si"
      className="inline-flex min-h-11 items-center justify-center rounded-2xl bg-naranja px-4 font-bold text-white hover:bg-naranja-oscuro"
    >
      Aprobar texto
    </button>
  );
}
