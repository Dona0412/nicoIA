/**
 * Normalización de palabras para comparar lo que se oyó con lo esperado.
 *
 * - Minúsculas, sin tildes ni diéresis, pero conservando la ñ (en castellano
 *   "año" y "ano" son palabras distintas).
 * - Sin signos de puntuación.
 * - Los números escritos con cifras se pasan a palabras ("3" → "tres"), porque
 *   el reconocimiento de voz a veces devuelve cifras y el texto a veces las trae.
 */

const UNIDADES = [
  "cero",
  "uno",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciseis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
  "veinte",
  "veintiuno",
  "veintidos",
  "veintitres",
  "veinticuatro",
  "veinticinco",
  "veintiseis",
  "veintisiete",
  "veintiocho",
  "veintinueve",
];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = [
  "",
  "ciento",
  "doscientos",
  "trescientos",
  "cuatrocientos",
  "quinientos",
  "seiscientos",
  "setecientos",
  "ochocientos",
  "novecientos",
];

/** Pasa un entero de 0 a 999 a palabras (sin tildes). Devuelve null fuera de rango. */
export function numeroAPalabras(n: number): string | null {
  if (!Number.isInteger(n) || n < 0 || n > 999) return null;
  if (n < 30) return UNIDADES[n]!;
  if (n < 100) {
    const d = Math.floor(n / 10);
    const u = n % 10;
    return u === 0 ? DECENAS[d]! : `${DECENAS[d]} y ${UNIDADES[u]}`;
  }
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  return resto === 0 ? CENTENAS[c]! : `${CENTENAS[c]} ${numeroAPalabras(resto)}`;
}

/** Normaliza UNA palabra. Puede devolver "" si no quedan letras ni números. */
export function normalizar(palabra: string): string {
  const limpia = palabra
    .toLowerCase()
    .replace(/ñ/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0001/g, "ñ")
    .replace(/[^a-zñ0-9]/g, "");
  if (/^[0-9]+$/.test(limpia)) {
    const enPalabras = numeroAPalabras(Number(limpia));
    if (enPalabras) return enPalabras.replace(/\s+/g, "");
  }
  return limpia;
}

/** Parte un texto oído en palabras normalizadas (descarta las vacías). */
export function tokensOidos(texto: string): string[] {
  return texto.split(/\s+/).flatMap((t) => {
    const n = normalizar(t);
    if (!n) return [];
    // "veinte y tres" llega como 3 tokens; "23" como uno: ambos terminan igual.
    return [n];
  });
}

/** Distancia de Levenshtein (cantidad mínima de cambios de una letra). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    for (let j = 1; j <= b.length; j++) {
      actual[j] = Math.min(
        previa[j]! + 1,
        actual[j - 1]! + 1,
        previa[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previa = actual;
  }
  return previa[b.length]!;
}

/** Similitud entre 0 y 1 (1 = iguales). */
export function similitud(a: string, b: string): number {
  const largo = Math.max(a.length, b.length);
  if (largo === 0) return 1;
  return 1 - levenshtein(a, b) / largo;
}

/** Umbral de similitud para dar una palabra por leída (definido en la etapa 0). */
export const UMBRAL_SIMILITUD = 0.75;

/**
 * ¿La palabra oída cuenta como la esperada? Las palabras de hasta 3 letras
 * tienen que coincidir exacto ("el" ≠ "en"); las más largas toleran pequeñas
 * diferencias del reconocimiento ("carpincho" ≈ "carpinchos").
 */
export function coincide(oida: string, esperada: string): boolean {
  if (!oida || !esperada) return false;
  if (oida === esperada) return true;
  if (esperada.length <= 3) return false;
  return similitud(oida, esperada) >= UMBRAL_SIMILITUD;
}
