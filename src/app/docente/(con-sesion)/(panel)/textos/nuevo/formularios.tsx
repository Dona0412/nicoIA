"use client";

import { useActionState, useState } from "react";
import { Aviso } from "@/componentes/aviso";
import { ESTILO_CAMPO } from "@/componentes/ui";
import { crearTextoDesdeArchivo, crearTextoEscrito, type EstadoAccion } from "../../acciones";
import { CampoTexto, Enviar } from "../../formularios";

const inicial: EstadoAccion = {};
type Modo = "foto" | "pdf" | "texto";

/** Achica la foto en el navegador (máx. 2000 px, JPEG) para subir rápido y gastar menos. */
async function achicarFoto(archivo: File): Promise<File> {
  if (!archivo.type.startsWith("image/")) return archivo;
  try {
    const imagen = await createImageBitmap(archivo);
    const escala = Math.min(1, 2000 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext("2d")?.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], "pagina.jpg", { type: "image/jpeg" }) : archivo;
  } catch {
    return archivo;
  }
}

function SelectorNivel({ error }: { error?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="nivel" className="font-bold">
        Nivel
      </label>
      <select id="nivel" name="nivel" defaultValue="1" className={ESTILO_CAMPO}>
        <option value="1">1 · palabras cortas (1º grado)</option>
        <option value="2">2 · oraciones (2º grado)</option>
        <option value="3">3 · cuento largo (3º grado)</option>
      </select>
      {error && <p className="text-sm font-semibold text-rojo">{error}</p>}
    </div>
  );
}

export function NuevaLectura({ visionDisponible }: { visionDisponible: boolean }) {
  const [modo, setModo] = useState<Modo>(visionDisponible ? "foto" : "texto");
  const [estadoArchivo, accionArchivo] = useActionState(async (p: EstadoAccion, f: FormData) => {
    const archivo = f.get("archivo");
    if (archivo instanceof File && archivo.size) f.set("archivo", await achicarFoto(archivo));
    return crearTextoDesdeArchivo(p, f);
  }, inicial);
  const [estadoTexto, accionTexto] = useActionState(crearTextoEscrito, inicial);

  const pestanas: [Modo, string][] = [
    ["foto", "Sacar foto"],
    ["pdf", "Subir PDF"],
    ["texto", "Escribir o pegar"],
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="¿Cómo cargás la lectura?">
        {pestanas.map(([m, t]) => (
          <button
            key={m}
            type="button"
            aria-pressed={modo === m}
            onClick={() => setModo(m)}
            className={`min-h-14 rounded-2xl border-2 px-2 font-bold ${
              modo === m ? "border-tinta bg-tinta text-crema" : "border-borde bg-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {modo !== "texto" ? (
        visionDisponible ? (
          <form key={modo} action={accionArchivo} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1">
              <label htmlFor="archivo" className="font-bold">
                {modo === "foto" ? "Foto de la ficha o la página" : "Archivo PDF"}
              </label>
              <input
                id="archivo"
                name="archivo"
                type="file"
                accept={modo === "foto" ? "image/jpeg,image/png,image/webp" : "application/pdf"}
                {...(modo === "foto" ? { capture: "environment" as const } : {})}
                className="rounded-2xl border-2 border-dashed border-borde bg-white p-4"
              />
              {estadoArchivo.errores?.archivo && (
                <p className="text-sm font-semibold text-rojo">{estadoArchivo.errores.archivo}</p>
              )}
              <p className="text-sm text-tinta-suave">
                {modo === "foto"
                  ? "La página derecha, con buena luz y sin sombras. La foto no se guarda: solo el texto que aprobás."
                  : "Mejor una o dos páginas. El PDF no se guarda: solo el texto que aprobás."}
              </p>
            </div>
            <SelectorNivel error={estadoArchivo.errores?.nivel} />
            {estadoArchivo.mensaje && <Aviso tipo="error">{estadoArchivo.mensaje}</Aviso>}
            <div>
              <Enviar enviando="Leyendo el material… (puede tardar un poco)">Leer el texto</Enviar>
            </div>
          </form>
        ) : (
          <Aviso tipo="error">
            La lectura de fotos y PDF no está configurada en este servidor (falta ANTHROPIC_API_KEY). Por
            ahora, usá “Escribir o pegar”.
          </Aviso>
        )
      ) : (
        <form action={accionTexto} className="flex flex-col gap-4" noValidate>
          <CampoTexto id="titulo" etiqueta="Título" maxLength={120} error={estadoTexto.errores?.titulo} />
          <div className="flex flex-col gap-1">
            <label htmlFor="contenido" className="font-bold">
              Texto para leer
            </label>
            <textarea
              id="contenido"
              name="contenido"
              rows={8}
              className={`${ESTILO_CAMPO} py-2 font-lectura text-lg`}
              aria-invalid={estadoTexto.errores?.contenido ? true : undefined}
            />
            <p className="text-sm text-tinta-suave">Cada renglón se muestra como una línea en la tablet.</p>
            {estadoTexto.errores?.contenido && (
              <p className="text-sm font-semibold text-rojo">{estadoTexto.errores.contenido}</p>
            )}
          </div>
          <SelectorNivel error={estadoTexto.errores?.nivel} />
          {estadoTexto.mensaje && <Aviso tipo="error">{estadoTexto.mensaje}</Aviso>}
          <div>
            <Enviar enviando="Guardando…">Seguir a la revisión</Enviar>
          </div>
        </form>
      )}
    </div>
  );
}
