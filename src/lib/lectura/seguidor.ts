import { coincide, tokensOidos } from "./normalizar";
import type { PalabraDelTexto } from "./texto";

/**
 * Seguidor de lectura en vivo: compara lo que el reconocimiento de voz va
 * oyendo con el texto esperado, palabra por palabra.
 *
 * Corre en el navegador y no depende de la red: recibe tokens a medida que
 * llegan y decide en menos de un milisegundo. Busca cada palabra oída en una
 * ventana de 6 palabras desde la actual, así tolera que el chico saltee una
 * palabra o que el reconocimiento se pierda una.
 *
 * Estados finales de cada palabra esperada:
 *   leida          la leyó bien al primer intento
 *   autocorregida  dijo otra cosa y después la leyó bien
 *   repetida       la leyó bien y la volvió a decir (no es error)
 *   mal_leida      dijo otra cosa y siguió de largo
 *   salteada       no la dijo y siguió de largo
 */

export type EstadoPalabra = "pendiente" | "leida" | "mal_leida" | "salteada" | "repetida" | "autocorregida";
export type EstadoFinal = Exclude<EstadoPalabra, "pendiente">;

export interface PalabraSeguida {
  posicion: number;
  esperada: string;
  normalizada: string;
  estado: EstadoPalabra;
  /** Última palabra distinta que se oyó en su lugar. */
  oida: string | null;
  intentos: number;
  /** 0 = sin pista; 1 = primera sílaba; 2 = todas las sílabas; 3 = la palabra entera. */
  pista: 0 | 1 | 2 | 3;
  /** Milisegundos desde que terminó la palabra anterior. */
  ms: number | null;
}

/** Cuántas palabras hacia adelante se busca lo que se oyó. */
export const VENTANA = 6;

export class SeguidorLectura {
  readonly palabras: PalabraSeguida[];
  private actual = 0;
  private ultimoAvanceMs: number;

  constructor(texto: PalabraDelTexto[], ahoraMs: number = Date.now()) {
    this.palabras = texto.map((p) => ({
      posicion: p.posicion,
      esperada: p.palabra,
      normalizada: p.normalizada,
      estado: "pendiente",
      oida: null,
      intentos: 0,
      pista: 0,
      ms: null,
    }));
    this.ultimoAvanceMs = ahoraMs;
  }

  /** Índice de la palabra que el chico tiene que leer ahora. */
  get indiceActual(): number {
    return this.actual;
  }

  get terminado(): boolean {
    return this.actual >= this.palabras.length;
  }

  get palabraActual(): PalabraSeguida | undefined {
    return this.palabras[this.actual];
  }

  /** Reinicia el reloj de la palabra actual (por ejemplo, al tocar el micrófono). */
  marcarInicio(ahoraMs: number) {
    this.ultimoAvanceMs = ahoraMs;
  }

  /** Procesa un texto oído (puede traer varias palabras). Devuelve true si avanzó. */
  escuchar(texto: string, ahoraMs: number = Date.now()): boolean {
    const antes = this.actual;
    for (const token of tokensOidos(texto)) this.procesarToken(token, ahoraMs);
    return this.actual > antes;
  }

  private procesarToken(token: string, ahoraMs: number) {
    if (this.terminado) return;

    // 1. ¿Es alguna de las próximas palabras? Gana la más cercana. Las palabras
    //    muy cortas ("el", "la", "y") solo se buscan 2 lugares adelante, porque
    //    se repiten mucho en un texto y darían saltos falsos.
    for (let k = 0; k < VENTANA && this.actual + k < this.palabras.length; k++) {
      const candidata = this.palabras[this.actual + k]!;
      if (k > 2 && candidata.normalizada.length <= 3) continue;
      if (coincide(token, candidata.normalizada)) {
        this.avanzarHasta(this.actual + k, ahoraMs, "voz");
        return;
      }
    }

    // 2. ¿Repitió una palabra que ya leyó? No es error.
    for (let k = 1; k <= 2 && this.actual - k >= 0; k++) {
      const previa = this.palabras[this.actual - k]!;
      if (coincide(token, previa.normalizada)) {
        if (previa.estado === "leida") previa.estado = "repetida";
        return;
      }
    }

    // 3. Dijo otra cosa: cuenta como intento sobre la palabra actual.
    const actual = this.palabras[this.actual]!;
    actual.intentos++;
    actual.oida = token;
  }

  /**
   * Da por leída la palabra `indice` y resuelve las anteriores que quedaron
   * pendientes (salteadas o mal leídas, según si se oyó algo en su lugar).
   */
  private avanzarHasta(indice: number, ahoraMs: number, modo: "voz" | "toque") {
    for (let i = this.actual; i < indice; i++) {
      const p = this.palabras[i]!;
      if (modo === "toque") {
        p.estado = "leida";
      } else {
        p.estado = p.intentos > 0 ? "mal_leida" : "salteada";
      }
      p.ms ??= 0;
    }
    const p = this.palabras[indice]!;
    p.estado = p.intentos > 0 && modo === "voz" ? "autocorregida" : "leida";
    p.ms = Math.max(0, Math.round(ahoraMs - this.ultimoAvanceMs));
    this.actual = indice + 1;
    this.ultimoAvanceMs = ahoraMs;
  }

  /**
   * Modo sin micrófono: el chico (o el docente) toca la palabra que acaba de
   * leer. Se acepta tocar hasta 3 palabras adelante; las del medio cuentan
   * como leídas.
   */
  tocar(indice: number, ahoraMs: number = Date.now()): boolean {
    if (indice < this.actual || indice > this.actual + 3 || indice >= this.palabras.length) return false;
    this.avanzarHasta(indice, ahoraMs, "toque");
    return true;
  }

  /** Sube un paso la pista de la palabra actual (máximo 3). Devuelve el paso. */
  pedirPista(): 0 | 1 | 2 | 3 {
    const p = this.palabraActual;
    if (!p) return 0;
    p.pista = Math.min(3, p.pista + 1) as 1 | 2 | 3;
    return p.pista;
  }

  /** Milisegundos desde el último avance (para decidir si el chico se trabó). */
  msDesdeUltimoAvance(ahoraMs: number = Date.now()): number {
    return ahoraMs - this.ultimoAvanceMs;
  }

  /**
   * Palabras para guardar: solo hasta donde llegó. Si se cortó antes del final,
   * las que no alcanzó a leer no cuentan (igual que en una toma de fluidez).
   */
  resultado(): (PalabraSeguida & { estado: EstadoFinal })[] {
    return this.palabras
      .slice(0, this.actual)
      .map((p) => ({ ...p, estado: p.estado === "pendiente" ? "salteada" : p.estado }));
  }
}
