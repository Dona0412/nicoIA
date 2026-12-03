/**
 * Reconocimiento de voz del navegador (Web Speech API): Chrome, Edge y Safari
 * de iPad/iPhone. Es el proveedor provisorio del MVP mientras se valida un
 * proveedor de streaming (Deepgram, Azure u OpenAI) con audios reales de chicos.
 *
 * Ojo con la privacidad: Chrome y Safari mandan el audio a los servidores de
 * Google o Apple para transcribirlo. Hay que avisarlo en el consentimiento.
 */

import { ESPERA_PALABRA_PARCIAL_MS, LectorDeResultados } from "./transcripcion";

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

export type EstadoEscucha =
  "escuchando" | "detenido" | "sin_permiso" | "sin_microfono" | "sin_servicio" | "error";

/**
 * Idiomas a probar, en orden. Safari y algunos Chrome no tienen todas las
 * variantes regionales: si el navegador rechaza una, se pasa a la siguiente.
 */
export const IDIOMAS_RECONOCIMIENTO = ["es-AR", "es-419", "es-US", "es-MX", "es-ES", "es"] as const;

/** Reinicios seguidos sin oír nada antes de rendirse (el navegador corta solo tras un silencio). */
const MAX_REINICIOS_SIN_RESULTADO = 20;
/** Errores de red seguidos antes de avisar que el servicio no está disponible. */
const MAX_ERRORES_DE_RED = 3;

export class EscuchaNavegador {
  private rec: Reconocedor | null = null;
  private quiereEscuchar = false;
  /** Se dejó de escuchar por un problema que ya se avisó: onend no lo tapa con "detenido". */
  private rendido = false;
  private reintentos = 0;
  private erroresDeRed = 0;
  private idioma = 0;
  private relojPendiente: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly alOir: (texto: string) => void,
    private readonly alCambiarEstado: (estado: EstadoEscucha) => void,
  ) {}

  iniciar() {
    this.quiereEscuchar = true;
    this.rendido = false;
    this.reintentos = 0;
    this.erroresDeRed = 0;
    this.arrancar();
  }

  detener() {
    this.quiereEscuchar = false;
    this.cancelarPendiente();
    try {
      this.rec?.stop();
    } catch {
      // ya estaba detenido
    }
    this.alCambiarEstado("detenido");
  }

  private cancelarPendiente() {
    if (this.relojPendiente) clearTimeout(this.relojPendiente);
    this.relojPendiente = null;
  }

  private entregar(palabras: string[]) {
    if (palabras.length > 0) this.alOir(palabras.join(" "));
  }

  private rendirse(estado: EstadoEscucha) {
    this.quiereEscuchar = false;
    this.rendido = true;
    this.cancelarPendiente();
    this.alCambiarEstado(estado);
  }

  private arrancar() {
    const Ctor = constructorDisponible();
    if (!Ctor) {
      this.rendirse("error");
      return;
    }
    // Un reconocedor nuevo por tanda: Safari se porta mejor así.
    const rec = new Ctor();
    rec.lang = IDIOMAS_RECONOCIMIENTO[this.idioma]!;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    const lector = new LectorDeResultados();
    this.cancelarPendiente();

    rec.onstart = () => {
      if (this.rec !== rec) return;
      this.alCambiarEstado("escuchando");
    };
    rec.onresult = (e) => {
      if (this.rec !== rec) return;
      this.reintentos = 0;
      this.erroresDeRed = 0;
      const resultados = [];
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i]!;
        resultados.push({ texto: r[0]?.transcript ?? "", final: r.isFinal });
      }
      this.cancelarPendiente();
      this.entregar(lector.procesar(resultados, e.resultIndex));
      if (lector.hayPendiente) {
        // Si la última palabra no cambia en un rato, el chico la terminó de decir.
        this.relojPendiente = setTimeout(() => {
          this.relojPendiente = null;
          if (this.rec === rec) this.entregar(lector.liberarPendiente());
        }, ESPERA_PALABRA_PARCIAL_MS);
      }
    };
    rec.onerror = (e) => {
      if (this.rec !== rec) return;
      switch (e.error) {
        case "not-allowed":
        case "service-not-allowed":
          this.rendirse("sin_permiso");
          break;
        case "audio-capture":
          this.rendirse("sin_microfono");
          break;
        case "language-not-supported":
          // Probamos con otra variante del castellano en el próximo arranque.
          if (this.idioma < IDIOMAS_RECONOCIMIENTO.length - 1) this.idioma++;
          else this.rendirse("sin_servicio");
          break;
        case "network":
          // Brave, Chromium y otros navegadores sin el servicio de Google fallan siempre así.
          if (++this.erroresDeRed >= MAX_ERRORES_DE_RED) this.rendirse("sin_servicio");
          break;
        // "no-speech" y "aborted": se reintenta en onend.
      }
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      // Lo que quedó retenido ya no va a cambiar.
      this.cancelarPendiente();
      this.entregar(lector.liberarPendiente());
      if (this.quiereEscuchar && this.reintentos < MAX_REINICIOS_SIN_RESULTADO) {
        // El navegador corta solo después de un silencio: volvemos a escuchar.
        this.reintentos++;
        setTimeout(() => this.quiereEscuchar && this.rec === rec && this.arrancar(), 200);
      } else if (this.quiereEscuchar) {
        this.rendirse("error");
      } else if (!this.rendido) {
        this.alCambiarEstado("detenido");
      }
    };
    this.rec = rec;
    try {
      rec.start();
    } catch {
      this.rendirse("error");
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
