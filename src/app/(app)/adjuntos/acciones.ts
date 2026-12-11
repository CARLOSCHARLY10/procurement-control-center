"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError } from "@/lib/formulario";
import { ENTIDADES_ADJUNTO, TAMANO_MAXIMO, TIPOS_ARCHIVO } from "@/lib/compras";

const rutaPagina = z.string().regex(/^\/[a-z0-9/-]*$/i);

const esquemaPreparar = z.object({
  entidad: z.enum(ENTIDADES_ADJUNTO),
  registroId: z.uuid(),
  nombre: z.string().trim().min(1).max(200),
  tipo: z.string().refine((t) => t in TIPOS_ARCHIVO, "Tipo de archivo no permitido. Use PDF, imagen, Word, Excel o texto."),
  tamano: z.number().int().min(1, "El archivo está vacío.").max(TAMANO_MAXIMO, "El archivo debe pesar como máximo 10 MB."),
});

/** Paso 1: reserva una ruta en el almacenamiento privado (la base de datos valida el permiso). */
export async function prepararAdjunto(datos: z.input<typeof esquemaPreparar>): Promise<{ id?: string; ruta?: string; error?: string }> {
  await exigirSesion();
  const v = esquemaPreparar.safeParse(datos);
  if (!v.success) return { error: v.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .rpc("adjunto_preparar", { p_entidad: v.data.entidad, p_registro: v.data.registroId, p_nombre: v.data.nombre, p_mime: v.data.tipo, p_tamano: v.data.tamano })
    .single<{ id: string; ruta: string }>();
  if (error || !data) return { error: mensajeError(error) };
  return { id: data.id, ruta: data.ruta };
}

/** Paso 3: confirma que el archivo llegó al almacenamiento. */
export async function confirmarAdjunto(id: string, pagina: string): Promise<{ error?: string }> {
  await exigirSesion();
  if (!z.uuid().safeParse(id).success) return { error: "Adjunto no válido." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("adjunto_confirmar", { p_id: id });
  if (error) return { error: mensajeError(error) };
  if (rutaPagina.safeParse(pagina).success) revalidatePath(pagina);
  return {};
}

/** Retira un adjunto (no se borra: queda en auditoría). */
export async function retirarAdjunto(formData: FormData) {
  await exigirSesion();
  const id = z.uuid().safeParse(formData.get("id"));
  const pagina = rutaPagina.safeParse(formData.get("pagina"));
  if (!id.success) return;
  const supabase = await crearClienteServidor();
  await supabase.rpc("adjunto_retirar", { p_id: id.data });
  if (pagina.success) revalidatePath(pagina.data);
}
