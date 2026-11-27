/** Mensaje de estado del formulario. role="status"/"alert" para que lo anuncien los lectores de pantalla. */
export function Aviso({ tipo, children }: { tipo: "ok" | "error"; children: React.ReactNode }) {
  const estilos = tipo === "ok" ? "border-verde text-verde bg-white" : "border-rojo text-rojo bg-white";
  return (
    <p
      role={tipo === "ok" ? "status" : "alert"}
      className={`rounded-2xl border-2 p-4 text-lg font-semibold ${estilos}`}
    >
      {children}
    </p>
  );
}
