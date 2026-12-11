"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";
import { TIPOS_IDENTIFICACION, type TipoIdentificacion } from "@/lib/compras";

const opcional = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const esquema = z
  .object({
    id: z.uuid().optional().or(z.literal("").transform(() => undefined)),
    tipo_identificacion: z.enum(Object.keys(TIPOS_IDENTIFICACION) as [TipoIdentificacion, ...TipoIdentificacion[]]),
    identificacion: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{5,20}$/, "Identificación no válida"),
    razon_social: z.string().trim().min(2, "Indique la razón social").max(200),
    nombre_comercial: opcional(200),
    contacto: opcional(120),
    email: z.union([z.literal("").transform(() => null), z.email("Correo no válido")]),
    telefono: opcional(40),
    direccion: opcional(300),
    ciudad: opcional(80),
    observaciones: opcional(2000),
  })
  .refine((d) => d.tipo_identificacion !== "RUC" || /^\d{13}$/.test(d.identificacion), { message: "El RUC debe tener 13 dígitos" })
  .refine((d) => d.tipo_identificacion !== "CEDULA" || /^\d{10}$/.test(d.identificacion), { message: "La cédula debe tener 10 dígitos" });

export async function guardarProveedor(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["COMPRADOR", "JEFATURA"]);
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const { id, ...valores } = datos.data;
  const supabase = await crearClienteServidor();
  if (id) {
    const { data, error } = await supabase.from("proveedores").update(valores).eq("id", id).select("id");
    if (error) return { mensaje: error.code === "23505" ? "Ya existe un proveedor con esa identificación." : mensajeError(error) };
    if (!data?.length) return { mensaje: "No tiene permiso para realizar esta acción." };
    revalidatePath("/proveedores");
    revalidatePath(`/proveedores/${id}`);
    return { ok: true, mensaje: "Cambios guardados." };
  }
  const { data, error } = await supabase.from("proveedores").insert(valores).select("id").single();
  if (error) return { mensaje: error.code === "23505" ? "Ya existe un proveedor con esa identificación." : mensajeError(error) };
  revalidatePath("/proveedores");
  redirect(`/proveedores/${data.id}?creado=1`);
}

export async function cambiarEstadoProveedor(formData: FormData) {
  await exigirRol(["COMPRADOR", "JEFATURA"]);
  const datos = z.object({ id: z.uuid(), activo: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from("proveedores").update({ activo: datos.data.activo === "true" }).eq("id", datos.data.id);
  revalidatePath("/proveedores");
  revalidatePath(`/proveedores/${datos.data.id}`);
}
