import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { VALIDACION_TECNICA, type ValidacionTecnica as Estado } from "@/lib/compras";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { ValidarOferta } from "@/app/(app)/compras/comparativo/Formularios";

type Oferta = {
  id: string; proveedor: string; plazo_entrega_dias: number | null; garantia: string | null; especificaciones: string | null;
  exclusiones: string | null; condiciones_pago: string | null; validacion_tecnica: Estado; validacion_comentario: string | null;
  validada_por: string | null; validada_en: string | null; adjudicada: boolean;
};

/**
 * Validación técnica de las ofertas por el área que pidió la compra (solicitante o
 * Aprobador del área). Ven las especificaciones, no los precios.
 */
export async function ValidacionTecnica({ solicitudId, puedeValidar }: { solicitudId: string; puedeValidar: boolean }) {
  const supabase = await crearClienteServidor();
  const { data } = await supabase.rpc("cotizaciones_para_validar", { p_solicitud: solicitudId });
  const ofertas = (data ?? []) as Oferta[];
  if (!ofertas.length) return null;
  const pendientes = ofertas.filter((o) => o.validacion_tecnica === "PENDIENTE").length;
  return (
    <Tarjeta titulo="Validación técnica de ofertas">
      <p className="mb-3 text-sm text-slate-600">
        {pendientes
          ? `Compras recibió estas ofertas. Revise si cumplen lo que su área necesita (${pendientes} por validar). Los precios los evalúa Compras.`
          : "Todas las ofertas tienen validación técnica."}
      </p>
      <div className="space-y-3">
        {ofertas.map((o) => {
          const v = VALIDACION_TECNICA[o.validacion_tecnica];
          return (
            <div key={o.id} className="rounded-lg border border-slate-200 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{o.proveedor}</span>
                <span className="flex gap-1">
                  <Etiqueta color={v.color}>{v.etiqueta}</Etiqueta>
                  {o.adjudicada && <Etiqueta color="azul">Adjudicada</Etiqueta>}
                </span>
              </div>
              <dl className="mt-2 grid gap-1 text-slate-700 sm:grid-cols-2">
                {o.especificaciones && <div className="sm:col-span-2"><dt className="inline text-slate-500">Especificaciones: </dt><dd className="inline whitespace-pre-line">{o.especificaciones}</dd></div>}
                {o.exclusiones && <div className="sm:col-span-2"><dt className="inline text-slate-500">No incluye: </dt><dd className="inline">{o.exclusiones}</dd></div>}
                {o.plazo_entrega_dias != null && <div><dt className="inline text-slate-500">Entrega: </dt><dd className="inline">{o.plazo_entrega_dias} días</dd></div>}
                {o.garantia && <div><dt className="inline text-slate-500">Garantía: </dt><dd className="inline">{o.garantia}</dd></div>}
              </dl>
              {o.validada_en && (
                <p className="mt-2 text-xs text-slate-500">
                  {o.validada_por} · {fechaHora(o.validada_en)}{o.validacion_comentario ? ` · “${o.validacion_comentario}”` : ""}
                </p>
              )}
              {puedeValidar && !o.adjudicada && <ValidarOferta id={o.id} solicitudId={solicitudId} />}
            </div>
          );
        })}
      </div>
    </Tarjeta>
  );
}
