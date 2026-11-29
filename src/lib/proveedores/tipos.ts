/**
 * Capa de proveedores de IA intercambiable.
 *
 * La app depende solo de estas interfaces; cada proveedor (OpenAI, Gemini,
 * Deepgram, ElevenLabs...) se implementa en su propio archivo del lado del
 * servidor. En la etapa 0 solo están los contratos: las implementaciones
 * llegan en las etapas 1 y 2.
 *
 * Regla: estos módulos corren SOLO en el servidor y las claves salen de
 * variables de entorno. El navegador recibe, como mucho, un token efímero.
 */

/** Una línea de texto detectada en la foto de la página. */
export interface LineaDetectada {
  numero: number;
  texto: string;
  /** Palabras que el modelo no pudo leer con seguridad (se resaltan para que el docente las revise). */
  dudosas?: string[];
}

export type TipoMimeMaterial = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";

export interface VisionProvider {
  readonly nombre: string;
  /** Extrae el texto de una foto o un PDF, línea por línea. */
  extraerTexto(archivo: { datos: Uint8Array; tipoMime: TipoMimeMaterial }): Promise<{
    titulo: string | null;
    lineas: LineaDetectada[];
  }>;
}

/** Credencial de corta duración para que el navegador haga streaming de audio. */
export interface TokenEfimero {
  token: string;
  /** Momento de vencimiento en ISO 8601. */
  venceEn: string;
  /** URL del WebSocket del proveedor al que se conecta el navegador. */
  urlStreaming: string;
}

export interface SpeechToTextProvider {
  readonly nombre: string;
  /**
   * Genera un token efímero para el streaming. `textoEsperado` se pasa como guía
   * (vocabulario/prompt) para mejorar la transcripción de la lectura.
   */
  crearTokenEfimero(opciones: { textoEsperado: string; idioma: "es-AR" | "es" }): Promise<TokenEfimero>;
}

export interface TextToSpeechProvider {
  readonly nombre: string;
  /** Sintetiza una frase de Nico. Se usa para generar los audios pregrabados. */
  sintetizar(opciones: {
    texto: string;
    voz: string;
  }): Promise<{ audio: Uint8Array; tipoMime: "audio/mpeg" | "audio/ogg" }>;
}
