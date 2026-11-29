"use server";

import { z } from "zod";
import { requerirMiembro } from "@/lib/datos/sesion";

/**
 * Guarda una lectura terminada en el modo aula. Corre con la sesión del
 * docente que abrió la tablet; RLS verifica que el alumno sea de un aula suya.
 * Las métricas (ppm correctas, precisión) las calcula la base.
 */

const estado = z.enum(["leida", "mal_leida", "salteada", "repetida", "autocorregida"]);
const esquema = z.object({
  alumnoId: z.uuid(),
  textoId: z.uuid(),
  asignacionId: z.uuid().nullable(),
  inicio: z.iso.datetime(),
  fin: z.iso.datetime(),
  segundos: z.number().positive().max(3600),
  proveedor: z.enum(["voz_navegador", "toque"]),
  dispositivo: z.enum(["celular", "tablet", "computadora", "otro"]),
  palabras: z
    .array(
      z.object({
        posicion: z.number().int().min(0),
        esperada: z.string().min(1).max(60),
        oida: z.string().max(60).nullable(),
        estado,
        intentos: z.number().int().min(0).max(1000),
        pista: z.number().int().min(0).max(3),
        ms: z.number().int().min(0).max(3_600_000).nullable(),
      }),
    )
    .min(1)
    .max(1000),
});

export type DatosLectura = z.infer<typeof esquema>;

export async function guardarLectura(datos: DatosLectura): Promise<{ ok: boolean; id?: string }> {
  const { supabase } = await requerirMiembro();
  const v = esquema.safeParse(datos);
  if (!v.success) return { ok: false };
  const d = v.data;
  const { data, error } = await supabase.rpc("guardar_lectura", {
    p_lectura: {
      alumno_id: d.alumnoId,
      texto_id: d.textoId,
      asignacion_id: d.asignacionId,
      inicio: d.inicio,
      fin: d.fin,
      segundos_leyendo: Math.round(d.segundos * 100) / 100,
      proveedor_stt: d.proveedor,
      dispositivo: d.dispositivo,
    },
    p_palabras: d.palabras.map((p) => ({
      posicion: p.posicion,
      palabra_esperada: p.esperada,
      palabra_oida: p.oida,
      estado: p.estado,
      intentos: p.intentos,
      pista_usada: p.pista,
      ms_desde_anterior: p.ms,
    })),
  });
  if (error) {
    console.error("No se pudo guardar la lectura", error.code);
    return { ok: false };
  }
  return { ok: true, id: data as string };
}
