/**
 * Reconocimiento de voz del navegador (Web Speech API): Chrome, Edge y Safari
 * de iPad/iPhone. Es el proveedor provisorio del MVP mientras se valida un
 * proveedor de streaming (Deepgram, Azure u OpenAI) con audios reales de chicos.
 *
 * Ojo con la privacidad: Chrome y Safari mandan el audio a los servidores de
 * Google o Apple para transcribirlo. Hay que avisarlo en el consentimiento.
 */

interface ResultadoVoz {
  readonly isFinal: boolean;
  readonly length: number;
  [indice: number]: { transcript: string; confidence: number };
}
interface EventoVoz {
  resultIndex: number;
  results: { length: number; [indice: number]: ResultadoVoz };
}
interface Reconocedor {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: EventoVoz) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onstart: (() => void) | null;
}
type ConstructorReconocedor = new () => Reconocedor;

function constructorDisponible(): ConstructorReconocedor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: ConstructorReconocedor;
    webkitSpeechRecognition?: ConstructorReconocedor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function hayVozEnElNavegador(): boolean {
  return constructorDisponible() !== null;
}

export type EstadoEscucha = "escuchando" | "detenido" | "sin_permiso" | "error";

export class EscuchaNavegador {
  private rec: Reconocedor | null = null;
  private quiereEscuchar = false;
  private consumidos = new Map<number, number>();
  private reintentos = 0;

  constructor(
    private readonly alOir: (texto: string) => void,
    private readonly alCambiarEstado: (estado: EstadoEscucha) => void,
  ) {}

  iniciar() {
    this.quiereEscuchar = true;
    this.reintentos = 0;
    this.arrancar();
  }

  detener() {
    this.quiereEscuchar = false;
    try {
      this.rec?.stop();
    } catch {
      // ya estaba detenido
    }
    this.alCambiarEstado("detenido");
  }

  private arrancar() {
    const Ctor = constructorDisponible();
    if (!Ctor) {
      this.alCambiarEstado("error");
      return;
    }
    // Un reconocedor nuevo por tanda: Safari se porta mejor así.
    const rec = new Ctor();
    rec.lang = "es-AR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    this.consumidos = new Map();

    rec.onstart = () => {
      this.reintentos = 0;
      this.alCambiarEstado("escuchando");
    };
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        const tokens = (r[0]?.transcript ?? "").trim().split(/\s+/).filter(Boolean);
        // En los resultados parciales, la última palabra todavía puede cambiar: la esperamos.
        const usables = r.isFinal ? tokens.length : Math.max(0, tokens.length - 1);
        const previos = this.consumidos.get(i) ?? 0;
        if (usables > previos) {
          this.alOir(tokens.slice(previos, usables).join(" "));
          this.consumidos.set(i, usables);
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.quiereEscuchar = false;
        this.alCambiarEstado("sin_permiso");
      }
      // "no-speech", "aborted" y "network": se reintenta en onend.
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      if (this.quiereEscuchar && this.reintentos < 20) {
        // El navegador corta solo después de un silencio: volvemos a escuchar.
        this.reintentos++;
        setTimeout(() => this.quiereEscuchar && this.arrancar(), 200);
      } else if (this.quiereEscuchar) {
        this.quiereEscuchar = false;
        this.alCambiarEstado("error");
      } else {
        this.alCambiarEstado("detenido");
      }
    };
    this.rec = rec;
    try {
      rec.start();
    } catch {
      this.alCambiarEstado("error");
    }
  }
}

/** Voz de Nico con la síntesis del navegador (provisorio hasta tener los audios pregrabados). */
export function decir(texto: string): Promise<void> {
  return new Promise((resolver) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return resolver();
    try {
      const voces = speechSynthesis.getVoices();
      const voz =
        voces.find((v) => /es[-_]AR/i.test(v.lang)) ??
        voces.find((v) => /es[-_](419|US|MX)/i.test(v.lang)) ??
        voces.find((v) => /^es/i.test(v.lang));
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(texto);
      u.lang = voz?.lang ?? "es-AR";
      if (voz) u.voice = voz;
      u.rate = 0.9;
      u.pitch = 1.2;
      const fin = () => resolver();
      u.onend = fin;
      u.onerror = fin;
      // Por si el navegador nunca avisa que terminó.
      setTimeout(fin, Math.min(8000, 500 * texto.split(/\s+/).length + 800));
      speechSynthesis.speak(u);
    } catch {
      resolver();
    }
  });
}
