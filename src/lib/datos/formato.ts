/** Formatos para mostrar en castellano rioplatense. */
const zona = "America/Argentina/Buenos_Aires";

export function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: zona });
}

export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zona,
  });
}

/** Fecha de hoy (AAAA-MM-DD) en Argentina. */
export function hoyEnArgentina(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: zona });
}

/** Instante de hace `dias` días (ms). Fuera de los componentes para que el render sea puro. */
export function haceDias(dias: number): number {
  return Date.now() - dias * 86_400_000;
}

export function numero(n: number | string, decimales = 0): string {
  return Number(n).toLocaleString("es-AR", { maximumFractionDigits: decimales, minimumFractionDigits: 0 });
}

export const NOMBRE_GRADO: Record<number, string> = { 1: "1º grado", 2: "2º grado", 3: "3º grado" };

export const NOMBRE_ESTADO: Record<string, string> = {
  leida: "Leída",
  mal_leida: "Mal leída",
  salteada: "Salteada",
  repetida: "Repetida",
  autocorregida: "Autocorregida",
};
