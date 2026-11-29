import { normalizar } from "./normalizar";
import { separarEnSilabas } from "./silabas";

/** Una línea del texto tal como se guarda en textos.contenido. */
export interface Linea {
  numero: number;
  texto: string;
}

/** Una palabra del texto, lista para mostrar y para comparar. */
export interface PalabraDelTexto {
  posicion: number;
  linea: number;
  /** Signos pegados antes, por ejemplo "¡" o "—". */
  antes: string;
  /** La palabra tal como está escrita. */
  palabra: string;
  /** Signos pegados después, por ejemplo "," o "!". */
  despues: string;
  normalizada: string;
  silabas: string[];
}

const LETRA = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9";
const PARTES = new RegExp(`^([^${LETRA}]*)([${LETRA}]+(?:[-'][${LETRA}]+)*)(.*)$`);

/** Convierte texto plano (con saltos de línea) en líneas numeradas, sin líneas vacías. */
export function textoALineas(texto: string): Linea[] {
  return texto
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((t, i) => ({ numero: i + 1, texto: t }));
}

export function lineasATexto(lineas: Linea[]): string {
  return lineas.map((l) => l.texto).join("\n");
}

/** Parte las líneas en palabras. Los tokens sin letras (un "—" suelto) se pegan a la palabra siguiente. */
export function palabrasDelTexto(lineas: Linea[]): PalabraDelTexto[] {
  const salida: PalabraDelTexto[] = [];
  for (const linea of lineas) {
    let pendiente = "";
    for (const token of linea.texto.split(/\s+/).filter(Boolean)) {
      const m = PARTES.exec(token);
      if (!m) {
        // Un signo suelto: lo pegamos a la palabra siguiente (o a la anterior al final).
        pendiente += token + " ";
        continue;
      }
      const [, antes = "", palabra = "", despues = ""] = m;
      const normalizada = normalizar(palabra);
      if (!normalizada) continue;
      salida.push({
        posicion: salida.length,
        linea: linea.numero,
        antes: pendiente + antes,
        palabra,
        despues,
        normalizada,
        silabas: separarEnSilabas(palabra),
      });
      pendiente = "";
    }
    if (pendiente && salida.length) salida[salida.length - 1]!.despues += " " + pendiente.trim();
  }
  return salida;
}

export function contarPalabras(lineas: Linea[]): number {
  return palabrasDelTexto(lineas).length;
}
