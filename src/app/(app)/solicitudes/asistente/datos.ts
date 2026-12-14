import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Sesion } from "@/lib/auth";

/** Datos del solicitante para el asistente (nombre, área y ubicaciones usadas antes). */
export async function usuarioAsistente(supabase: SupabaseClient, sesion: Sesion) {
  const { data: area } = sesion.perfil.area_id
    ? await supabase.from("areas").select("nombre").eq("id", sesion.perfil.area_id).maybeSingle()
    : { data: null };
  // Lugares de entrega que el solicitante ya usó, para elegirlos con un clic
  // y respuestas que dio antes (uso, usuarios, proveedor conocido) para el autocompletado.
  const { data: previas } = await supabase.from("solicitudes").select("lugar_entrega, respuestas_asistente")
    .eq("solicitante_id", sesion.usuarioId).order("creado_en", { ascending: false }).limit(30);
  const distintas = (valores: unknown[], max = 4) =>
    [...new Set(valores.map((x) => (typeof x === "string" ? x.trim() : "")).filter((x) => x.length >= 3 && x.length <= 120))].slice(0, max);
  const respuestas = (previas ?? []).map((x) => ((x.respuestas_asistente as { estado?: Record<string, unknown> } | null)?.estado ?? {}));
  const ubicaciones = distintas((previas ?? []).map((x) => x.lugar_entrega));
  const historial = {
    ubicaciones,
    usos: distintas(respuestas.map((r) => r.uso), 3),
    usuarios: distintas(respuestas.map((r) => r.usuarios), 3),
    proveedores: distintas(respuestas.map((r) => r.proveedor_conocido).filter((x) => typeof x === "string" && !/^no conozco/i.test(x)), 3),
  };
  return { id: sesion.usuarioId, nombre: sesion.perfil.nombre_completo, areaId: sesion.perfil.area_id, areaNombre: (area?.nombre as string | undefined) ?? null, ubicaciones, historial };
}
