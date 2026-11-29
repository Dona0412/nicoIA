import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { LineaDetectada, TipoMimeMaterial, VisionProvider } from "./tipos";

/**
 * Extrae el texto impreso de una foto o PDF de una ficha usando Claude.
 *
 * - Corre una sola vez por material (no por chico), así que su costo es bajo.
 * - Nunca recibe datos de chicos: solo la imagen de la página.
 * - El resultado SIEMPRE pasa por la revisión del docente antes de usarse.
 */

const MODELO = "claude-opus-5-5";

const esquemaSalida = z.object({
  titulo: z.string().nullable().describe("Título del texto si tiene uno; si no, null"),
  lineas: z
    .array(
      z.object({
        texto: z.string().describe("Una línea del texto para leer, exactamente como está impresa"),
        dudosas: z.array(z.string()).describe("Palabras de esta línea que no se leen con seguridad"),
      }),
    )
    .describe("Las líneas del texto de lectura, en orden"),
});

const INSTRUCCIONES = `Sos un asistente que digitaliza fichas y cuentos para chicos de 1º a 3º grado de primaria en Argentina.
Del material que te paso, extraé SOLO el texto que el chico tiene que leer en voz alta (el cuento, las oraciones o las palabras de lectura).
Reglas:
- Copiá el texto exactamente como está impreso, con sus tildes, signos de apertura (¡ ¿) y puntuación. No corrijas ni agregues nada.
- Una entrada por cada línea o renglón del texto de lectura, en orden.
- No incluyas consignas para el docente, números de página, encabezados de la escuela ni texto manuscrito.
- Si una palabra está borrosa o cortada, escribí tu mejor lectura y agregala a "dudosas" de esa línea.
- Si no hay texto de lectura, devolvé "lineas" vacío.`;

export class VisionClaude implements VisionProvider {
  readonly nombre = "claude";
  private readonly cliente: Anthropic;

  constructor(apiKey: string) {
    this.cliente = new Anthropic({ apiKey, timeout: 90_000, maxRetries: 2 });
  }

  async extraerTexto(archivo: { datos: Uint8Array; tipoMime: TipoMimeMaterial }) {
    const data = Buffer.from(archivo.datos).toString("base64");
    const material: Anthropic.Beta.BetaContentBlockParam =
      archivo.tipoMime === "application/pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
        : { type: "image", source: { type: "base64", media_type: archivo.tipoMime, data } };

    const respuesta = await this.cliente.beta.messages.parse({
      model: MODELO,
      max_tokens: 16000,
      output_config: { effort: "low", format: betaZodOutputFormat(esquemaSalida) },
      // Si el modelo declina por política, la API reintenta con su modelo de respaldo.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: INSTRUCCIONES,
      messages: [
        { role: "user", content: [material, { type: "text", text: "Extraé el texto de lectura." }] },
      ],
    });

    if (respuesta.stop_reason === "refusal") throw new ErrorVision("rechazo");
    if (respuesta.stop_reason === "max_tokens") throw new ErrorVision("muy_largo");
    const salida = respuesta.parsed_output;
    if (!salida) throw new ErrorVision("formato");

    const lineas: LineaDetectada[] = salida.lineas
      .map((l) => ({ texto: l.texto.replace(/\s+/g, " ").trim(), dudosas: l.dudosas }))
      .filter((l) => l.texto)
      .map((l, i) => ({ numero: i + 1, ...l }));
    return { titulo: salida.titulo?.trim() || null, lineas };
  }
}

export class ErrorVision extends Error {
  constructor(readonly motivo: "rechazo" | "muy_largo" | "formato" | "sin_configurar") {
    super(`No se pudo leer el material: ${motivo}`);
  }
}

/** Devuelve el proveedor de visión configurado, o null si falta la clave. */
export function proveedorVision(): VisionProvider | null {
  const clave = process.env.ANTHROPIC_API_KEY;
  return clave ? new VisionClaude(clave) : null;
}
