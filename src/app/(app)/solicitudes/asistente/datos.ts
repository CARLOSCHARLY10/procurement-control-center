import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Sesion } from "@/lib/auth";

/** Datos del solicitante para el asistente (nombre y área). */
export async function usuarioAsistente(supabase: SupabaseClient, sesion: Sesion) {
  const { data: area } = sesion.perfil.area_id
    ? await supabase.from("areas").select("nombre").eq("id", sesion.perfil.area_id).maybeSingle()
    : { data: null };
  return { id: sesion.usuarioId, nombre: sesion.perfil.nombre_completo, areaId: sesion.perfil.area_id, areaNombre: (area?.nombre as string | undefined) ?? null };
}
