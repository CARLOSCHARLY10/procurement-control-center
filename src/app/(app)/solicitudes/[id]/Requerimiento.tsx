import { Etiqueta, Tarjeta } from "@/components/ui";
import { NOMBRE_APOYO, NOMBRE_NECESIDAD, NOMBRE_PENDIENTE, OPCIONES_DISPONIBILIDAD, OPCIONES_PLANIFICACION, OPCIONES_VALOR, type NecesidadTipo } from "@/lib/asistente/catalogo";
import { dinero } from "@/lib/solicitudes";

type S = {
  origen: string; necesidad_tipo: string | null; estado: string; planificacion_anual: string | null; conocimiento_valor: string | null;
  disponibilidad_presupuesto: string | null; partida_presupuestaria: string | null; referencia_monto: string | null; valor_total_necesidad: number | null;
  apoyo_compras: string[]; estudio_mercado: boolean; sin_intencion_compra: boolean; pendientes_confirmar: string[]; justificacion: string | null;
  licitacion: string; licitacion_motivo: string | null; alerta_fragmentacion: boolean; monto_estimado: number; moneda: string;
  respuestas_asistente: { resumen?: { pregunta: string; respuesta: string }[] } | null;
};

const nombre = (l: readonly (readonly [string, string])[], k: string | null) => l.find(([x]) => x === k)?.[1] ?? "No indicado";
export const LICITACION = {
  REQUIERE: { etiqueta: "Requiere licitación", color: "rojo" },
  NO_REQUIERE: { etiqueta: "No requiere licitación por valor", color: "verde" },
  POR_DETERMINAR: { etiqueta: "Licitación por determinar", color: "gris" },
} as const;

/** Lo que el solicitante declaró en el asistente: presupuesto, licitación, apoyo esperado y respuestas. */
export function Requerimiento({ s }: { s: S }) {
  const lic = LICITACION[s.licitacion as keyof typeof LICITACION] ?? LICITACION.POR_DETERMINAR;
  const resumen = s.respuestas_asistente?.resumen ?? [];
  const autorizacion = { BORRADOR: "Aún no se envía a aprobación", EN_APROBACION: "Pendiente: la otorga el Analista de Compras al aprobarla", RECHAZADA: "Rechazada", ANULADA: "Anulada" }[s.estado] ?? "Aprobada por el flujo de aprobación";
  return (
    <Tarjeta titulo="Requerimiento y presupuesto">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Etiqueta color={lic.color}>{lic.etiqueta}</Etiqueta>
        {s.alerta_fragmentacion && <Etiqueta color="rojo">Posible fraccionamiento</Etiqueta>}
        {s.estudio_mercado && <Etiqueta color="azul">Estudio de mercado{s.sin_intencion_compra ? " (sin intención de compra inmediata)" : ""}</Etiqueta>}
        {s.necesidad_tipo && <Etiqueta>{NOMBRE_NECESIDAD[s.necesidad_tipo as NecesidadTipo]}</Etiqueta>}
      </div>
      {s.licitacion_motivo && <p className="mb-4 text-sm text-slate-700">{s.licitacion_motivo}</p>}
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-slate-500">Planificación anual</dt><dd>{nombre(OPCIONES_PLANIFICACION, s.planificacion_anual)}</dd></div>
        <div><dt className="text-slate-500">Estimación económica</dt><dd>{nombre(OPCIONES_VALOR, s.conocimiento_valor)}{Number(s.monto_estimado) > 0 && ` · ${dinero(s.monto_estimado, s.moneda)}`}</dd></div>
        <div><dt className="text-slate-500">Disponibilidad presupuestaria</dt><dd>{nombre(OPCIONES_DISPONIBILIDAD, s.disponibilidad_presupuesto)}</dd></div>
        <div><dt className="text-slate-500">Autorización del gasto</dt><dd>{autorizacion}</dd></div>
        {s.partida_presupuestaria && <div><dt className="text-slate-500">Partida presupuestaria</dt><dd>{s.partida_presupuestaria}</dd></div>}
        {s.referencia_monto && <div><dt className="text-slate-500">Respaldo del monto</dt><dd>{s.referencia_monto}</dd></div>}
        {s.valor_total_necesidad != null && <div><dt className="text-slate-500">Valor de la necesidad completa</dt><dd>{dinero(s.valor_total_necesidad, s.moneda)}</dd></div>}
        {s.apoyo_compras.length > 0 && <div className="sm:col-span-2"><dt className="text-slate-500">Espera de Compras</dt><dd>{s.apoyo_compras.map((a) => NOMBRE_APOYO[a] ?? a).join(" · ")}</dd></div>}
        {s.pendientes_confirmar.length > 0 && <div className="sm:col-span-2"><dt className="text-slate-500">Pendiente de confirmar</dt><dd className="text-amber-800">{s.pendientes_confirmar.map((p) => NOMBRE_PENDIENTE[p] ?? p).join(" · ")}</dd></div>}
      </dl>
      {resumen.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium text-blue-800">Respuestas del asistente ({resumen.length})</summary>
          <dl className="mt-2 divide-y divide-slate-100">
            {resumen.map((r) => <div key={r.pregunta} className="grid gap-1 py-1.5 sm:grid-cols-2"><dt className="text-slate-500">{r.pregunta}</dt><dd>{r.respuesta}</dd></div>)}
          </dl>
        </details>
      )}
      <p className="mt-4 text-xs text-slate-500">La planificación, la estimación y la disponibilidad son declaraciones del solicitante. El registro de la solicitud no representa autorización para contratar.</p>
    </Tarjeta>
  );
}
