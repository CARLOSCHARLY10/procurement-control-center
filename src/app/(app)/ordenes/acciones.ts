"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

const opcional = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const uuidOpcional = z.union([z.literal("").transform(() => null), z.uuid()]);

const esquemaLinea = z.object({
  solicitud_linea_id: z.union([z.literal("").transform(() => null), z.null(), z.uuid()]).optional().transform((v) => v ?? null),
  descripcion: z.string().trim().min(2, "Describa cada línea").max(500),
  cantidad: z.coerce.number().positive("La cantidad debe ser mayor que cero").max(1e9),
  unidad: z.string().trim().min(1).max(20),
  precio_unitario: z.coerce.number().min(0, "El precio no puede ser negativo").max(1e11),
});

const esquemaOC = z.object({
  id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
  solicitud_id: z.uuid(),
  proveedor_id: z.uuid("Seleccione un proveedor"),
  cotizacion_id: uuidOpcional,
  fecha_entrega: z.union([z.literal("").transform(() => null), z.iso.date()]),
  lugar_entrega: opcional(300),
  condiciones_pago: opcional(200),
  observaciones: opcional(2000),
  lineas: z
    .string()
    .transform((t, ctx) => {
      try { return JSON.parse(t); } catch { ctx.addIssue({ code: "custom", message: "Líneas no válidas" }); return z.NEVER; }
    })
    .pipe(z.array(esquemaLinea).min(1, "Agregue al menos una línea").max(200, "Máximo 200 líneas")),
  emitir: z.string().optional(),
});

/** Guarda una OC en borrador (nueva o existente) y, si se pide, la emite. */
export async function guardarOC(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const datos = esquemaOC.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const { id, lineas, emitir, solicitud_id, ...cabecera } = datos.data;
  const supabase = await crearClienteServidor();

  let ocId = id;
  if (ocId) {
    const { data, error } = await supabase.from("ordenes_compra").update(cabecera).eq("id", ocId).select("id");
    if (error) return { mensaje: mensajeError(error) };
    if (!data?.length) return { mensaje: "Solo se pueden editar sus órdenes en borrador." };
    const { error: errorBorrado } = await supabase.from("oc_lineas").delete().eq("oc_id", ocId);
    if (errorBorrado) return { mensaje: mensajeError(errorBorrado) };
  } else {
    const { data, error } = await supabase.from("ordenes_compra").insert({ ...cabecera, solicitud_id }).select("id").single();
    if (error) return { mensaje: mensajeError(error) };
    ocId = data.id as string;
  }
  const { error: errorLineas } = await supabase
    .from("oc_lineas")
    .insert(lineas.map((l, i) => ({ ...l, oc_id: ocId, orden: i + 1 })));
  if (errorLineas) return { mensaje: mensajeError(errorLineas) };

  revalidatePath(`/solicitudes/${solicitud_id}`);
  revalidatePath("/ordenes");
  if (emitir === "1") {
    const { data: estado, error } = await supabase.rpc("oc_emitir", { p_id: ocId });
    if (error) redirect(`/ordenes/${ocId}?aviso=${encodeURIComponent(mensajeError(error))}`);
    redirect(`/ordenes/${ocId}?hecho=${estado === "EN_APROBACION" ? "EN_APROBACION" : "EMITIDA"}`);
  }
  redirect(`/ordenes/${ocId}?hecho=GUARDADA`);
}

const id = z.uuid();

export async function emitirOC(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR"]);
  const oc = id.safeParse(formData.get("id"));
  if (!oc.success) return { mensaje: "Orden no válida." };
  const supabase = await crearClienteServidor();
  const { data: estado, error } = await supabase.rpc("oc_emitir", { p_id: oc.data });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/ordenes");
  redirect(`/ordenes/${oc.data}?hecho=${estado === "EN_APROBACION" ? "EN_APROBACION" : "EMITIDA"}`);
}

export async function decidirOC(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({ id, decision: z.enum(["APROBAR", "DEVOLVER"]), comentario: z.string().max(2000).optional() })
    .safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Solicitud no válida." };
  if (datos.data.decision === "DEVOLVER" && !datos.data.comentario?.trim()) return { mensaje: "Indique el motivo." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("oc_decidir", { p_id: datos.data.id, p_decision: datos.data.decision, p_comentario: datos.data.comentario ?? null });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/ordenes");
  redirect(`/ordenes/${datos.data.id}?hecho=${datos.data.decision === "APROBAR" ? "APROBADA" : "DEVUELTA"}`);
}

export async function anularOC(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR", "JEFATURA"]);
  const datos = z.object({ id, motivo: z.string().trim().min(3, "Indique el motivo").max(2000) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("oc_anular", { p_id: datos.data.id, p_motivo: datos.data.motivo });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/ordenes");
  redirect(`/ordenes/${datos.data.id}?hecho=ANULADA`);
}

const esquemaRecepcion = z.object({
  oc_id: id,
  fecha_recepcion: z.iso.date("Indique la fecha de recepción"),
  conforme: z.enum(["si", "no"]),
  observaciones: z.string().trim().max(2000).optional(),
  lineas: z
    .string()
    .transform((t, ctx) => {
      try { return JSON.parse(t); } catch { ctx.addIssue({ code: "custom", message: "Cantidades no válidas" }); return z.NEVER; }
    })
    .pipe(z.array(z.object({
      oc_linea_id: z.uuid(),
      cantidad: z.coerce.number().min(0, "Las cantidades no pueden ser negativas").max(1e9),
      observacion: z.string().trim().max(500).optional(),
    })).max(200)),
});

/** El área solicitante confirma lo recibido (total o parcial). */
export async function registrarRecepcion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["SOLICITANTE", "APROBADOR", "JEFATURA"]);
  const datos = esquemaRecepcion.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const lineas = datos.data.lineas.filter((l) => l.cantidad > 0);
  if (!lineas.length) return { mensaje: "Indique al menos una cantidad recibida." };
  const supabase = await crearClienteServidor();
  const { data: estado, error } = await supabase.rpc("oc_registrar_recepcion", {
    p_oc: datos.data.oc_id,
    p_fecha: datos.data.fecha_recepcion,
    p_conforme: datos.data.conforme === "si",
    p_observaciones: datos.data.observaciones ?? null,
    p_lineas: lineas,
  });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/recepciones");
  revalidatePath("/ordenes");
  redirect(`/ordenes/${datos.data.oc_id}?hecho=${estado === "RECIBIDA" ? "RECIBIDA" : "RECEPCION_PARCIAL"}`);
}

export async function registrarSeguimiento(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR", "JEFATURA"]);
  const datos = z.object({
    oc_id: id,
    tipo: z.enum(["CONFIRMADA_PROVEEDOR", "EN_TRANSITO", "RETRASO", "NOTA"]),
    comentario: z.string().trim().min(3, "Escriba un comentario").max(2000),
    fecha_entrega_nueva: z.union([z.literal("").transform(() => null), z.iso.date()]),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  if (datos.data.tipo === "RETRASO" && !datos.data.fecha_entrega_nueva) return { mensaje: "Indique la nueva fecha de entrega." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("oc_registrar_seguimiento", {
    p_oc: datos.data.oc_id, p_tipo: datos.data.tipo, p_comentario: datos.data.comentario, p_fecha_nueva: datos.data.fecha_entrega_nueva,
  });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/ordenes/${datos.data.oc_id}`);
  revalidatePath("/seguimiento");
  return { ok: true, mensaje: "Seguimiento registrado." };
}

export async function cerrarOC(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR", "JEFATURA"]);
  const datos = z.object({ id, comentario: z.string().trim().max(2000).optional() }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Solicitud no válida." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("oc_cerrar", { p_oc: datos.data.id, p_comentario: datos.data.comentario || null });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/ordenes");
  revalidatePath("/compras");
  // Si era la última OC y todo se recibió, la base de datos cerró también la solicitud
  const { data: oc } = await supabase.from("ordenes_compra").select("solicitud:solicitudes(estado)").eq("id", datos.data.id).maybeSingle();
  const cerroSolicitud = (oc?.solicitud as unknown as { estado: string } | null)?.estado === "CERRADA";
  redirect(`/ordenes/${datos.data.id}?hecho=${cerroSolicitud ? "CERRADA_CON_SOLICITUD" : "CERRADA"}`);
}

export async function cerrarSolicitud(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR", "JEFATURA"]);
  const datos = z.object({ id, comentario: z.string().trim().max(2000).optional() }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Solicitud no válida." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("solicitud_cerrar", { p_id: datos.data.id, p_comentario: datos.data.comentario || null });
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/compras");
  redirect(`/solicitudes/${datos.data.id}?hecho=CERRAR`);
}
