"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { LISTA_AVATARES } from "@/lib/datos/avatares";
import { auditar, requerirMiembro } from "@/lib/datos/sesion";
import { contarPalabras, textoALineas } from "@/lib/lectura/texto";
import { ErrorVision, proveedorVision } from "@/lib/proveedores/vision-claude";
import type { TipoMimeMaterial } from "@/lib/proveedores/tipos";
import { erroresPorCampo } from "@/lib/validacion/auth";

/**
 * Server Actions del panel docente. Cada una valida la sesión y los datos;
 * la autorización fina (qué aula, qué alumno) la hace RLS en la base.
 */

export interface EstadoAccion {
  ok?: boolean;
  mensaje?: string;
  errores?: Record<string, string>;
}

const texto = (f: FormData, c: string) => {
  const v = f.get(c);
  return typeof v === "string" ? v : "";
};
const uuid = z.uuid();
const grado = z.coerce.number().int().min(1, "Elegí el grado.").max(3, "Elegí el grado.");

// ---------------------------------------------------------------- aulas

const esquemaAula = z.object({
  nombre: z.string().trim().min(1, "Poné un nombre, por ejemplo “1º A”.").max(60),
  grado,
});

export async function crearAula(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  const { supabase } = await requerirMiembro();
  const datos = esquemaAula.safeParse({ nombre: texto(f, "nombre"), grado: texto(f, "grado") });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };
  const { data, error } = await supabase.rpc("crear_aula", {
    p_nombre: datos.data.nombre,
    p_grado: datos.data.grado,
  });
  if (error || !data) return { mensaje: "No pudimos crear el aula. Probá de nuevo." };
  redirect(`/docente/aulas/${data as string}`);
}

// ---------------------------------------------------------------- alumnos

const esquemaAlumno = z.object({
  aulaId: uuid,
  apodo: z
    .string()
    .trim()
    .min(1, "Escribí el apodo.")
    .max(20, "Hasta 20 letras.")
    .refine((a) => !/\s\S+\s\S+/.test(a), "Solo el apodo o el nombre de pila, sin apellido."),
  grado,
  avatar: z.enum(LISTA_AVATARES, { error: "Elegí un animalito." }),
  consentimiento: z.literal("si", { error: "Hace falta la hoja de consentimiento firmada por la familia." }),
});

export async function crearAlumno(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  const { supabase, miembro } = await requerirMiembro();
  const datos = esquemaAlumno.safeParse({
    aulaId: texto(f, "aulaId"),
    apodo: texto(f, "apodo"),
    grado: texto(f, "grado"),
    avatar: texto(f, "avatar"),
    consentimiento: texto(f, "consentimiento"),
  });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };

  const { error } = await supabase.from("alumnos").insert({
    organizacion_id: miembro.organizacion.id,
    aula_id: datos.data.aulaId,
    apodo: datos.data.apodo,
    grado: datos.data.grado,
    avatar: datos.data.avatar,
    consentimiento_version: miembro.organizacion.consentimiento_version,
    consentimiento_fecha: new Date().toISOString(),
  });
  if (error) return { mensaje: "No pudimos agregar al alumno. Revisá que el aula sea tuya." };
  revalidatePath(`/docente/aulas/${datos.data.aulaId}`);
  return { ok: true, mensaje: `Listo, ${datos.data.apodo} ya está en el aula.` };
}

export async function cambiarActivoAlumno(f: FormData): Promise<void> {
  const { supabase } = await requerirMiembro();
  const id = uuid.parse(texto(f, "alumnoId"));
  const activo = texto(f, "activo") === "si";
  await supabase.from("alumnos").update({ activo }).eq("id", id);
  revalidatePath("/docente", "layout");
}

export async function borrarAlumno(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  const { supabase } = await requerirMiembro();
  const id = uuid.safeParse(texto(f, "alumnoId"));
  if (!id.success) return { mensaje: "Alumno inválido." };
  if (texto(f, "confirmar").trim().toLowerCase() !== "borrar") {
    return { errores: { confirmar: "Escribí BORRAR para confirmar." } };
  }
  const { data: alumno } = await supabase.from("alumnos").select("aula_id").eq("id", id.data).maybeSingle();
  const { error, count } = await supabase.from("alumnos").delete({ count: "exact" }).eq("id", id.data);
  if (error || !count || !alumno) return { mensaje: "No pudimos borrar los datos." };
  await auditar("borrar_alumno", id.data);
  redirect(`/docente/aulas/${alumno.aula_id as string}`);
}

// ---------------------------------------------------------------- textos

const esquemaNivel = z.coerce.number().int().min(1).max(3);

/** Arma el registro de material + texto (sin aprobar) y lleva a la revisión. */
async function guardarBorrador(
  tipo: "foto" | "pdf" | "texto",
  titulo: string,
  lineas: { numero: number; texto: string; dudosas?: string[] }[],
  nivel: number,
): Promise<EstadoAccion> {
  const { supabase, miembro } = await requerirMiembro();
  const cantidad = contarPalabras(lineas);
  if (cantidad === 0) return { mensaje: "No encontramos palabras para leer en ese material." };
  if (cantidad > 1000) return { mensaje: "El texto es muy largo: el máximo son 1000 palabras." };

  const { data: material, error: e1 } = await supabase
    .from("materiales")
    .insert({ organizacion_id: miembro.organizacion.id, creado_por: miembro.id, tipo, estado: "en_revision" })
    .select("id")
    .single();
  if (e1 || !material) return { mensaje: "No pudimos guardar el material. Probá de nuevo." };

  const { data: textoNuevo, error: e2 } = await supabase
    .from("textos")
    .insert({
      organizacion_id: miembro.organizacion.id,
      material_id: material.id,
      titulo: titulo.slice(0, 120),
      contenido: lineas,
      cantidad_palabras: cantidad,
      nivel,
      creado_por: miembro.id,
    })
    .select("id")
    .single();
  if (e2 || !textoNuevo) return { mensaje: "No pudimos guardar el texto. Probá de nuevo." };
  redirect(`/docente/textos/${textoNuevo.id as string}`);
}

const TIPOS_ACEPTADOS: TipoMimeMaterial[] = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAXIMO_BYTES = 9 * 1024 * 1024;

export async function crearTextoDesdeArchivo(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  await requerirMiembro();
  const archivo = f.get("archivo");
  const nivel = esquemaNivel.safeParse(texto(f, "nivel"));
  if (!nivel.success) return { errores: { nivel: "Elegí el nivel." } };
  if (!(archivo instanceof File) || archivo.size === 0)
    return { errores: { archivo: "Elegí una foto o un PDF." } };
  if (!TIPOS_ACEPTADOS.includes(archivo.type as TipoMimeMaterial)) {
    return { errores: { archivo: "Usá una foto (JPG, PNG o WebP) o un PDF." } };
  }
  if (archivo.size > MAXIMO_BYTES) return { errores: { archivo: "El archivo pesa más de 9 MB." } };

  const vision = proveedorVision();
  if (!vision) {
    return {
      mensaje:
        "La lectura de fotos y PDF todavía no está configurada en este servidor (falta ANTHROPIC_API_KEY). Mientras tanto, podés pegar el texto.",
    };
  }

  // El archivo se procesa en memoria y NO se guarda: solo queda el texto que el docente aprueba.
  let resultado;
  try {
    resultado = await vision.extraerTexto({
      datos: new Uint8Array(await archivo.arrayBuffer()),
      tipoMime: archivo.type as TipoMimeMaterial,
    });
  } catch (e) {
    const motivo = e instanceof ErrorVision ? e.motivo : "error";
    console.error("Falló la lectura del material", motivo);
    return {
      mensaje:
        motivo === "muy_largo"
          ? "El material es demasiado largo. Probá con una sola página."
          : "No pudimos leer el material. Probá con una foto más derecha y con buena luz, o pegá el texto.",
    };
  }
  if (!resultado.lineas.length) {
    return { mensaje: "No encontramos texto para leer. Probá con otra foto o pegá el texto." };
  }
  const titulo = resultado.titulo || resultado.lineas[0]!.texto.split(" ").slice(0, 6).join(" ");
  return guardarBorrador(
    archivo.type === "application/pdf" ? "pdf" : "foto",
    titulo,
    resultado.lineas,
    nivel.data,
  );
}

const esquemaTextoEscrito = z.object({
  titulo: z.string().trim().min(1, "Poné un título.").max(120),
  contenido: z.string().trim().min(1, "Escribí o pegá el texto.").max(12000, "El texto es muy largo."),
  nivel: esquemaNivel,
});

export async function crearTextoEscrito(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  await requerirMiembro();
  const datos = esquemaTextoEscrito.safeParse({
    titulo: texto(f, "titulo"),
    contenido: texto(f, "contenido"),
    nivel: texto(f, "nivel"),
  });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };
  return guardarBorrador("texto", datos.data.titulo, textoALineas(datos.data.contenido), datos.data.nivel);
}

const esquemaRevision = esquemaTextoEscrito.extend({ textoId: uuid, aprobar: z.enum(["si", "no"]) });

/** Guarda la revisión del docente y, si corresponde, aprueba el texto. */
export async function revisarTexto(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  const { supabase, miembro } = await requerirMiembro();
  const datos = esquemaRevision.safeParse({
    textoId: texto(f, "textoId"),
    titulo: texto(f, "titulo"),
    contenido: texto(f, "contenido"),
    nivel: texto(f, "nivel"),
    aprobar: texto(f, "aprobar") || "no",
  });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };

  const lineas = textoALineas(datos.data.contenido);
  const cantidad = contarPalabras(lineas);
  if (cantidad === 0 || cantidad > 1000)
    return { errores: { contenido: "El texto tiene que tener entre 1 y 1000 palabras." } };

  const aprobar = datos.data.aprobar === "si";
  const { data: actualizado, error } = await supabase
    .from("textos")
    .update({
      titulo: datos.data.titulo,
      contenido: lineas,
      cantidad_palabras: cantidad,
      nivel: datos.data.nivel,
      ...(aprobar ? { aprobado_por: miembro.id, aprobado_en: new Date().toISOString() } : {}),
    })
    .eq("id", datos.data.textoId)
    .is("aprobado_en", null) // un texto aprobado ya no se edita (las lecturas apuntan a sus palabras)
    .select("material_id")
    .maybeSingle();
  if (error || !actualizado) return { mensaje: "No pudimos guardar. Puede que el texto ya esté aprobado." };
  if (aprobar && actualizado.material_id) {
    await supabase.from("materiales").update({ estado: "aprobado" }).eq("id", actualizado.material_id);
  }
  revalidatePath("/docente/textos", "layout");
  return {
    ok: true,
    mensaje: aprobar ? "¡Texto aprobado! Ya lo podés asignar a un aula." : "Cambios guardados.",
  };
}

export async function borrarTexto(f: FormData): Promise<void> {
  const { supabase } = await requerirMiembro();
  const id = uuid.parse(texto(f, "textoId"));
  await supabase.from("textos").delete().eq("id", id);
  revalidatePath("/docente/textos");
  redirect("/docente/textos");
}

// ---------------------------------------------------------------- asignaciones

const fecha = z.union([z.literal(""), z.iso.date("Fecha inválida.")]);
const esquemaAsignacion = z
  .object({ aulaId: uuid, textoId: z.uuid("Elegí una lectura."), desde: fecha, hasta: fecha })
  .refine((d) => !d.desde || !d.hasta || d.hasta >= d.desde, {
    path: ["hasta"],
    message: "La fecha de fin tiene que ser después del inicio.",
  });

export async function asignarTexto(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  const { supabase, miembro } = await requerirMiembro();
  const datos = esquemaAsignacion.safeParse({
    aulaId: texto(f, "aulaId"),
    textoId: texto(f, "textoId"),
    desde: texto(f, "desde"),
    hasta: texto(f, "hasta"),
  });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };
  const { error } = await supabase.from("asignaciones").insert({
    aula_id: datos.data.aulaId,
    texto_id: datos.data.textoId,
    ...(datos.data.desde ? { desde: datos.data.desde } : {}),
    hasta: datos.data.hasta || null,
    creado_por: miembro.id,
  });
  if (error) return { mensaje: "No pudimos asignar la lectura. Revisá que el texto esté aprobado." };
  revalidatePath("/docente", "layout");
  return { ok: true, mensaje: "Lectura asignada." };
}

export async function quitarAsignacion(f: FormData): Promise<void> {
  const { supabase } = await requerirMiembro();
  const id = uuid.parse(texto(f, "asignacionId"));
  await supabase.from("asignaciones").delete().eq("id", id);
  revalidatePath("/docente", "layout");
}

// ---------------------------------------------------------------- revisión de lecturas

const esquemaCorreccion = z.object({
  palabraId: uuid,
  estado: z.enum(["leida", "mal_leida", "salteada", "repetida", "autocorregida"]),
});

export async function corregirPalabra(palabraId: string, estado: string): Promise<EstadoAccion> {
  const { supabase } = await requerirMiembro();
  const datos = esquemaCorreccion.safeParse({ palabraId, estado });
  if (!datos.success) return { mensaje: "Corrección inválida." };
  const { error } = await supabase.rpc("corregir_palabra", {
    p_palabra_id: datos.data.palabraId,
    p_estado: datos.data.estado,
  });
  if (error) return { mensaje: "No pudimos guardar la corrección." };
  await auditar("corregir_lectura", datos.data.palabraId);
  revalidatePath("/docente", "layout");
  return { ok: true };
}

// ---------------------------------------------------------------- organización (admin)

const esquemaOrganizacion = z.object({
  nombre: z.string().trim().min(2, "Escribí el nombre.").max(80),
  consentimiento: z.string().trim().min(1, "Escribí la versión.").max(20),
});

export async function guardarOrganizacion(_p: EstadoAccion, f: FormData): Promise<EstadoAccion> {
  const { supabase, miembro } = await requerirMiembro();
  if (miembro.rol !== "admin") return { mensaje: "Solo quien administra puede cambiar esto." };
  const datos = esquemaOrganizacion.safeParse({
    nombre: texto(f, "nombre"),
    consentimiento: texto(f, "consentimiento"),
  });
  if (!datos.success) return { errores: erroresPorCampo(datos.error) };
  const { error } = await supabase
    .from("organizaciones")
    .update({ nombre: datos.data.nombre, consentimiento_version: datos.data.consentimiento })
    .eq("id", miembro.organizacion.id);
  if (error) return { mensaje: "No pudimos guardar." };
  revalidatePath("/docente", "layout");
  return { ok: true, mensaje: "Guardado." };
}

export async function regenerarCodigo(): Promise<void> {
  const { supabase, miembro } = await requerirMiembro();
  if (miembro.rol !== "admin") return;
  await supabase.rpc("regenerar_codigo_invitacion");
  revalidatePath("/docente/organizacion");
}

export async function asignarDocente(f: FormData): Promise<void> {
  const { supabase, miembro } = await requerirMiembro();
  if (miembro.rol !== "admin") return;
  const aulaId = uuid.parse(texto(f, "aulaId"));
  const docenteId = uuid.parse(texto(f, "docenteId"));
  if (texto(f, "quitar") === "si") {
    await supabase.from("aulas_docentes").delete().eq("aula_id", aulaId).eq("miembro_id", docenteId);
  } else {
    await supabase.from("aulas_docentes").insert({ aula_id: aulaId, miembro_id: docenteId });
  }
  revalidatePath("/docente/organizacion");
}
