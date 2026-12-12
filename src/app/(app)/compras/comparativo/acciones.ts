"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

const texto = (max: number) => z.string().trim().max(max);
const montoOpcional = z.union([z.literal("").transform(() => null), z.coerce.number().positive("Los montos deben ser mayores que cero").max(1e11)]);

function refrescar(solicitudId?: string, ocId?: string) {
  if (solicitudId) {
    revalidatePath(`/compras/comparativo/${solicitudId}`);
    revalidatePath(`/solicitudes/${solicitudId}`);
  }
  if (ocId) revalidatePath(`/ordenes/${ocId}`);
  revalidatePath("/ahorros");
}

/** Validación técnica de una oferta por el área solicitante. */
export async function validarOferta(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["SOLICITANTE", "APROBADOR"]);
  const datos = z.object({
    id: z.uuid(), solicitud_id: z.uuid(),
    resultado: z.enum(["CUMPLE", "NO_CUMPLE"], "Elija si cumple o no"),
    comentario: texto(1000),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("cotizacion_validar", {
    p_id: datos.data.id, p_resultado: datos.data.resultado, p_comentario: datos.data.comentario,
  });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(datos.data.solicitud_id);
  return { ok: true, mensaje: "Validación registrada. Se avisó al comprador." };
}

/** Pesos de los criterios para la solicitud (deben sumar 100). */
export async function guardarPesos(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const solicitud = z.uuid().safeParse(formData.get("solicitud_id"));
  if (!solicitud.success) return { mensaje: "Solicitud no válida" };
  const pesos: Record<string, number> = {};
  for (const [clave, valor] of formData.entries()) {
    if (!clave.startsWith("peso_")) continue;
    const id = z.uuid().safeParse(clave.slice(5));
    const peso = z.coerce.number().int("Use números enteros").min(0).max(100, "Cada peso va de 0 a 100").safeParse(valor === "" ? 0 : valor);
    if (!id.success) return { mensaje: "Criterio no válido" };
    if (!peso.success) return { mensaje: peso.error.issues[0].message };
    if (peso.data > 0) pesos[id.data] = peso.data;
  }
  const total = Object.values(pesos).reduce((t, p) => t + p, 0);
  if (total !== 100) return { mensaje: `Los pesos deben sumar 100 (ahora suman ${total}).` };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("comparativo_guardar_pesos", { p_solicitud: solicitud.data, p_pesos: pesos });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(solicitud.data);
  return { ok: true, mensaje: "Pesos guardados." };
}

/** Puntajes manuales (0 a 10) por oferta y criterio. */
export async function guardarPuntajes(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const solicitud = z.uuid().safeParse(formData.get("solicitud_id"));
  if (!solicitud.success) return { mensaje: "Solicitud no válida" };
  const puntajes: { cotizacion_id: string; criterio_id: string; puntaje: string }[] = [];
  for (const [clave, valor] of formData.entries()) {
    const m = /^p_([0-9a-f-]{36})_([0-9a-f-]{36})$/.exec(clave);
    if (!m) continue;
    const v = String(valor).trim().replace(",", ".");
    if (v !== "" && !z.coerce.number().min(0).max(10).safeParse(v).success) return { mensaje: "Cada puntaje debe ser un número de 0 a 10." };
    puntajes.push({ cotizacion_id: m[1], criterio_id: m[2], puntaje: v });
  }
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("comparativo_guardar_puntajes", { p_solicitud: solicitud.data, p_puntajes: puntajes });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(solicitud.data);
  return { ok: true, mensaje: "Puntajes guardados. El ranking se actualizó." };
}

export async function adjudicar(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const datos = z.object({
    id: z.uuid(), solicitud_id: z.uuid(),
    justificacion: texto(2000).min(10, "Escriba la justificación (mínimo 10 caracteres)"),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("cotizacion_adjudicar", { p_id: datos.data.id, p_justificacion: datos.data.justificacion });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(datos.data.solicitud_id);
  return { ok: true, mensaje: "Oferta adjudicada. Ya puede crear la orden de compra con ella." };
}

export async function retirarAdjudicacion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const datos = z.object({
    id: z.uuid(), solicitud_id: z.uuid(),
    motivo: texto(500).min(5, "Indique el motivo"),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("cotizacion_retirar_adjudicacion", { p_id: datos.data.id, p_motivo: datos.data.motivo });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(datos.data.solicitud_id);
  return { ok: true, mensaje: "Adjudicación retirada." };
}

/** Registro o corrección del ahorro de una OC emitida (comprador de la OC). */
export async function registrarAhorro(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const datos = z.object({
    oc_id: z.uuid(),
    presupuesto: z.coerce.number("Indique el presupuesto").min(0, "El presupuesto no puede ser negativo").max(1e11),
    precio_inicial: z.coerce.number("Indique el precio inicial").positive("El precio inicial debe ser mayor que cero").max(1e11),
    precio_historico: montoOpcional,
    precio_referencia: montoOpcional,
    justificacion: texto(2000).min(10, "Explique cómo se obtuvo el ahorro (mínimo 10 caracteres)"),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("ahorro_registrar", {
    p_oc: datos.data.oc_id, p_presupuesto: datos.data.presupuesto, p_precio_inicial: datos.data.precio_inicial,
    p_precio_historico: datos.data.precio_historico, p_precio_referencia: datos.data.precio_referencia,
    p_justificacion: datos.data.justificacion,
  });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(undefined, datos.data.oc_id);
  return { ok: true, mensaje: "Ahorro registrado. La Jefatura lo validará; puede adjuntar la evidencia." };
}

export async function validarAhorro(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({
    id: z.uuid(), oc_id: z.uuid(),
    decision: z.enum(["VALIDAR", "RECHAZAR"]),
    comentario: texto(1000),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("ahorro_validar", {
    p_id: datos.data.id, p_aprobar: datos.data.decision === "VALIDAR", p_comentario: datos.data.comentario,
  });
  if (error) return { mensaje: mensajeError(error) };
  refrescar(undefined, datos.data.oc_id);
  return { ok: true, mensaje: datos.data.decision === "VALIDAR" ? "Ahorro validado." : "Ahorro rechazado; se avisó al comprador." };
}

/** Catálogo de criterios (Jefatura). */
export async function guardarCriterio(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({
    id: z.union([z.literal("").transform(() => undefined), z.uuid()]).optional(),
    nombre: texto(80).min(2, "Escriba el nombre del criterio"),
    descripcion: texto(300).transform((v) => (v === "" ? null : v)),
    peso_defecto: z.coerce.number().int("Use números enteros").min(0).max(100, "El peso va de 0 a 100"),
    orden: z.coerce.number().int().min(0).max(999).default(10),
    activo: z.string().optional().transform((v) => v !== "false"),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const { id, ...valores } = datos.data;
  const supabase = await crearClienteServidor();
  const { error } = id
    ? await supabase.from("criterios_evaluacion").update(valores).eq("id", id)
    : await supabase.from("criterios_evaluacion").insert({
        nombre: valores.nombre, descripcion: valores.descripcion, peso_defecto: valores.peso_defecto, orden: valores.orden, tipo: "MANUAL",
      });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/compras/criterios");
  return { ok: true, mensaje: id ? "Criterio actualizado." : "Criterio creado." };
}
