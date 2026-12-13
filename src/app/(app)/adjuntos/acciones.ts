"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError } from "@/lib/formulario";
import { ENTIDADES_ADJUNTO, TAMANO_MAXIMO, TIPOS_ARCHIVO } from "@/lib/compras";
import { firmaValida, validarArchivo } from "@/lib/archivos";
import { TIPOS_DOCUMENTO } from "@/lib/asistente/catalogo";

const rutaPagina = z.string().regex(/^\/[a-z0-9/-]*$/i);

const esquemaPreparar = z.object({
  entidad: z.enum(ENTIDADES_ADJUNTO),
  registroId: z.uuid(),
  nombre: z.string().trim().min(1).max(200),
  tipo: z.string().refine((t) => t in TIPOS_ARCHIVO, "Tipo de archivo no permitido. Use PDF, imagen, Word, Excel o texto."),
  tamano: z.number().int().min(1, "El archivo está vacío.").max(TAMANO_MAXIMO, "El archivo debe pesar como máximo 10 MB."),
  descripcion: z.string().trim().max(300).optional(),
  tipoDocumento: z.enum(TIPOS_DOCUMENTO.map(([k]) => k) as [string, ...string[]]).optional(),
});

/** Paso 1: reserva una ruta en el almacenamiento privado (la base de datos valida el permiso). */
export async function prepararAdjunto(datos: z.input<typeof esquemaPreparar>): Promise<{ id?: string; ruta?: string; error?: string }> {
  await exigirSesion();
  const v = esquemaPreparar.safeParse(datos);
  if (!v.success) return { error: v.error.issues[0].message };
  const invalido = validarArchivo(v.data.nombre, v.data.tipo, v.data.tamano);
  if (invalido) return { error: invalido };
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .rpc("adjunto_preparar", {
      p_entidad: v.data.entidad, p_registro: v.data.registroId, p_nombre: v.data.nombre, p_mime: v.data.tipo, p_tamano: v.data.tamano,
      p_descripcion: v.data.descripcion || null, p_tipo_documento: v.data.tipoDocumento ?? null,
    })
    .single<{ id: string; ruta: string }>();
  if (error || !data) return { error: mensajeError(error) };
  return { id: data.id, ruta: data.ruta };
}

/** Paso 3: confirma que el archivo llegó al almacenamiento. */
export async function confirmarAdjunto(id: string, pagina: string): Promise<{ error?: string }> {
  await exigirSesion();
  if (!z.uuid().safeParse(id).success) return { error: "Adjunto no válido." };
  const supabase = await crearClienteServidor();
  // El contenido real debe corresponder al tipo declarado (validación en el servidor)
  const { data: pendiente } = await supabase.rpc("adjunto_por_confirmar", { p_id: id }).maybeSingle<{ ruta: string; tipo_mime: string }>();
  if (!pendiente) return { error: "Adjunto no válido." };
  const { data: archivo, error: errorLectura } = await supabase.storage.from("adjuntos").download(pendiente.ruta);
  if (errorLectura || !archivo) return { error: "El archivo no se recibió; intente nuevamente." };
  if (!firmaValida(pendiente.tipo_mime, new Uint8Array(await archivo.slice(0, 4096).arrayBuffer()))) {
    await supabase.rpc("adjunto_retirar", { p_id: id });
    return { error: "El contenido del archivo no corresponde a su formato. Por seguridad se rechazó." };
  }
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

/** Descripción y tipo de documento de un adjunto propio. */
export async function describirAdjunto(id: string, descripcion: string, tipoDocumento: string): Promise<{ error?: string }> {
  await exigirSesion();
  const v = z.object({
    id: z.uuid(), descripcion: z.string().trim().max(300), tipoDocumento: z.enum(TIPOS_DOCUMENTO.map(([k]) => k) as [string, ...string[]]),
  }).safeParse({ id, descripcion, tipoDocumento });
  if (!v.success) return { error: "Datos no válidos." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("adjunto_describir", { p_id: v.data.id, p_descripcion: v.data.descripcion, p_tipo_documento: v.data.tipoDocumento });
  return error ? { error: mensajeError(error) } : {};
}

/** Retira un adjunto propio desde el asistente (devuelve el resultado en lugar de recargar). */
export async function quitarAdjunto(id: string): Promise<{ error?: string }> {
  await exigirSesion();
  if (!z.uuid().safeParse(id).success) return { error: "Adjunto no válido." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("adjunto_retirar", { p_id: id });
  return error ? { error: mensajeError(error) } : {};
}
