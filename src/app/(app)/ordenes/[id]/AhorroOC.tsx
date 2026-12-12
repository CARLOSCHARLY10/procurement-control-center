import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero } from "@/lib/solicitudes";
import { ESTADOS_AHORRO, porcentaje, type EstadoAhorro } from "@/lib/compras";
import { Adjuntos } from "@/components/Adjuntos";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { RegistrarAhorro, ValidarAhorro } from "@/app/(app)/compras/comparativo/Formularios";

type Ahorro = {
  id: string; presupuesto: number; precio_inicial: number; precio_final: number; precio_historico: number | null; precio_referencia: number | null;
  mejor_oferta: number | null; ahorro_negociado: number; ahorro_presupuesto: number; ahorro_historico: number | null; justificacion: string;
  estado: EstadoAhorro; comentario_validacion: string | null; validado_en: string | null; comprador_id: string;
  validador: { nombre_completo: string } | null;
};

/** Ficha de ahorro de una OC emitida: la registra su comprador y la valida la Jefatura. */
export async function AhorroOC({ ocId, solicitudId, montoAprobado, montoOC, cotizacionId, esComprador, esJefatura, usuarioId }: {
  ocId: string; solicitudId: string; montoAprobado: number; montoOC: number; cotizacionId: string | null;
  esComprador: boolean; esJefatura: boolean; usuarioId: string;
}) {
  const supabase = await crearClienteServidor();
  const [{ data: ahorro }, { data: cot }, { data: otros }, { data: ocs }] = await Promise.all([
    supabase.from("ahorros").select("*, validador:perfiles!ahorros_validado_por_fkey(nombre_completo)").eq("oc_id", ocId).maybeSingle(),
    cotizacionId ? supabase.from("cotizaciones").select("monto, precio_inicial").eq("id", cotizacionId).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("ahorros").select("presupuesto, oc_id, estado").eq("solicitud_id", solicitudId).neq("oc_id", ocId).neq("estado", "RECHAZADO"),
    supabase.from("ordenes_compra").select("id").eq("solicitud_id", solicitudId).not("estado", "in", "(ANULADA,BORRADOR)"),
  ]);
  const a = ahorro as Ahorro | null;
  if (!a && !esComprador) return null;
  const disponible = montoAprobado - (otros ?? []).reduce((t, x) => t + Number(x.presupuesto), 0);
  const c = cot as { monto: number; precio_inicial: number | null } | null;
  const inicialSugerido = a?.precio_inicial ?? (c ? Number(c.precio_inicial ?? c.monto) : null);
  const presupuestoSugerido = a?.presupuesto ?? ((ocs ?? []).length <= 1 ? Math.max(disponible, 0) : null);
  const editable = esComprador && (!a || a.estado !== "VALIDADO");

  return (
    <Tarjeta titulo="Ahorro" acciones={a && <Etiqueta color={ESTADOS_AHORRO[a.estado].color}>{ESTADOS_AHORRO[a.estado].etiqueta}</Etiqueta>}>
      {a && (
        <div className="mb-4 space-y-3">
          <dl className="grid gap-3 text-sm sm:grid-cols-4">
            <Dato t="Ahorro negociado" v={dinero(a.ahorro_negociado)} d={porcentaje(Number(a.ahorro_negociado), Number(a.precio_inicial))} fuerte />
            <Dato t="Vs. presupuesto" v={dinero(a.ahorro_presupuesto)} d={porcentaje(Number(a.ahorro_presupuesto), Number(a.presupuesto))} />
            <Dato t="Vs. precio histórico" v={a.ahorro_historico != null ? dinero(a.ahorro_historico) : "—"} d={a.precio_historico ? `histórico ${dinero(a.precio_historico)}` : "sin dato"} />
            <Dato t="Mejor oferta que cumple" v={a.mejor_oferta != null ? dinero(a.mejor_oferta) : "—"} d={`OC ${dinero(a.precio_final)}`} />
          </dl>
          <p className="text-sm text-slate-700">“{a.justificacion}”</p>
          {a.validado_en && (
            <p className="text-xs text-slate-500">
              {ESTADOS_AHORRO[a.estado].etiqueta} por {a.validador?.nombre_completo} · {fechaHora(a.validado_en)}{a.comentario_validacion ? ` · “${a.comentario_validacion}”` : ""}
            </p>
          )}
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Evidencia</p>
            <Adjuntos entidad="AHORRO" registroId={a.id} pagina={`/ordenes/${ocId}`} usuarioId={usuarioId} puedeAdjuntar={esComprador && a.estado !== "VALIDADO"} compacto />
          </div>
          {esJefatura && a.estado === "REGISTRADO" && a.comprador_id !== usuarioId && <ValidarAhorro id={a.id} ocId={ocId} />}
        </div>
      )}
      {editable && (
        <details open={!a} className="rounded-lg border border-dashed border-slate-300 p-3">
          <summary className="cursor-pointer text-sm font-medium text-blue-800">{a ? "Corregir ahorro" : "Registrar ahorro de esta OC"}</summary>
          <div className="mt-3">
            <RegistrarAhorro
              ocId={ocId}
              precioFinal={montoOC}
              sugerencias={`Precio final (OC): ${dinero(montoOC)}. Presupuesto disponible de la solicitud: ${dinero(Math.max(disponible, 0))}.`}
              valores={{
                presupuesto: presupuestoSugerido, precio_inicial: inicialSugerido, precio_historico: a?.precio_historico ?? null,
                precio_referencia: a?.precio_referencia ?? null, justificacion: a?.justificacion ?? "",
              }}
            />
          </div>
        </details>
      )}
    </Tarjeta>
  );
}

function Dato({ t, v, d, fuerte }: { t: string; v: string; d?: string; fuerte?: boolean }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <dt className="text-xs text-slate-500">{t}</dt>
      <dd className={`mt-0.5 ${fuerte ? "text-lg font-semibold text-emerald-700" : "font-medium"}`}>{v}</dd>
      {d && <dd className="text-xs text-slate-500">{d}</dd>}
    </div>
  );
}
