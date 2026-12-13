import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Sesion } from "@/lib/auth";

/** Datos del solicitante para el asistente (nombre, área y ubicaciones usadas antes). */
export async function usuarioAsistente(supabase: SupabaseClient, sesion: Sesion) {
  const { data: area } = sesion.perfil.area_id
    ? await supabase.from("areas").select("nombre").eq("id", sesion.perfil.area_id).maybeSingle()
    : { data: null };
  // Lugares de entrega que el solicitante ya usó, para elegirlos con un clic
  const { data: previas } = await supabase.from("solicitudes").select("lugar_entrega")
    .eq("solicitante_id", sesion.usuarioId).not("lugar_entrega", "is", null).order("creado_en", { ascending: false }).limit(30);
  const ubicaciones = [...new Set((previas ?? []).map((x) => String(x.lugar_entrega).trim()).filter((x) => x.length >= 3))].slice(0, 4);
  return { id: sesion.usuarioId, nombre: sesion.perfil.nombre_completo, areaId: sesion.perfil.area_id, areaNombre: (area?.nombre as string | undefined) ?? null, ubicaciones };
}
