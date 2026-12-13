"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

const id = z.uuid().optional().or(z.literal("").transform(() => undefined));
const textoOpcional = z.string().trim().max(500).transform((v) => (v === "" ? null : v));
const uuidOpcional = z.union([z.uuid(), z.literal("").transform(() => null)]);

const esquemas = {
  areas: z.object({
    id,
    codigo: z.string().trim().toUpperCase().min(1, "Código requerido").max(20),
    nombre: z.string().trim().min(2, "Nombre requerido").max(120),
    gerencia_responsable: textoOpcional,
  }),
  centros_costo: z.object({
    id,
    codigo: z.string().trim().toUpperCase().min(1, "Código requerido").max(30),
    nombre: z.string().trim().min(2, "Nombre requerido").max(120),
    area_id: z.uuid("Seleccione un área"),
  }),
  categorias_compra: z.object({
    id,
    nombre: z.string().trim().min(2, "Nombre requerido").max(120),
    descripcion: textoOpcional,
    comprador_defecto_id: uuidOpcional,
    dias_atencion: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(365)]),
    guia_ficha: z.string().trim().max(1000).optional().transform((v) => (v ? v : null)),
    tipo_compra_defecto: z.union([z.literal("").transform(() => null), z.enum(["RECURRENTE", "NO_RECURRENTE", "PROYECTO_INVERSION"])]).optional().transform((v) => v ?? null),
  }),
} as const;

type Catalogo = keyof typeof esquemas;

const RUTAS: Record<Catalogo, string> = {
  areas: "/admin/areas",
  centros_costo: "/admin/centros-costo",
  categorias_compra: "/admin/categorias",
};

/** Alta o modificación de un registro de catálogo. Validado en servidor y por RLS en la base de datos. */
export async function guardarCatalogo(catalogo: Catalogo, _: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["ADMIN"]);
  const datos = esquemas[catalogo].safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };

  const { id: registroId, ...valores } = datos.data as { id?: string } & Record<string, unknown>;
  const supabase = await crearClienteServidor();
  const consulta = registroId
    ? supabase.from(catalogo).update(valores).eq("id", registroId).select("id")
    : supabase.from(catalogo).insert(valores).select("id");
  const { data, error } = await consulta;
  if (error) return { mensaje: mensajeError(error) };
  if (!data?.length) return { mensaje: "No tiene permiso para realizar esta acción." };

  revalidatePath(RUTAS[catalogo]);
  return { ok: true, mensaje: registroId ? "Cambios guardados." : "Registro creado." };
}

/** Activa o desactiva un registro (nunca se borra). */
export async function cambiarEstadoCatalogo(catalogo: Catalogo, formData: FormData) {
  await exigirRol(["ADMIN"]);
  const datos = z.object({ id: z.uuid(), activo: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from(catalogo).update({ activo: datos.data.activo === "true" }).eq("id", datos.data.id);
  revalidatePath(RUTAS[catalogo]);
}
