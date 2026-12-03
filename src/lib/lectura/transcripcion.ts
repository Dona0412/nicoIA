/**
 * Convierte los resultados que va entregando el reconocimiento de voz del
 * navegador en palabras nuevas, sin repetir las que ya se entregaron.
 *
 * Es lógica pura (sin window) para poder probarla con los resultados tal como
 * los mandan Chrome, Safari y Chrome de Android, que no se comportan igual:
 *
 * - Chrome de escritorio: cada frase es un resultado aparte y se marca como
 *   final después de un silencio.
 * - Safari (iPad/iPhone): casi nunca marca un resultado como final mientras se
 *   sigue escuchando; el texto parcial va creciendo.
 * - Chrome de Android: en modo continuo, cada resultado nuevo repite todo lo
 *   anterior ("la", "la pelota", "la pelota roja"…).
 *
 * En los resultados parciales la última palabra todavía puede cambiar, así que
 * se retiene. Pero un chico que lee despacio hace una pausa después de cada
 * palabra: si esa palabra quedara retenida hasta que diga la siguiente, Nico no
 * la pondría verde y le daría una pista que no necesita. Por eso la última
 * palabra se libera con `liberarPendiente()` cuando lleva un rato sin cambiar.
 */

export interface ResultadoParcial {
  texto: string;
  final: boolean;
}

/** Cuánto tiene que quedar quieta la última palabra parcial para darla por dicha. */
export const ESPERA_PALABRA_PARCIAL_MS = 700;

function partir(texto: string): string[] {
  return texto.trim().split(/\s+/).filter(Boolean);
}

function clave(palabra: string): string {
  return palabra
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** ¿`prefijo` es el comienzo de `palabras`? (sin mayúsculas, tildes ni signos) */
function empiezaCon(palabras: string[], prefijo: string[]): boolean {
  if (prefijo.length === 0 || prefijo.length > palabras.length) return false;
  return prefijo.every((p, i) => clave(p) === clave(palabras[i]!));
}

export class LectorDeResultados {
  /** Por cada índice de resultado, cuántas de sus palabras ya se entregaron. */
  private entregadas = new Map<number, number>();
  private pendiente: { indice: number; hasta: number; palabras: string[] } | null = null;

  /**
   * Procesa la lista completa de resultados del evento (desde `desde`, el
   * resultIndex) y devuelve las palabras nuevas que ya se pueden dar por dichas.
   */
  procesar(resultados: readonly ResultadoParcial[], desde = 0): string[] {
    const nuevas: string[] = [];
    this.pendiente = null;
    for (let i = Math.max(0, desde); i < resultados.length; i++) {
      const r = resultados[i]!;
      const palabras = partir(r.texto);
      // Chrome de Android: si el resultado repite el anterior completo, solo es nuevo lo que sigue.
      const anterior = i > 0 ? partir(resultados[i - 1]!.texto) : [];
      const repetidas = empiezaCon(palabras, anterior) ? anterior.length : 0;
      const usables = r.final ? palabras.length : Math.max(0, palabras.length - 1);
      const previas = Math.max(this.entregadas.get(i) ?? 0, repetidas);
      if (usables > previas) {
        nuevas.push(...palabras.slice(previas, usables));
        this.entregadas.set(i, usables);
      }
      if (!r.final && palabras.length > Math.max(usables, previas)) {
        this.pendiente = { indice: i, hasta: palabras.length, palabras };
      }
    }
    return nuevas;
  }

  /** ¿Hay una última palabra parcial retenida? */
  get hayPendiente(): boolean {
    return this.pendiente !== null;
  }

  /** Entrega la última palabra parcial retenida (porque no cambió en un rato). */
  liberarPendiente(): string[] {
    const p = this.pendiente;
    this.pendiente = null;
    if (!p) return [];
    const previas = this.entregadas.get(p.indice) ?? 0;
    if (p.hasta <= previas) return [];
    this.entregadas.set(p.indice, p.hasta);
    return p.palabras.slice(previas, p.hasta);
  }
}
