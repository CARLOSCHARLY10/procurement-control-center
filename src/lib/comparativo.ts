import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dinero } from "@/lib/solicitudes";
import { VALIDACION_TECNICA, type ValidacionTecnica } from "@/lib/compras";

export type OfertaComparativo = {
  id: string; proveedor: string; ruc: string; monto: number; precio_inicial: number | null; moneda: string;
  plazo: number | null; garantia: string | null; condiciones_pago: string | null; validez_hasta: string | null; fecha: string;
  especificaciones: string | null; exclusiones: string | null; observaciones: string | null; numero_proveedor: string | null;
  validacion: ValidacionTecnica; validacion_comentario: string | null; adjudicada: boolean; justificacion: string | null;
  posicion_adjudicacion: number | null; total: number | null; posicion: number | null;
};
export type CriterioComparativo = { id: string; nombre: string; tipo: string; peso: number; descripcion: string | null };

/** Lee todo lo necesario para el cuadro comparativo con el cliente del usuario (RLS aplica). */
export async function cargarComparativo(supabase: SupabaseClient, solicitudId: string) {
  const [{ data: s }, { data: cots }, { data: criterios }, { data: pesos }, { data: puntajes }, { data: ranking }] = await Promise.all([
    supabase.from("solicitudes")
      .select("id, codigo, titulo, estado, monto_estimado, moneda, comprador_id, solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo), area:areas(nombre), categoria:categorias_compra(nombre)")
      .eq("id", solicitudId).maybeSingle(),
    supabase.from("cotizaciones")
      .select("id, monto, precio_inicial, moneda, plazo_entrega_dias, garantia, condiciones_pago, validez_hasta, fecha, especificaciones, exclusiones, observaciones, numero_proveedor, validacion_tecnica, validacion_comentario, adjudicada, justificacion_adjudicacion, posicion_adjudicacion, proveedor:proveedores(razon_social, identificacion)")
      .eq("solicitud_id", solicitudId).eq("activo", true),
    supabase.from("criterios_evaluacion").select("id, nombre, tipo, peso_defecto, descripcion, orden, activo").order("orden").order("nombre"),
    supabase.from("solicitud_criterios").select("criterio_id, peso").eq("solicitud_id", solicitudId),
    supabase.rpc("comparativo_puntajes", { p_solicitud: solicitudId }),
    supabase.rpc("comparativo_ranking", { p_solicitud: solicitudId }),
  ]);
  if (!s) return null;

  const propios = (pesos ?? []) as { criterio_id: string; peso: number }[];
  const pesoDe = (c: { id: string; peso_defecto: number }) =>
    propios.length ? (propios.find((p) => p.criterio_id === c.id)?.peso ?? 0) : c.peso_defecto;
  const listaCriterios: CriterioComparativo[] = ((criterios ?? []) as { id: string; nombre: string; tipo: string; peso_defecto: number; descripcion: string | null; activo: boolean }[])
    .filter((c) => c.activo || propios.some((p) => p.criterio_id === c.id && p.peso > 0))
    .map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, descripcion: c.descripcion, peso: pesoDe(c) }));

  const rank = new Map(((ranking ?? []) as { cotizacion_id: string; total: number; posicion: number }[]).map((r) => [r.cotizacion_id, r]));
  const ofertas: OfertaComparativo[] = ((cots ?? []) as unknown as {
    id: string; monto: number; precio_inicial: number | null; moneda: string; plazo_entrega_dias: number | null; garantia: string | null;
    condiciones_pago: string | null; validez_hasta: string | null; fecha: string; especificaciones: string | null; exclusiones: string | null;
    observaciones: string | null; numero_proveedor: string | null; validacion_tecnica: ValidacionTecnica; validacion_comentario: string | null;
    adjudicada: boolean; justificacion_adjudicacion: string | null; posicion_adjudicacion: number | null;
    proveedor: { razon_social: string; identificacion: string } | null;
  }[]).map((c) => ({
    id: c.id, proveedor: c.proveedor?.razon_social ?? "—", ruc: c.proveedor?.identificacion ?? "", monto: Number(c.monto),
    precio_inicial: c.precio_inicial != null ? Number(c.precio_inicial) : null, moneda: c.moneda, plazo: c.plazo_entrega_dias,
    garantia: c.garantia, condiciones_pago: c.condiciones_pago, validez_hasta: c.validez_hasta, fecha: c.fecha,
    especificaciones: c.especificaciones, exclusiones: c.exclusiones, observaciones: c.observaciones, numero_proveedor: c.numero_proveedor,
    validacion: c.validacion_tecnica, validacion_comentario: c.validacion_comentario, adjudicada: c.adjudicada,
    justificacion: c.justificacion_adjudicacion, posicion_adjudicacion: c.posicion_adjudicacion,
    total: rank.has(c.id) ? Number(rank.get(c.id)!.total) : null, posicion: rank.get(c.id)?.posicion ?? null,
  }))
    .sort((a, b) => (a.posicion ?? 999) - (b.posicion ?? 999) || a.monto - b.monto);

  const puntos = new Map<string, number>();
  for (const p of (puntajes ?? []) as { cotizacion_id: string; criterio_id: string; puntaje: number }[]) {
    puntos.set(`${p.cotizacion_id}|${p.criterio_id}`, Number(p.puntaje));
  }
  const puntaje = (ofertaId: string, criterioId: string) => puntos.get(`${ofertaId}|${criterioId}`) ?? null;

  return { solicitud: s, ofertas, criterios: listaCriterios, puntaje, conPesosPropios: propios.length > 0 };
}

export type Comparativo = NonNullable<Awaited<ReturnType<typeof cargarComparativo>>>;

/** Filas del cuadro (texto ya formateado) y qué columnas son las mejores en cada fila. */
export function filasComparativo({ ofertas }: Comparativo) {
  const validas = ofertas.map((o, i) => ({ o, i })).filter(({ o }) => o.validacion !== "NO_CUMPLE");
  const mejores = (valor: (o: OfertaComparativo) => number | null, menor = true) => {
    const vals = validas.map(({ o, i }) => ({ v: valor(o), i })).filter((x) => x.v != null) as { v: number; i: number }[];
    if (vals.length < 2) return [];
    const objetivo = menor ? Math.min(...vals.map((x) => x.v)) : Math.max(...vals.map((x) => x.v));
    return vals.filter((x) => x.v === objetivo).map((x) => x.i);
  };
  const minimo = Math.min(...validas.map(({ o }) => o.monto));
  const descuento = (o: OfertaComparativo) => (o.precio_inicial && o.precio_inicial > o.monto ? o.precio_inicial - o.monto : null);
  return [
    { etiqueta: "Monto ofertado", valores: ofertas.map((o) => dinero(o.monto, o.moneda)), mejor: mejores((o) => o.monto) },
    {
      etiqueta: "Diferencia vs. mejor precio",
      valores: ofertas.map((o) => (Number.isFinite(minimo) && o.monto > minimo ? `+${dinero(o.monto - minimo, o.moneda)} (+${(((o.monto - minimo) / minimo) * 100).toFixed(1)} %)` : o.monto === minimo ? "Mejor precio" : null)),
    },
    { etiqueta: "Oferta inicial", valores: ofertas.map((o) => (o.precio_inicial ? dinero(o.precio_inicial, o.moneda) : null)) },
    { etiqueta: "Descuento negociado", valores: ofertas.map((o) => { const d = descuento(o); return d ? dinero(d, o.moneda) : null; }), mejor: mejores(descuento, false) },
    { etiqueta: "Plazo de entrega", valores: ofertas.map((o) => (o.plazo != null ? `${o.plazo} días` : null)), mejor: mejores((o) => o.plazo) },
    { etiqueta: "Garantía", valores: ofertas.map((o) => o.garantia) },
    { etiqueta: "Condiciones de pago", valores: ofertas.map((o) => o.condiciones_pago) },
    { etiqueta: "Válida hasta", valores: ofertas.map((o) => o.validez_hasta) },
    { etiqueta: "Especificaciones", valores: ofertas.map((o) => o.especificaciones), destacar: true },
    { etiqueta: "Exclusiones / diferencias", valores: ofertas.map((o) => o.exclusiones), destacar: true },
    {
      etiqueta: "Validación técnica del área",
      valores: ofertas.map((o) => VALIDACION_TECNICA[o.validacion].etiqueta + (o.validacion_comentario ? `: ${o.validacion_comentario}` : "")),
    },
  ];
}
