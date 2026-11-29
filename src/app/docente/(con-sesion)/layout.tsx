import { redirect } from "next/navigation";
import { sesionActual } from "@/lib/datos/sesion";

/**
 * Candado del docente. El proxy ya redirige si no hay sesión, pero lo
 * verificamos otra vez acá: cada página protegida valida al usuario en el servidor.
 */
export default async function LayoutConSesion({ children }: LayoutProps<"/docente">) {
  const { usuario } = await sesionActual();
  if (!usuario) redirect("/docente/ingresar");
  return <>{children}</>;
}
