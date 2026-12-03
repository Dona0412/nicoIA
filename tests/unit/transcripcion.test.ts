import { describe, expect, it } from "vitest";
import { LectorDeResultados, type ResultadoParcial } from "@/lib/lectura/transcripcion";

const parcial = (texto: string): ResultadoParcial => ({ texto, final: false });
const final = (texto: string): ResultadoParcial => ({ texto, final: true });

describe("LectorDeResultados", () => {
  it("Chrome de escritorio: entrega las palabras una sola vez", () => {
    const l = new LectorDeResultados();
    expect(l.procesar([parcial("la")])).toEqual([]);
    expect(l.procesar([parcial("la pelota")])).toEqual(["la"]);
    expect(l.procesar([final("la pelota roja")])).toEqual(["pelota", "roja"]);
    expect(l.procesar([final("la pelota roja"), parcial("es")], 1)).toEqual([]);
    expect(l.procesar([final("la pelota roja"), final("es grande")], 1)).toEqual(["es", "grande"]);
  });

  it("un chico que lee despacio: la última palabra se libera sin esperar la siguiente", () => {
    const l = new LectorDeResultados();
    expect(l.procesar([parcial("Lola")])).toEqual([]);
    expect(l.hayPendiente).toBe(true);
    expect(l.liberarPendiente()).toEqual(["Lola"]);
    expect(l.hayPendiente).toBe(false);
    // Cuando llega la siguiente palabra, "Lola" no se repite.
    expect(l.procesar([parcial("Lola tiene")])).toEqual([]);
    expect(l.liberarPendiente()).toEqual(["tiene"]);
    expect(l.procesar([final("Lola tiene")])).toEqual([]);
  });

  it("Safari: el parcial crece sin marcarse final", () => {
    const l = new LectorDeResultados();
    const dichas: string[] = [];
    for (const t of ["El", "El perro", "El perro corre", "El perro corre por el parque"]) {
      dichas.push(...l.procesar([parcial(t)]));
    }
    dichas.push(...l.liberarPendiente());
    expect(dichas).toEqual(["El", "perro", "corre", "por", "el", "parque"]);
  });

  it("Chrome de Android: no repite lo que cada resultado vuelve a traer", () => {
    const l = new LectorDeResultados();
    const dichas: string[] = [];
    dichas.push(...l.procesar([final("la pelota")]));
    dichas.push(...l.procesar([final("la pelota"), parcial("la pelota roja")], 1));
    dichas.push(...l.procesar([final("la pelota"), final("la pelota roja")], 1));
    dichas.push(...l.procesar([final("la pelota"), final("la pelota roja"), final("La pelota roja, es")], 2));
    expect(dichas).toEqual(["la", "pelota", "roja", "es"]);
  });

  it("no libera nada si no hay una palabra retenida", () => {
    const l = new LectorDeResultados();
    l.procesar([final("hola")]);
    expect(l.liberarPendiente()).toEqual([]);
  });
});
