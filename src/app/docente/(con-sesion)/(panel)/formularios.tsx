"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Aviso } from "@/componentes/aviso";
import { ESTILO_BOTON, ESTILO_CAMPO } from "@/componentes/ui";
import { AVATARES, LISTA_AVATARES } from "@/lib/datos/avatares";
import {
  asignarTexto,
  borrarAlumno,
  crearAlumno,
  crearAula,
  guardarOrganizacion,
  type EstadoAccion,
} from "./acciones";

const inicial: EstadoAccion = {};

export function Enviar({
  children,
  enviando,
  variante = "primario",
}: {
  children: React.ReactNode;
  enviando: string;
  variante?: keyof typeof ESTILO_BOTON;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={ESTILO_BOTON[variante]}>
      {pending ? enviando : children}
    </button>
  );
}

export function CampoTexto({
  id,
  etiqueta,
  error,
  ayuda,
  ...resto
}: {
  id: string;
  etiqueta: string;
  error?: string;
  ayuda?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const describe = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-bold">
        {etiqueta}
      </label>
      <input
        id={id}
        name={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe}
        className={`${ESTILO_CAMPO} aria-invalid:border-rojo`}
        {...resto}
      />
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-sm text-tinta-suave">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-rojo">
          {error}
        </p>
      )}
    </div>
  );
}

export function SelectorGrado({
  id = "grado",
  valor,
  error,
}: {
  id?: string;
  valor?: number;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-bold">
        Grado
      </label>
      <select
        id={id}
        name={id}
        defaultValue={valor ?? ""}
        className={ESTILO_CAMPO}
        aria-invalid={error ? true : undefined}
      >
        <option value="" disabled>
          Elegí…
        </option>
        <option value="1">1º grado</option>
        <option value="2">2º grado</option>
        <option value="3">3º grado</option>
      </select>
      {error && <p className="text-sm font-semibold text-rojo">{error}</p>}
    </div>
  );
}

function Mensaje({ estado }: { estado: EstadoAccion }) {
  if (!estado.mensaje) return null;
  return <Aviso tipo={estado.ok ? "ok" : "error"}>{estado.mensaje}</Aviso>;
}

export function FormularioAula() {
  const [estado, accion] = useActionState(crearAula, inicial);
  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end" noValidate>
      <CampoTexto
        id="nombre"
        etiqueta="Nombre del aula"
        placeholder="1º A turno mañana"
        error={estado.errores?.nombre}
      />
      <SelectorGrado error={estado.errores?.grado} />
      <Enviar enviando="Creando…">Crear aula</Enviar>
      <div className="sm:col-span-3">
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function FormularioAlumno({
  aulaId,
  grado,
  version,
}: {
  aulaId: string;
  grado: number;
  version: string;
}) {
  const [estado, accion] = useActionState(crearAlumno, inicial);
  const formulario = useRef<HTMLFormElement>(null);
  const [avatarElegido, setAvatarElegido] = useState<string>("");
  const [estadoVisto, setEstadoVisto] = useState(estado);
  if (estado !== estadoVisto) {
    // Alumno creado: se limpia la elección de avatar (patrón "ajustar estado al cambiar una prop").
    setEstadoVisto(estado);
    if (estado.ok) setAvatarElegido("");
  }

  useEffect(() => {
    if (estado.ok) formulario.current?.reset();
  }, [estado]);

  return (
    <form ref={formulario} action={accion} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="aulaId" value={aulaId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <CampoTexto
          id="apodo"
          etiqueta="Apodo"
          ayuda="Solo el apodo o el nombre de pila. Nunca el apellido."
          maxLength={20}
          autoComplete="off"
          error={estado.errores?.apodo}
        />
        <SelectorGrado valor={grado} error={estado.errores?.grado} />
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="font-bold">Su animalito (así se reconoce en la tablet)</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {LISTA_AVATARES.map((clave) => {
            const a = AVATARES[clave];
            return (
              <label
                key={clave}
                className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 p-2 text-xs font-bold has-checked:border-tinta has-checked:bg-crema ${
                  avatarElegido === clave ? "border-tinta" : "border-borde"
                }`}
              >
                <input
                  type="radio"
                  name="avatar"
                  value={clave}
                  className="sr-only"
                  onChange={() => setAvatarElegido(clave)}
                />
                <span
                  aria-hidden="true"
                  className={`flex size-12 items-center justify-center rounded-full text-3xl ${a.fondo}`}
                >
                  {a.emoji}
                </span>
                {a.nombre}
              </label>
            );
          })}
        </div>
        {estado.errores?.avatar && <p className="text-sm font-semibold text-rojo">{estado.errores.avatar}</p>}
      </fieldset>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="consentimiento"
          value="si"
          className="mt-1 size-6 shrink-0 accent-naranja"
        />
        <span>
          La familia firmó la hoja de consentimiento (versión <strong>{version}</strong>).
        </span>
      </label>
      {estado.errores?.consentimiento && (
        <p className="text-sm font-semibold text-rojo">{estado.errores.consentimiento}</p>
      )}
      <Mensaje estado={estado} />
      <div>
        <Enviar enviando="Agregando…">Agregar alumno</Enviar>
      </div>
    </form>
  );
}

export function FormularioAsignacion({
  aulaId,
  textos,
}: {
  aulaId: string;
  textos: { id: string; titulo: string; nivel: number; cantidad_palabras: number }[];
}) {
  const [estado, accion] = useActionState(asignarTexto, inicial);
  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-[1fr_10rem_10rem_auto] sm:items-end" noValidate>
      <input type="hidden" name="aulaId" value={aulaId} />
      <div className="flex flex-col gap-1">
        <label htmlFor="textoId" className="font-bold">
          Lectura
        </label>
        <select id="textoId" name="textoId" defaultValue="" className={ESTILO_CAMPO}>
          <option value="" disabled>
            Elegí una lectura aprobada…
          </option>
          {textos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.titulo} · nivel {t.nivel} · {t.cantidad_palabras} palabras
            </option>
          ))}
        </select>
        {estado.errores?.textoId && (
          <p className="text-sm font-semibold text-rojo">{estado.errores.textoId}</p>
        )}
      </div>
      <CampoTexto id="desde" etiqueta="Desde (opcional)" type="date" error={estado.errores?.desde} />
      <CampoTexto id="hasta" etiqueta="Hasta (opcional)" type="date" error={estado.errores?.hasta} />
      <Enviar enviando="Asignando…">Asignar</Enviar>
      <div className="sm:col-span-4">
        <Mensaje estado={estado} />
      </div>
    </form>
  );
}

export function FormularioBorrarAlumno({ alumnoId, apodo }: { alumnoId: string; apodo: string }) {
  const [estado, accion] = useActionState(borrarAlumno, inicial);
  return (
    <form action={accion} className="flex flex-col gap-3" noValidate>
      <input type="hidden" name="alumnoId" value={alumnoId} />
      <p>
        Se borran para siempre {apodo} y todas sus lecturas. Esto no se puede deshacer. Para confirmar,
        escribí <strong>BORRAR</strong>.
      </p>
      <CampoTexto
        id="confirmar"
        etiqueta="Confirmación"
        autoComplete="off"
        error={estado.errores?.confirmar}
      />
      <Mensaje estado={estado} />
      <div>
        <Enviar enviando="Borrando…" variante="peligro">
          Borrar todos los datos de {apodo}
        </Enviar>
      </div>
    </form>
  );
}

export function FormularioOrganizacion({ nombre, version }: { nombre: string; version: string }) {
  const [estado, accion] = useActionState(guardarOrganizacion, inicial);
  return (
    <form action={accion} className="grid gap-3 sm:grid-cols-2" noValidate>
      <CampoTexto id="nombre" etiqueta="Nombre" defaultValue={nombre} error={estado.errores?.nombre} />
      <CampoTexto
        id="consentimiento"
        etiqueta="Versión vigente de la hoja de consentimiento"
        defaultValue={version}
        error={estado.errores?.consentimiento}
        ayuda="Se guarda junto a cada alumno que cargás."
      />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Mensaje estado={estado} />
        <div>
          <Enviar enviando="Guardando…">Guardar</Enviar>
        </div>
      </div>
    </form>
  );
}
