/** Avatares de los alumnos: animales, para que los chicos se reconozcan sin leer. */
export const AVATARES = {
  carpincho: { emoji: "🦫", nombre: "Carpincho", fondo: "bg-amber-200" },
  gato: { emoji: "🐱", nombre: "Gato", fondo: "bg-orange-200" },
  perro: { emoji: "🐶", nombre: "Perro", fondo: "bg-yellow-200" },
  conejo: { emoji: "🐰", nombre: "Conejo", fondo: "bg-pink-200" },
  pato: { emoji: "🦆", nombre: "Pato", fondo: "bg-lime-200" },
  oso: { emoji: "🐻", nombre: "Oso", fondo: "bg-stone-300" },
  zorro: { emoji: "🦊", nombre: "Zorro", fondo: "bg-red-200" },
  rana: { emoji: "🐸", nombre: "Rana", fondo: "bg-green-200" },
  buho: { emoji: "🦉", nombre: "Búho", fondo: "bg-violet-200" },
  tortuga: { emoji: "🐢", nombre: "Tortuga", fondo: "bg-emerald-200" },
  pinguino: { emoji: "🐧", nombre: "Pingüino", fondo: "bg-sky-200" },
  leon: { emoji: "🦁", nombre: "León", fondo: "bg-amber-300" },
  mono: { emoji: "🐵", nombre: "Mono", fondo: "bg-orange-300" },
  vaca: { emoji: "🐮", nombre: "Vaca", fondo: "bg-slate-200" },
  pollito: { emoji: "🐥", nombre: "Pollito", fondo: "bg-yellow-300" },
  ballena: { emoji: "🐳", nombre: "Ballena", fondo: "bg-cyan-200" },
} as const;

export type Avatar = keyof typeof AVATARES;
export const LISTA_AVATARES = Object.keys(AVATARES) as Avatar[];

export function avatar(clave: string) {
  return AVATARES[clave as Avatar] ?? AVATARES.carpincho;
}
