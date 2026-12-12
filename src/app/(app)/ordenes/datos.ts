import "server-only";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero } from "@/lib/solicitudes";
import { ESTADOS_COMPROMETIDOS } from "@/lib/compras";

/** Datos que necesita el formulario de OC para una solicitud (todo filtrado por RLS). */
export async function datosFormularioOC(solicitudId: string, excluirOC?: string) {
  const supabase = await crearClienteServidor();
  const [{ data: solicitud }, { data: proveedores }, { data: cotizaciones }, { data: ordenes }] = await Promise.all([
    supabase.from("solicitudes").select("id, codigo, titulo, estado, comprador_id, monto_estimado, moneda").eq("id", solicitudId).maybeSingle(),
    supabase.from("proveedores").select("id, razon_social, identificacion").eq("activo", true).order("razon_social"),
    supabase.from("cotizaciones").select("id, proveedor_id, numero_proveedor, monto, moneda, condiciones_pago, fecha").eq("solicitud_id", solicitudId).eq("activo", true),
    supabase.from("ordenes_compra").select("id, monto_total, estado").eq("solicitud_id", solicitudId).in("estado", ESTADOS_COMPROMETIDOS),
  ]);
  return {
    solicitud,
    proveedores: (proveedores ?? []).map((p) => ({ id: p.id, nombre: `${p.razon_social} (${p.identificacion})` })),
    cotizaciones: (cotizaciones ?? []).map((c) => ({
      id: c.id, proveedor_id: c.proveedor_id, condiciones_pago: c.condiciones_pago,
      nombre: `${c.numero_proveedor ? `N.º ${c.numero_proveedor} · ` : ""}${dinero(c.monto, c.moneda)} · ${c.fecha}`,
    })),
    comprometido: (ordenes ?? []).filter((o) => o.id !== excluirOC).reduce((t, o) => t + Number(o.monto_total), 0),
  };
}
