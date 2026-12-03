interface CampoProps {
  id: string;
  etiqueta: string;
  tipo?: "email" | "password" | "text";
  autoComplete?: string;
  error?: string;
  ayuda?: string;
  valorInicial?: string;
}

/** Campo de formulario accesible: etiqueta visible, error anunciado y asociado con aria-describedby. */
export function Campo({ id, etiqueta, tipo = "text", autoComplete, error, ayuda, valorInicial }: CampoProps) {
  const idAyuda = ayuda ? `${id}-ayuda` : undefined;
  const idError = error ? `${id}-error` : undefined;
  const describedBy = [idAyuda, idError].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-2 text-left">
      <label htmlFor={id} className="text-lg font-bold">
        {etiqueta}
      </label>
      <input
        id={id}
        name={id}
        type={tipo}
        autoComplete={autoComplete}
        defaultValue={valorInicial}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        required
        className="min-h-14 rounded-2xl border-2 border-borde bg-white px-4 text-lg focus:border-tinta aria-invalid:border-rojo"
      />
      {ayuda && (
        <p id={idAyuda} className="text-base text-tinta-suave">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="text-base font-semibold text-rojo">
          {error}
        </p>
      )}
    </div>
  );
}
