"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

const PRIORIDAD = z.literal("URGENTE");
const NOMBRE_PLAZO: Record<string, string> = { URGENTE: "Urgente", RECURRENTE: "Recurrente", NO_RECURRENTE: "No recurrente", PROYECTO_INVERSION: "Proyecto / inversión" };

export async function guardarPlazos(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const supabase = await crearClienteServidor();
  for (const p of ["URGENTE", "RECURRENTE", "NO_RECURRENTE", "PROYECTO_INVERSION"]) {
    const dias = z.coerce.number().int("Use días enteros").min(1, "Mínimo 1 día").max(180, "Máximo 180 días").safeParse(formData.get(`dias_${p}`));
    if (!dias.success) return { mensaje: `${NOMBRE_PLAZO[p]}: ${dias.error.issues[0].message}` };
    const { error } = await supabase.from("plazos_compra").update({ dias_habiles: dias.data }).eq("prioridad", p);
    if (error) return { mensaje: mensajeError(error) };
  }
  revalidatePath("/compras/prioridades");
  return { ok: true, mensaje: "Tiempos de compra guardados. Se aplican a las solicitudes que se envíen desde ahora." };
}

export async function guardarCriterioPrioridad(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({
    prioridad: PRIORIDAD,
    nombre: z.string().trim().min(3, "Escriba el criterio").max(150),
    descripcion: z.string().trim().max(500).transform((v) => (v ? v : null)),
  }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("criterios_prioridad").insert(datos.data);
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/compras/prioridades");
  return { ok: true, mensaje: "Criterio agregado." };
}

export async function cambiarCriterioPrioridad(formData: FormData) {
  await exigirRol(["JEFATURA"]);
  const datos = z.object({ id: z.uuid(), activo: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from("criterios_prioridad").update({ activo: datos.data.activo === "true" }).eq("id", datos.data.id);
  revalidatePath("/compras/prioridades");
}
