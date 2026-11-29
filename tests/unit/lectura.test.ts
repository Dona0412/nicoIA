import { describe, expect, it } from "vitest";
import { calcularMetricas, estrellas } from "@/lib/lectura/metricas";
import { coincide, normalizar, numeroAPalabras, similitud, tokensOidos } from "@/lib/lectura/normalizar";
import { necesitaAyuda, sugerencia } from "@/lib/lectura/referencias";
import { SeguidorLectura } from "@/lib/lectura/seguidor";
import { separarEnSilabas } from "@/lib/lectura/silabas";
import { contarPalabras, palabrasDelTexto, textoALineas } from "@/lib/lectura/texto";

const seguidor = (texto: string) => new SeguidorLectura(palabrasDelTexto(textoALineas(texto)), 0);
const estados = (s: SeguidorLectura) => s.resultado().map((p) => p.estado);

describe("normalizar", () => {
  it("saca tildes, mayúsculas y signos, pero conserva la ñ", () => {
    expect(normalizar("¡Canción!")).toBe("cancion");
    expect(normalizar("Año")).toBe("año");
    expect(normalizar("pingüino")).toBe("pinguino");
    expect(normalizar("—")).toBe("");
  });

  it("pasa los números a palabras", () => {
    expect(normalizar("3")).toBe("tres");
    expect(normalizar("21")).toBe("veintiuno");
    expect(normalizar("45")).toBe("cuarentaycinco");
    expect(numeroAPalabras(100)).toBe("cien");
    expect(numeroAPalabras(215)).toBe("doscientos quince");
    expect(numeroAPalabras(1000)).toBeNull();
  });

  it("parte lo oído en tokens", () => {
    expect(tokensOidos("  El perro, corre!  ")).toEqual(["el", "perro", "corre"]);
  });

  it("compara con tolerancia solo en palabras largas", () => {
    expect(similitud("parque", "parque")).toBe(1);
    expect(coincide("carpinchos", "carpincho")).toBe(true);
    expect(coincide("barco", "parque")).toBe(false);
    expect(coincide("en", "el")).toBe(false);
    expect(coincide("el", "el")).toBe(true);
  });
});

describe("separarEnSilabas", () => {
  it.each([
    ["carpincho", "car-pin-cho"],
    ["pelota", "pe-lo-ta"],
    ["parque", "par-que"],
    ["perro", "pe-rro"],
    ["calle", "ca-lle"],
    ["guitarra", "gui-ta-rra"],
    ["tren", "tren"],
    ["hablar", "ha-blar"],
    ["atlas", "at-las"],
    ["construir", "cons-truir"],
    ["poeta", "po-e-ta"],
    ["día", "dí-a"],
    ["ciudad", "ciu-dad"],
    ["misteriosas", "mis-te-rio-sas"],
    ["descubrieron", "des-cu-brie-ron"],
    ["hoy", "hoy"],
    ["Toto", "To-to"],
  ])("%s → %s", (palabra, esperado) => {
    expect(separarEnSilabas(palabra).join("-")).toBe(esperado);
  });
});

describe("texto", () => {
  it("separa líneas y palabras con sus signos", () => {
    const lineas = textoALineas("¡Hola, Toto!\n\n—¿De quién será? —preguntó.");
    expect(lineas).toEqual([
      { numero: 1, texto: "¡Hola, Toto!" },
      { numero: 2, texto: "—¿De quién será? —preguntó." },
    ]);
    const palabras = palabrasDelTexto(lineas);
    expect(palabras.map((p) => p.palabra)).toEqual(["Hola", "Toto", "De", "quién", "será", "preguntó"]);
    expect(palabras[0]).toMatchObject({ antes: "¡", despues: ",", normalizada: "hola" });
    expect(palabras[2]).toMatchObject({ antes: "—¿", linea: 2 });
    expect(contarPalabras(lineas)).toBe(6);
  });

  it("pega un signo suelto a la palabra siguiente", () => {
    const palabras = palabrasDelTexto(textoALineas("Dijo — hola"));
    expect(palabras.map((p) => [p.antes, p.palabra])).toEqual([
      ["", "Dijo"],
      ["— ", "hola"],
    ]);
  });
});

describe("SeguidorLectura", () => {
  it("una lectura perfecta deja todo leído", () => {
    const s = seguidor("El perro corre por el parque.");
    s.escuchar("el perro corre", 1000);
    s.escuchar("por el parque", 2000);
    expect(s.terminado).toBe(true);
    expect(estados(s)).toEqual(["leida", "leida", "leida", "leida", "leida", "leida"]);
  });

  it("el ejemplo del brief: dice 'barco' en vez de 'parque' y sigue", () => {
    const s = seguidor("El perro corre por el parque. Es feliz.");
    s.escuchar("el perro corre por el barco es feliz");
    const r = s.resultado();
    expect(r[5]).toMatchObject({ esperada: "parque", estado: "mal_leida", oida: "barco", intentos: 1 });
    expect(r[6]!.estado).toBe("leida");
  });

  it("detecta una palabra salteada", () => {
    const s = seguidor("Toto vive cerca del río.");
    s.escuchar("toto vive del rio");
    expect(estados(s)).toEqual(["leida", "leida", "salteada", "leida", "leida"]);
  });

  it("detecta una autocorrección", () => {
    const s = seguidor("La pelota es roja.");
    s.escuchar("la pe pelota es roja");
    expect(estados(s)).toEqual(["leida", "autocorregida", "leida", "leida"]);
  });

  it("una repetición no es error", () => {
    const s = seguidor("Toto ve una pelota.");
    s.escuchar("toto ve ve una pelota");
    expect(estados(s)).toEqual(["leida", "repetida", "leida", "leida"]);
  });

  it("no salta lejos por una palabra corta repetida en el texto", () => {
    const s = seguidor("Toto mira el río y el cielo azul.");
    s.escuchar("toto mira");
    // "el" aparece en las posiciones 2 y 5. Un "y" mal oído no debe saltar.
    s.escuchar("el");
    expect(s.indiceActual).toBe(3);
  });

  it("si se corta a la mitad, solo cuentan las palabras que alcanzó", () => {
    const s = seguidor("Una mañana encontró una pelota roja.");
    s.escuchar("una mañana encontro");
    expect(s.resultado()).toHaveLength(3);
    expect(s.terminado).toBe(false);
  });

  it("en modo toque, tocar adelante marca las del medio como leídas", () => {
    const s = seguidor("Toto es un carpincho.");
    expect(s.tocar(2, 1000)).toBe(true);
    expect(s.tocar(0)).toBe(false); // hacia atrás no
    expect(s.tocar(3 + 5)).toBe(false); // demasiado lejos
    expect(estados(s)).toEqual(["leida", "leida", "leida"]);
  });

  it("registra las pistas y el tiempo por palabra", () => {
    const s = seguidor("Toto descubrió huellas.");
    s.escuchar("toto", 500);
    expect(s.pedirPista()).toBe(1);
    expect(s.pedirPista()).toBe(2);
    expect(s.pedirPista()).toBe(3);
    expect(s.pedirPista()).toBe(3);
    s.escuchar("descubrio", 4500);
    const r = s.resultado();
    expect(r[0]).toMatchObject({ ms: 500, pista: 0 });
    expect(r[1]).toMatchObject({ ms: 4000, pista: 3, estado: "leida" });
  });
});

describe("métricas", () => {
  it("calcula correctas, precisión y ppm correctas; la pista 3 cuenta como error", () => {
    const m = calcularMetricas(
      [
        { estado: "leida", pista: 0 },
        { estado: "autocorregida", pista: 0 },
        { estado: "repetida", pista: 1 },
        { estado: "leida", pista: 3 },
        { estado: "mal_leida", pista: 0 },
        { estado: "salteada", pista: 0 },
      ],
      30,
    );
    expect(m).toEqual({
      palabrasTotales: 6,
      palabrasCorrectas: 3,
      precision: 50,
      ppmCorrectas: 6,
      pistasUsadas: 2,
    });
    expect(estrellas(m)).toBe(1);
  });

  it("da 3 estrellas a una lectura limpia", () => {
    const m = calcularMetricas(
      Array.from({ length: 20 }, () => ({ estado: "leida" as const, pista: 0 })),
      40,
    );
    expect(m.ppmCorrectas).toBe(30);
    expect(estrellas(m)).toBe(3);
  });
});

describe("referencias y sugerencias", () => {
  it("marca alerta por fluidez baja o precisión baja", () => {
    expect(necesitaAyuda(1, { ppmCorrectas: 10, precision: 98 })).toBe(true);
    expect(necesitaAyuda(1, { ppmCorrectas: 40, precision: 85 })).toBe(true);
    expect(necesitaAyuda(1, { ppmCorrectas: 40, precision: 98 })).toBe(false);
    expect(necesitaAyuda(1, undefined)).toBe(false);
  });

  it("sugiere subir de nivel solo con dos lecturas sobre la meta", () => {
    const buena = { ppmCorrectas: 70, precision: 97 };
    expect(sugerencia(2, [buena])).toBeNull();
    expect(sugerencia(2, [buena, buena])).toBe("subir_nivel");
    expect(sugerencia(2, [{ ppmCorrectas: 70, precision: 80 }, buena])).toBe("texto_mas_facil");
  });
});
