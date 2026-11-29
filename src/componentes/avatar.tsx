import { avatar } from "@/lib/datos/avatares";

const TAMANOS = { chico: "size-10 text-2xl", medio: "size-16 text-4xl", grande: "size-28 text-7xl" } as const;

export function AvatarCirculo({ clave, tamano = "chico" }: { clave: string; tamano?: keyof typeof TAMANOS }) {
  const a = avatar(clave);
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${a.fondo} ${TAMANOS[tamano]}`}
    >
      {a.emoji}
    </span>
  );
}
