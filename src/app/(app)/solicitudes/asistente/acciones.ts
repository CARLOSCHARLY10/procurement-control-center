"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError } from "@/lib/formulario";
import { hoyEcuador } from "@/lib/solicitudes";
import { cabeceraDesde, lineasDesde, resumenRespuestas, revisar, type EstadoAsistente } from "@/lib/asistente/motor";

const txt = (max: number) => z.string().max(max).default("");
const esquema = z.object({
  id: z.guid().optional(),
  paso: z.number().int().min(1).max(7),
  necesidad_tipo: z.enum(["", "PRODUCTO", "SERVICIO", "RENOVACION", "ESTUDIO_MERCADO", "COMPARAR_OFERTAS", "PROYECTO", "OTRO"]),
  orientacion: z.record(z.string().max(40), z.string().max(40)).default({}),
  titulo: txt(150), problema: txt(2000), uso: txt(500), usuarios: txt(300), caracteristicas: txt(3000), ubicacion: txt(300),
  proveedor_conocido: txt(300), acepta_equivalentes: z.boolean(), criterios_aceptacion: txt(2000), justificacion: txt(2000),
  r: z.record(z.string().max(60), z.string().max(3000)).refine((o) => Object.keys(o).length <= 60, "Demasiadas respuestas"),
  items: z.array(z.object({ descripcion: txt(500), cantidad: txt(20), unidad: txt(20), precio: txt(20) })).min(1).max(50),
  categoria_id: z.union([z.literal(""), z.guid()]), centro_costo_id: z.union([z.literal(""), z.guid()]),
  tipo_compra: z.enum(["", "RECURRENTE", "NO_RECURRENTE", "PROYECTO_INVERSION"]), tipo_confirmado: z.boolean(),
  urgente: z.boolean(), criterio_prioridad_id: z.union([z.literal(""), z.guid()]),
  justificacion_urgencia: txt(2000), impacto_no_compra: txt(1000),
  fecha_requerida: z.union([z.literal(""), z.iso.date()]),
  planificacion_anual: z.enum(["", "SI", "NO", "NO_SEGURO"]),
  conocimiento_valor: z.enum(["", "CONOCIDO", "REFERENCIAL", "DESCONOCIDO", "EVALUACION"]),
  disponibilidad_presupuesto: z.enum(["", "CONFIRMADA", "NO", "PENDIENTE", "NO_EVALUADA"]),
  modalidad_valor: z.enum(["TOTAL", "MENSUAL"]), monto: txt(20), meses: txt(5),
  partida_presupuestaria: txt(120), referencia_monto: txt(500), parte_de_mayor: z.enum(["", "SI", "NO"]), valor_total_necesidad: txt(20),
  apoyo_compras: z.array(z.string().max(40)).max(9), apoyo_confirmado: z.boolean(),
  estudio_mercado: z.boolean(), sin_intencion_compra: z.boolean(),
  pendientes: z.array(z.string().max(40)).max(10), descripcion_editada: z.string().max(4000).nullable(),
});

type Resultado = { id?: string; codigo?: string; error?: string };

async function guardar(estado: EstadoAsistente): Promise<Resultado> {
  const v = esquema.safeParse(estado);
  if (!v.success) return { error: "Algunos datos no son válidos: " + v.error.issues[0].message };
  const e = v.data as EstadoAsistente;
  if (e.titulo.trim().length < 3) return { error: "Indica en pocas palabras qué necesitas (mínimo 3 caracteres) para guardar el borrador." };
  const { id, ...guardable } = e;
  const cabecera = { ...cabeceraDesde(e), respuestas_asistente: { version: 1, estado: guardable, resumen: resumenRespuestas(e) } };
  const supabase = await crearClienteServidor();

  let solicitudId = id;
  if (solicitudId) {
    const cambios: Partial<typeof cabecera> = { ...cabecera };
    delete cambios.origen; // el origen se fija al crear
    const { data, error } = await supabase.from("solicitudes").update(cambios).eq("id", solicitudId).select("id");
    if (error) return { error: mensajeError(error) };
    if (!data?.length) return { error: "Solo se pueden editar sus solicitudes en borrador." };
    const { error: errorBorrado } = await supabase.from("solicitud_lineas").delete().eq("solicitud_id", solicitudId);
    if (errorBorrado) return { error: mensajeError(errorBorrado) };
  } else {
    const { data, error } = await supabase.from("solicitudes").insert(cabecera).select("id").single();
    if (error) return { error: mensajeError(error) };
    solicitudId = data.id as string;
  }
  const { error: errorLineas } = await supabase
    .from("solicitud_lineas")
    .insert(lineasDesde(e).map((l, i) => ({ ...l, solicitud_id: solicitudId, orden: i + 1 })));
  if (errorLineas) return { id: solicitudId, error: mensajeError(errorLineas) };
  return { id: solicitudId };
}

/** Guarda el borrador del asistente (se llama en cada cambio de etapa). */
export async function guardarAsistente(estado: EstadoAsistente): Promise<Resultado> {
  await exigirSesion();
  // Sin revalidar: refrescar la página reiniciaría el asistente mientras se usa
  return guardar(estado);
}

/** Guarda y envía a aprobación. Si la base de datos rechaza el envío, el borrador queda guardado. */
export async function enviarAsistente(estado: EstadoAsistente): Promise<Resultado> {
  await exigirSesion();
  const r = await guardar({ ...estado, paso: 7 });
  if (r.error || !r.id) return r;
  // Misma revisión que ve el solicitante: no se envía con datos obligatorios incompletos o poco claros
  // (los marcados como «No lo sé todavía» y el presupuesto desconocido sí se aceptan)
  const faltas = revisar(estado, hoyEcuador()).filter((h) => h.tipo === "falta");
  if (faltas.length) return { id: r.id, error: `Completa antes de enviar: ${faltas.map((h) => h.texto).join(" · ")}` };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("solicitud_enviar", { p_id: r.id });
  revalidatePath("/solicitudes");
  if (error) return { id: r.id, error: mensajeError(error) };
  return { id: r.id, codigo: data as string };
}

export type AdjuntoAsistente = { id: string; nombre_archivo: string; tipo_mime: string; tamano_bytes: number; descripcion: string | null; tipo_documento: string | null; subido_en: string };

/** Adjuntos cargados del borrador. */
export async function adjuntosDelBorrador(id: string): Promise<AdjuntoAsistente[]> {
  await exigirSesion();
  if (!z.guid().safeParse(id).success) return [];
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("adjuntos")
    .select("id, nombre_archivo, tipo_mime, tamano_bytes, descripcion, tipo_documento, subido_en")
    .eq("entidad", "SOLICITUD").eq("registro_id", id).eq("activo", true).order("subido_en");
  return (data ?? []) as AdjuntoAsistente[];
}
