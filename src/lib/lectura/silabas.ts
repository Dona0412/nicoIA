/**
 * Separación en sílabas del castellano con reglas (sin diccionario).
 * Es la misma lógica del prototipo clickeable, pasada a TypeScript y con tests.
 *
 * Reglas que cubre: dígrafos (ch, ll, rr, qu, gu), diptongos y hiatos (vocal
 * fuerte + fuerte, o débil acentuada), grupos consonánticos inseparables
 * (pr, bl, tr, cl...) y la "y" como vocal al final.
 */

const VOCALES = "aeiouáéíóúü";
const FUERTES = "aeoáéó";
const DEBILES_ACENTUADAS = "íú";

interface Unidad {
  vocal: boolean;
  desde: number;
  ch: string;
}

const esVocal = (c: string | undefined) => !!c && VOCALES.includes(c);

/** Grupo de dos consonantes que va junto al principio de sílaba ("pla", "tre"). */
function grupoInseparable(x: string, y: string): boolean {
  return "pbcgfdtk".includes(x) && "lr".includes(y) && !(x === "d" && y === "l") && !(x === "t" && y === "l");
}

export function separarEnSilabas(palabra: string): string[] {
  const s = palabra.toLowerCase();
  const n = s.length;
  const u: Unidad[] = [];
  let i = 0;
  while (i < n) {
    const c = s[i]!;
    const sig = s[i + 1];
    if ((c === "c" && sig === "h") || (c === "l" && sig === "l") || (c === "r" && sig === "r")) {
      u.push({ vocal: false, desde: i, ch: c + sig });
      i += 2;
      continue;
    }
    if ((c === "q" || c === "g") && sig === "u" && "eiéí".includes(s[i + 2] ?? "#")) {
      u.push({ vocal: false, desde: i, ch: c + sig });
      i += 2;
      continue;
    }
    if (c === "y" && !esVocal(sig) && (i > 0 || n === 1)) {
      u.push({ vocal: true, desde: i, ch: "i" });
      i++;
      continue;
    }
    u.push({ vocal: esVocal(c), desde: i, ch: c });
    i++;
  }

  // Núcleos vocálicos (diptongos juntos, hiatos separados).
  const nucleos: { inicio: number; fin: number }[] = [];
  for (let k = 0; k < u.length; k++) {
    if (!u[k]!.vocal) continue;
    const ultimo = nucleos[nucleos.length - 1];
    if (ultimo && ultimo.fin === k) {
      const p = u[k - 1]!.ch;
      const q = u[k]!.ch;
      const hiato =
        (FUERTES.includes(p) && FUERTES.includes(q)) ||
        DEBILES_ACENTUADAS.includes(p) ||
        DEBILES_ACENTUADAS.includes(q);
      if (!hiato) {
        ultimo.fin = k + 1;
        continue;
      }
    }
    nucleos.push({ inicio: k, fin: k + 1 });
  }
  if (nucleos.length < 2) return [palabra];

  const cortes: number[] = [];
  for (let k = 0; k < nucleos.length - 1; k++) {
    const a = nucleos[k]!.fin;
    const b = nucleos[k + 1]!.inicio;
    const cs = u.slice(a, b).map((x) => x.ch);
    const m = cs.length;
    let desplazamiento: number;
    if (m <= 1) desplazamiento = 0;
    else if (m === 2) desplazamiento = grupoInseparable(cs[0]!, cs[1]!) ? 0 : 1;
    else if (m === 3) desplazamiento = grupoInseparable(cs[1]!, cs[2]!) ? 1 : 2;
    else desplazamiento = 2;
    cortes.push(u[a + desplazamiento]!.desde);
  }

  const salida: string[] = [];
  let p = 0;
  for (const c of cortes) {
    salida.push(palabra.slice(p, c));
    p = c;
  }
  salida.push(palabra.slice(p));
  return salida;
}
