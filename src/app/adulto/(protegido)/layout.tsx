import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";

/**
 * Candado para adultos. El proxy ya redirige si no hay sesión, pero lo
 * verificamos otra vez acá: cada página protegida valida al usuario en el servidor.
 */
export default async function LayoutProtegido({ children }: LayoutProps<"/adulto">) {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/adulto/ingresar");
  return <>{children}</>;
}
