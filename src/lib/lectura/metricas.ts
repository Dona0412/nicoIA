import type { EstadoFinal } from "./seguidor";

/**
 * Métricas de una lectura. Es la MISMA fórmula que usa la base
 * (private.recalcular_lectura): si cambia una, hay que cambiar la otra.
 *
 * Correctas = leídas, repetidas o autocorregidas, salvo las que Nico tuvo que
 * decir enteras (pista 3), que cuentan como error.
 */
export interface Metricas {
  palabrasTotales: number;
  palabrasCorrectas: number;
  /** Porcentaje de 0 a 100, con 2 decimales. */
  precision: number;
  /** Palabras correctas por minuto, con 1 decimal. */
  ppmCorrectas: number;
  pistasUsadas: number;
}

export function esCorrecta(p: { estado: EstadoFinal; pista: number }): boolean {
  return (p.estado === "leida" || p.estado === "repetida" || p.estado === "autocorregida") && p.pista < 3;
}

export function calcularMetricas(
  palabras: { estado: EstadoFinal; pista: number }[],
  segundos: number,
): Metricas {
  const totales = palabras.length;
  const correctas = palabras.filter(esCorrecta).length;
  const pistas = palabras.filter((p) => p.pista > 0).length;
  const redondear = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
  return {
    palabrasTotales: totales,
    palabrasCorrectas: correctas,
    precision: totales === 0 ? 0 : redondear((100 * correctas) / totales, 2),
    ppmCorrectas: segundos > 0 ? redondear(correctas / (segundos / 60), 1) : 0,
    pistasUsadas: pistas,
  };
}

/** Estrellas del festejo (1 a 3), según precisión y ayudas, como en el prototipo. */
export function estrellas(m: Metricas): 1 | 2 | 3 {
  const proporcionPistas = m.palabrasTotales ? m.pistasUsadas / m.palabrasTotales : 0;
  if (m.precision >= 95 && proporcionPistas <= 0.05) return 3;
  if (m.precision >= 80) return 2;
  return 1;
}
