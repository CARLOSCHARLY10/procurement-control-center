import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CategoriaFicha, CriterioPrioridad, Plazo } from "@/lib/plazos";

/** Catálogos que necesita el formulario de solicitud (lectura con la sesión del usuario). */
export async function catalogosSolicitud(supabase: SupabaseClient) {
  const [{ data: centros }, { data: categorias }, { data: plazos }, { data: criterios }] = await Promise.all([
    supabase.from("centros_costo").select("id, codigo, nombre, area_id, areas(nombre)").eq("activo", true).order("codigo"),
    supabase.from("categorias_compra").select("id, nombre, dias_atencion, guia_ficha, tipo_compra_defecto").eq("activo", true).order("nombre"),
    supabase.from("plazos_compra").select("prioridad, dias_habiles, descripcion"),
    supabase.from("criterios_prioridad").select("id, prioridad, nombre, descripcion").eq("activo", true).order("orden").order("nombre"),
  ]);
  return {
    centros: (centros ?? []).map((c) => ({
      id: c.id as string,
      area_id: (c.area_id as string | null) ?? null,
      nombre: `${c.codigo} · ${c.nombre}${(c.areas as unknown as { nombre: string } | null)?.nombre ? ` (${(c.areas as unknown as { nombre: string }).nombre})` : ""}`,
    })),
    categorias: (categorias ?? []) as CategoriaFicha[],
    plazos: (plazos ?? []) as Plazo[],
    criterios: (criterios ?? []) as CriterioPrioridad[],
  };
}

export const CAMPOS_FICHA =
  "tipo_compra, alcance, especificaciones, criterios_aceptacion, lugar_entrega, marca_referencia, acepta_equivalentes, garantia_requerida, requiere_instalacion, requiere_capacitacion, normas_requisitos, contacto_tecnico, criterio_prioridad_id, justificacion_urgencia, impacto_no_compra";
