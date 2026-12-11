"use server";
import { revalidatePath } from "next/cache";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";

/** Marca como leídas todas las notificaciones del usuario (RLS: solo las propias). */
export async function marcarTodasLeidas() {
  const sesion = await exigirSesion();
  const supabase = await crearClienteServidor();
  await supabase.from("notificaciones").update({ leida: true }).eq("destinatario_id", sesion.usuarioId).eq("leida", false);
  revalidatePath("/", "layout");
}
