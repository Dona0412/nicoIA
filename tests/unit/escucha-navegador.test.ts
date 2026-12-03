import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EscuchaNavegador, type EstadoEscucha } from "@/lib/lectura/voz-navegador";

/** Reconocedor de mentira que imita al de Chrome/Safari. */
class Falso {
  static creados: Falso[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onstart: (() => void) | null = null;
  constructor() {
    Falso.creados.push(this);
  }
  start() {
    this.onstart?.();
  }
  stop() {
    this.onend?.();
  }
  abort() {}
  fallar(error: string) {
    this.onerror?.({ error });
    this.onend?.();
  }
  oir(resultados: { texto: string; final: boolean }[], resultIndex = 0) {
    const results = resultados.map((r) =>
      Object.assign([{ transcript: r.texto, confidence: 1 }], { isFinal: r.final }),
    );
    this.onresult?.({ resultIndex, results });
  }
}

function crear() {
  const oido: string[] = [];
  const estados: EstadoEscucha[] = [];
  const e = new EscuchaNavegador(
    (t) => oido.push(t),
    (s) => estados.push(s),
  );
  return { e, oido, estados, ultimo: () => estados.at(-1), rec: () => Falso.creados.at(-1)! };
}

describe("EscuchaNavegador", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Falso.creados = [];
    vi.stubGlobal("window", { webkitSpeechRecognition: Falso });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("si niegan el permiso avisa 'sin_permiso' y no lo tapa con 'detenido'", () => {
    const { e, rec, ultimo } = crear();
    e.iniciar();
    rec().fallar("not-allowed");
    expect(ultimo()).toBe("sin_permiso");
  });

  it("un navegador sin servicio (error de red repetido) termina en 'sin_servicio'", () => {
    const { e, rec, ultimo } = crear();
    e.iniciar();
    for (let i = 0; i < 3; i++) {
      rec().fallar("network");
      vi.advanceTimersByTime(250);
    }
    expect(ultimo()).toBe("sin_servicio");
    expect(Falso.creados).toHaveLength(3);
  });

  it("si el idioma no está, prueba con otra variante del castellano", () => {
    const { e, rec } = crear();
    e.iniciar();
    expect(rec().lang).toBe("es-AR");
    rec().fallar("language-not-supported");
    vi.advanceTimersByTime(250);
    expect(rec().lang).toBe("es-419");
  });

  it("entrega la palabra que el chico dijo aunque no diga la siguiente", () => {
    const { e, rec, oido } = crear();
    e.iniciar();
    rec().oir([{ texto: "Lola", final: false }]);
    expect(oido).toEqual([]);
    vi.advanceTimersByTime(800);
    expect(oido).toEqual(["Lola"]);
    rec().oir([{ texto: "Lola tiene", final: false }]);
    vi.advanceTimersByTime(800);
    expect(oido).toEqual(["Lola", "tiene"]);
  });

  it("después de un silencio vuelve a escuchar solo", () => {
    const { e, rec, ultimo } = crear();
    e.iniciar();
    rec().fallar("no-speech");
    vi.advanceTimersByTime(250);
    expect(Falso.creados).toHaveLength(2);
    expect(ultimo()).toBe("escuchando");
    e.detener();
    expect(ultimo()).toBe("detenido");
  });
});
