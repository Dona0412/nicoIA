import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { auditar, sesionActual } from "@/lib/datos/sesion";

/** Una celda de CSV segura: entre comillas y sin fórmulas (evita "CSV injection" en Excel). */
function celda(valor: unknown): string {
  let t = valor === null || valor === undefined ? "" : String(valor);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replaceAll('"', '""')}"`;
}

/** Exporta las lecturas de un aula. RLS garantiza que solo salen datos de aulas propias. */
export async function GET(_request: NextRequest, ctx: RouteContext<"/docente/aulas/[id]/csv">) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) return new NextResponse("No encontrado", { status: 404 });

  const { supabase, usuario, miembro } = await sesionActual();
  if (!usuario || !miembro) return new NextResponse("No autorizado", { status: 401 });

  const { data: aula } = await supabase.from("aulas").select("nombre, grado").eq("id", id).maybeSingle();
  if (!aula) return new NextResponse("No encontrado", { status: 404 });

  const { data } = await supabase
    .from("lecturas")
    .select(
      "inicio, segundos_leyendo, palabras_totales, palabras_correctas, precision, ppm_correctas, pistas_usadas, proveedor_stt, revisada_en, alumno:alumnos!inner(apodo, grado, aula_id), texto:textos(titulo, nivel)",
    )
    .eq("alumno.aula_id", id)
    .order("inicio", { ascending: true })
    .limit(10000);

  type Fila = {
    inicio: string;
    segundos_leyendo: number;
    palabras_totales: number;
    palabras_correctas: number;
    precision: number;
    ppm_correctas: number;
    pistas_usadas: number;
    proveedor_stt: string;
    revisada_en: string | null;
    alumno: { apodo: string; grado: number };
    texto: { titulo: string; nivel: number } | null;
  };
  const encabezado = [
    "fecha",
    "alumno",
    "grado",
    "texto",
    "nivel",
    "segundos",
    "palabras",
    "correctas",
    "precision",
    "ppm_correctas",
    "pistas",
    "modo",
    "revisada_por_docente",
  ];
  const lineas = ((data ?? []) as unknown as Fila[]).map((l) =>
    [
      l.inicio,
      l.alumno.apodo,
      l.alumno.grado,
      l.texto?.titulo,
      l.texto?.nivel,
      l.segundos_leyendo,
      l.palabras_totales,
      l.palabras_correctas,
      l.precision,
      l.ppm_correctas,
      l.pistas_usadas,
      l.proveedor_stt,
      l.revisada_en ? "si" : "no",
    ]
      .map(celda)
      .join(","),
  );

  await auditar("exportar_csv", `aula ${id}`);
  const nombre = `lecturas-${String(aula.nombre).replace(/[^\p{L}\p{N}]+/gu, "-")}.csv`;
  // BOM para que Excel abra bien las tildes.
  return new NextResponse("﻿" + [encabezado.join(","), ...lineas].join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
