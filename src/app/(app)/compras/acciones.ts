"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

export async function asignarComprador(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({ id: z.uuid(), comprador_id: z.uuid("Seleccione un comprador") }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("solicitud_asignar", { p_id: datos.data.id, p_comprador: datos.data.comprador_id });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/solicitudes/${datos.data.id}`);
  revalidatePath("/compras");
  return { ok: true, mensaje: "Analista de compras asignado. Se le notificó." };
}

export async function verificarAprobacion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({ id: z.uuid(), confirmo: z.literal("si", "Confirme que revisó el documento") }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("solicitud_verificar_aprobacion", { p_id: datos.data.id });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/solicitudes/${datos.data.id}`);
  revalidatePath("/compras");
  return { ok: true, mensaje: "Aprobación verificada. Si el analista ya la aprobó, pasa a gestión de compra; si no, el analista puede continuar con la revisión." };
}

const opcional = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const esquemaCotizacion = z.object({
  solicitud_id: z.uuid(),
  proveedor_id: z.uuid("Seleccione un proveedor"),
  numero_proveedor: opcional(60),
  fecha: z.iso.date("Indique la fecha de la cotización"),
  validez_hasta: z.union([z.literal("").transform(() => null), z.iso.date()]),
  monto: z.coerce.number().positive("El monto debe ser mayor que cero").max(1e11),
  plazo_entrega_dias: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(0).max(3650)]),
  condiciones_pago: opcional(200),
  observaciones: opcional(2000),
  precio_inicial: z.union([z.literal("").transform(() => null), z.coerce.number().positive("El precio inicial debe ser mayor que cero").max(1e11)]),
  garantia: opcional(300),
  especificaciones: opcional(2000),
  exclusiones: opcional(1000),
});

export async function guardarCotizacion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const datos = esquemaCotizacion.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  if (datos.data.validez_hasta && datos.data.validez_hasta < datos.data.fecha) return { mensaje: "La validez no puede ser anterior a la fecha." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("cotizaciones").insert(datos.data);
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/solicitudes/${datos.data.solicitud_id}`);
  return { ok: true, mensaje: "Cotización registrada. Puede adjuntar el documento del proveedor." };
}

export async function descartarCotizacion(formData: FormData) {
  await exigirRol(["COMPRADOR"]);
  const datos = z.object({ id: z.uuid(), solicitud_id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from("cotizaciones").update({ activo: false }).eq("id", datos.data.id);
  revalidatePath(`/solicitudes/${datos.data.solicitud_id}`);
}
