/**
 * Limitador de tasa simple de ventana deslizante, en memoria.
 *
 * Importante: en Vercel cada instancia tiene su propia memoria, así que este
 * límite es "por instancia". Sirve como primera barrera junto con los límites
 * propios de Supabase Auth. Si hace falta un límite global, se cambia la
 * implementación de `AlmacenDeIntentos` sin tocar a quien la usa.
 */

export interface AlmacenDeIntentos {
  /** Registra un intento y devuelve los instantes (ms) de los intentos dentro de la ventana. */
  registrar(clave: string, ahora: number, ventanaMs: number): number[];
}

export class AlmacenEnMemoria implements AlmacenDeIntentos {
  private readonly intentos = new Map<string, number[]>();
  private readonly maxClaves: number;

  constructor(maxClaves = 10_000) {
    this.maxClaves = maxClaves;
  }

  registrar(clave: string, ahora: number, ventanaMs: number): number[] {
    const desde = ahora - ventanaMs;
    const recientes = (this.intentos.get(clave) ?? []).filter((t) => t > desde);
    recientes.push(ahora);
    // Evita que la memoria crezca sin límite: si hay demasiadas claves, se descarta la más vieja.
    if (!this.intentos.has(clave) && this.intentos.size >= this.maxClaves) {
      const primera = this.intentos.keys().next().value;
      if (primera !== undefined) this.intentos.delete(primera);
    }
    this.intentos.set(clave, recientes);
    return recientes;
  }
}

export interface ResultadoLimite {
  permitido: boolean;
  /** Milisegundos hasta que se libere un intento (0 si está permitido). */
  reintentarEnMs: number;
}

export interface OpcionesLimite {
  maximo: number;
  ventanaMs: number;
  almacen?: AlmacenDeIntentos;
  ahora?: () => number;
}

export function crearLimitador({
  maximo,
  ventanaMs,
  almacen = new AlmacenEnMemoria(),
  ahora = Date.now,
}: OpcionesLimite) {
  return function verificar(clave: string): ResultadoLimite {
    const t = ahora();
    const recientes = almacen.registrar(clave, t, ventanaMs);
    if (recientes.length <= maximo) return { permitido: true, reintentarEnMs: 0 };
    // Los intentos rechazados también cuentan (frena a quien insiste). Se vuelve a
    // permitir cuando vence el intento que deja la ventana con lugar para uno más.
    const masViejo = recientes[recientes.length - maximo] ?? t;
    return { permitido: false, reintentarEnMs: Math.max(0, masViejo + ventanaMs - t) };
  };
}
