"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";
import { hoyEcuador } from "@/lib/solicitudes";
import { CAMPOS_FICHA } from "@/lib/ficha";
import { errorDeTextos, textosFormulario } from "@/lib/asistente/calidad";

const esquemaLinea = z.object({
  descripcion: z.string().trim().min(2, "Describa cada línea").max(500),
  cantidad: z.coerce.number().positive("La cantidad debe ser mayor que cero").max(1e9),
  unidad: z.string().trim().min(1).max(20),
  precio_estimado: z.coerce.number().min(0, "El precio no puede ser negativo").max(1e11),
});

const opcional = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const marca = z.string().optional().transform((v) => v === "1");

const esquemaSolicitud = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  titulo: z.string().trim().min(3, "El título debe tener al menos 3 caracteres").max(150),
  descripcion: z.string().trim().min(3, "Describa la necesidad").max(4000),
  centro_costo_id: z.uuid("Seleccione un centro de costo"),
  categoria_id: z.uuid("Seleccione una categoría"),
  fecha_requerida: z.iso.date("Indique la fecha requerida"),
  alcance: opcional(3000),
  especificaciones: opcional(4000),
  criterios_aceptacion: opcional(2000),
  lugar_entrega: opcional(300),
  marca_referencia: opcional(300),
  acepta_equivalentes: marca,
  garantia_requerida: opcional(300),
  requiere_instalacion: marca,
  requiere_capacitacion: marca,
  normas_requisitos: opcional(1000),
  contacto_tecnico: opcional(200),
  // Un solo selector: Recurrente, No recurrente, Proyecto / inversión o Urgente (se guarda como prioridad + tipo de compra)
  tipo_compra: z.union([z.literal("").transform(() => null), z.enum(["RECURRENTE", "NO_RECURRENTE", "PROYECTO_INVERSION", "URGENTE"])]).optional().transform((v) => v ?? null),
  criterio_prioridad_id: z.union([z.literal("").transform(() => null), z.uuid()]).optional().transform((v) => v ?? null),
  justificacion_urgencia: opcional(2000),
  impacto_no_compra: opcional(1000),
  lineas: z
    .string()
    .transform((t, ctx) => {
      try {
        return JSON.parse(t);
      } catch {
        ctx.addIssue({ code: "custom", message: "Líneas no válidas" });
        return z.NEVER;
      }
    })
    .pipe(z.array(esquemaLinea).min(1, "Agregue al menos una línea").max(100, "Máximo 100 líneas")),
  enviar: z.string().optional(),
}).transform(({ tipo_compra, ...resto }) => ({
  ...resto,
  prioridad: tipo_compra === "URGENTE" ? "URGENTE" : "NORMAL",
  tipo_compra: tipo_compra === "URGENTE" ? null : tipo_compra,
}));

/** Guarda un borrador (nuevo o existente) y, si se pide, lo envía a aprobación. */
export async function guardarSolicitud(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirSesion();
  const datos = esquemaSolicitud.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const { id, lineas, enviar, ...cabecera } = datos.data;
  const supabase = await crearClienteServidor();

  let solicitudId = id;
  if (solicitudId) {
    const { data, error } = await supabase.from("solicitudes").update(cabecera).eq("id", solicitudId).select("id");
    if (error) return { mensaje: mensajeError(error) };
    if (!data?.length) return { mensaje: "Solo se pueden editar sus solicitudes en borrador." };
    const { error: errorBorrado } = await supabase.from("solicitud_lineas").delete().eq("solicitud_id", solicitudId);
    if (errorBorrado) return { mensaje: mensajeError(errorBorrado) };
  } else {
    const { data, error } = await supabase.from("solicitudes").insert(cabecera).select("id").single();
    if (error) return { mensaje: mensajeError(error) };
    solicitudId = data.id as string;
  }

  const { error: errorLineas } = await supabase
    .from("solicitud_lineas")
    .insert(lineas.map((l, i) => ({ ...l, solicitud_id: solicitudId, orden: i + 1 })));
  if (errorLineas) return { mensaje: mensajeError(errorLineas) };

  if (enviar === "1") {
    // No se envían textos ilegibles, evasivos o con la guía sin completar (el borrador sí queda guardado)
    const textos = errorDeTextos(textosFormulario(cabecera));
    if (textos) {
      revalidatePath("/solicitudes");
      redirect(`/solicitudes/${solicitudId}?aviso=${encodeURIComponent(textos)}`);
    }
    const { error } = await supabase.rpc("solicitud_enviar", { p_id: solicitudId });
    if (error) {
      revalidatePath("/solicitudes");
      redirect(`/solicitudes/${solicitudId}?aviso=${encodeURIComponent(mensajeError(error))}`);
    }
  }
  revalidatePath("/solicitudes");
  redirect(`/solicitudes/${solicitudId}`);
}

const id = z.uuid();

export async function enviarSolicitud(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirSesion();
  const sid = id.safeParse(formData.get("id"));
  if (!sid.success) return { mensaje: "Solicitud no válida." };
  const supabase = await crearClienteServidor();
  const { data: actual } = await supabase.from("solicitudes")
    .select("titulo, descripcion, especificaciones, alcance, criterios_aceptacion, justificacion_urgencia, impacto_no_compra, necesidad_tipo, origen")
    .eq("id", sid.data).maybeSingle();
  if (actual) {
    const textos = errorDeTextos(textosFormulario(actual), actual.origen === "ASISTENTE" ? (actual.necesidad_tipo ?? "") : "");
    if (textos) return { mensaje: textos };
  }
  const { data, error } = await supabase.rpc("solicitud_enviar", { p_id: sid.data });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/solicitudes/${sid.data}`);
  return { ok: true, mensaje: `Solicitud ${data} enviada a aprobación.` };
}

export async function decidirSolicitud(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirSesion();
  const datos = z
    .object({ id, decision: z.enum(["APROBAR", "RECHAZAR", "DEVOLVER"]), comentario: z.string().max(2000).optional() })
    .safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Solicitud no válida." };
  if (datos.data.decision !== "APROBAR" && !datos.data.comentario?.trim()) return { mensaje: "Indique el motivo." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("solicitud_decidir", {
    p_id: datos.data.id,
    p_decision: datos.data.decision,
    p_comentario: datos.data.comentario ?? null,
  });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/solicitudes/${datos.data.id}`);
  revalidatePath("/aprobaciones");
  // La ficha muestra un aviso fijo según la decisión (el panel de decisión ya no aparece tras decidir).
  redirect(`/solicitudes/${datos.data.id}?hecho=${datos.data.decision}`);
}

export async function anularSolicitud(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirSesion();
  const datos = z.object({ id, motivo: z.string().trim().min(3, "Indique el motivo").max(2000) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("solicitud_anular", { p_id: datos.data.id, p_motivo: datos.data.motivo });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/solicitudes/${datos.data.id}`);
  return { ok: true, mensaje: "Solicitud anulada." };
}

/** Crea un borrador nuevo copiando una solicitud propia anulada o rechazada (la original no cambia). */
/** Respuestas del asistente para un duplicado: sin el id original y con la fecha y la urgencia por revisar. */
function duplicarRespuestas(r: unknown, hoy: string) {
  const v = (r ?? {}) as { estado?: Record<string, unknown> };
  const estado = { ...(v.estado ?? {}), paso: 2, correos_informar: [] as string[] } as Record<string, unknown>;
  delete estado.id;
  if (typeof estado.fecha_requerida === "string" && estado.fecha_requerida < hoy) estado.fecha_requerida = "";
  return { ...v, estado };
}

export async function duplicarSolicitud(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const sesion = await exigirSesion();
  const sid = id.safeParse(formData.get("id"));
  if (!sid.success) return { mensaje: "Solicitud no válida." };
  const supabase = await crearClienteServidor();
  const { data: original } = await supabase
    .from("solicitudes")
    .select(`solicitante_id, estado, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad, origen, respuestas_asistente, ${CAMPOS_FICHA}`)
    .eq("id", sid.data)
    .maybeSingle();
  if (!original || original.solicitante_id !== sesion.usuarioId || !["ANULADA", "RECHAZADA"].includes(original.estado)) {
    return { mensaje: "Solo puede duplicar sus solicitudes anuladas o rechazadas." };
  }
  const { data: lineas, error: errorLectura } = await supabase
    .from("solicitud_lineas")
    .select("orden, descripcion, cantidad, unidad, precio_estimado")
    .eq("solicitud_id", sid.data)
    .order("orden");
  if (errorLectura) return { mensaje: mensajeError(errorLectura) };

  const hoy = hoyEcuador();
  const { data: nueva, error } = await supabase
    .from("solicitudes")
    .insert({
      ...Object.fromEntries(CAMPOS_FICHA.split(", ").map((k) => [k, (original as Record<string, unknown>)[k]])),
      centro_costo_id: original.centro_costo_id,
      categoria_id: original.categoria_id,
      titulo: original.titulo,
      descripcion: original.descripcion,
      prioridad: original.prioridad,
      fecha_requerida: original.fecha_requerida < hoy ? hoy : original.fecha_requerida,
      // Una solicitud del asistente se duplica como borrador del asistente (se retoma en la etapa 2)
      ...(original.origen === "ASISTENTE" && original.respuestas_asistente
        ? { origen: "ASISTENTE", asistente_paso: 2, respuestas_asistente: duplicarRespuestas(original.respuestas_asistente, hoy) }
        : {}),
    })
    .select("id")
    .single();
  if (error) return { mensaje: mensajeError(error) };
  if (lineas?.length) {
    const { error: errorLineas } = await supabase
      .from("solicitud_lineas")
      .insert(lineas.map((l) => ({ ...l, solicitud_id: nueva.id })));
    if (errorLineas) return { mensaje: mensajeError(errorLineas) };
  }
  revalidatePath("/solicitudes");
  redirect(`/solicitudes/${nueva.id}?hecho=DUPLICAR`);
}
