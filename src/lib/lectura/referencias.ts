/**
 * Referencias por grado para la vista del aula.
 *
 * IMPORTANTE: son valores PROVISORIOS para el piloto, no normas validadas para
 * chicos argentinos. Están a mano para poder ajustarlos con la docente.
 */
export interface ReferenciaGrado {
  grado: 1 | 2 | 3;
  /** Palabras correctas por minuto esperables a mitad de año. */
  metaPpm: number;
  /** Por debajo de esto, el chico aparece con alerta en la vista del aula. */
  alertaPpm: number;
  /** Tiempo sin avanzar antes de que Nico ofrezca la primera pista. */
  esperaPrimeraPistaMs: number;
  /** Tiempo entre una pista y la siguiente. */
  esperaSiguientePistaMs: number;
}

export const REFERENCIAS: Record<1 | 2 | 3, ReferenciaGrado> = {
  1: { grado: 1, metaPpm: 30, alertaPpm: 15, esperaPrimeraPistaMs: 4000, esperaSiguientePistaMs: 4000 },
  2: { grado: 2, metaPpm: 60, alertaPpm: 35, esperaPrimeraPistaMs: 7000, esperaSiguientePistaMs: 6000 },
  3: { grado: 3, metaPpm: 80, alertaPpm: 55, esperaPrimeraPistaMs: 10000, esperaSiguientePistaMs: 7000 },
};

/** Por debajo de esta precisión también hay alerta. */
export const PRECISION_ALERTA = 90;

export function referencia(grado: number): ReferenciaGrado {
  return REFERENCIAS[(grado >= 1 && grado <= 3 ? grado : 1) as 1 | 2 | 3];
}

export interface MedicionResumida {
  ppmCorrectas: number;
  precision: number;
}

export type Sugerencia = "subir_nivel" | "texto_mas_facil" | null;

/**
 * Reglas explicables (no IA), las del blueprint:
 * - precisión > 95 % y fluidez sobre la meta en las dos últimas lecturas → subir de nivel;
 * - precisión < 90 % en la última → texto más fácil o relectura.
 */
export function sugerencia(grado: number, ultimas: MedicionResumida[]): Sugerencia {
  const ref = referencia(grado);
  const [ultima, anterior] = ultimas;
  if (!ultima) return null;
  if (ultima.precision < PRECISION_ALERTA) return "texto_mas_facil";
  if (anterior && [ultima, anterior].every((m) => m.precision > 95 && m.ppmCorrectas > ref.metaPpm)) {
    return "subir_nivel";
  }
  return null;
}

export function necesitaAyuda(grado: number, ultima: MedicionResumida | undefined): boolean {
  if (!ultima) return false;
  return ultima.ppmCorrectas < referencia(grado).alertaPpm || ultima.precision < PRECISION_ALERTA;
}
