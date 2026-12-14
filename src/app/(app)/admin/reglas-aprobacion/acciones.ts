"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

const uuidOpcional = z.union([z.uuid(), z.literal("").transform(() => null)]);
const montoOpcional = z.union([z.literal("").transform(() => null), z.coerce.number().min(0)]);

const esquema = z
  .object({
    nombre: z.string().trim().min(3, "Nombre requerido").max(120),
    area_id: uuidOpcional,
    categoria_id: uuidOpcional,
    monto_desde: z.coerce.number().min(0, "Monto no válido"),
    monto_hasta: montoOpcional,
    nivel: z.coerce.number().int().min(1).max(5),
    tipo_aprobador: z.enum(["APROBADOR_AREA", "JEFATURA", "USUARIO"]),
    aprobador_id: uuidOpcional,
  })
  .refine((d) => d.monto_hasta === null || d.monto_hasta > d.monto_desde, { message: "El monto hasta debe ser mayor que el monto desde" })
  .refine((d) => (d.tipo_aprobador === "USUARIO") === (d.aprobador_id !== null), { message: "Elija la persona aprobadora solo si el tipo es 'Persona específica'" });

export async function crearRegla(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["ADMIN"]);
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("reglas_aprobacion").insert(datos.data);
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath("/admin/reglas-aprobacion");
  return { ok: true, mensaje: "Regla creada." };
}

export async function cambiarEstadoRegla(formData: FormData) {
  await exigirRol(["ADMIN"]);
  const datos = z.object({ id: z.uuid(), activo: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from("reglas_aprobacion").update({ activo: datos.data.activo === "true" }).eq("id", datos.data.id);
  revalidatePath("/admin/reglas-aprobacion");
}

/** Quién aprueba las solicitudes nuevas: el Analista de Compras o los aprobadores por reglas. */
export async function cambiarFlujo(formData: FormData) {
  await exigirRol(["ADMIN"]);
  const datos = z.object({ por_analista: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from("configuracion_flujo").update({ aprobacion_por_analista: datos.data.por_analista === "true" }).eq("id", 1);
  revalidatePath("/admin/reglas-aprobacion");
}
