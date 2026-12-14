import { Etiqueta, Tarjeta } from "@/components/ui";
import type { RevisionAnalista } from "@/lib/asistente/analista";

/**
 * Ayuda de Compras para el Analista: lista de verificación de los requisitos mínimos,
 * lo que falta o está pendiente, y los próximos pasos sugeridos. Es orientativa: decide el analista.
 */
export function AyudaAnalista({ revision, enRevision }: { revision: RevisionAnalista; enRevision: boolean }) {
  const { grupos, pendientes, pasos, recomendacion, completos, total } = revision;
  return (
    <Tarjeta titulo="🧭 Ayuda de Compras para el analista">
      <div className="space-y-5 text-sm" data-ayuda-analista>
        <div className="flex flex-wrap items-center gap-2">
          <Etiqueta color={completos === total ? "verde" : completos >= total * 0.7 ? "azul" : "rojo"}>{completos} de {total} requisitos completos</Etiqueta>
          {enRevision && (
            <Etiqueta color={recomendacion.accion === "APROBAR" ? "verde" : "rojo"}>
              {recomendacion.accion === "APROBAR" ? "Sugerencia: se puede aprobar" : "Sugerencia: devolver con preguntas"}
            </Etiqueta>
          )}
        </div>
        {enRevision && <p className="text-slate-700" data-recomendacion>{recomendacion.motivo}</p>}

        <div className="grid gap-4 md:grid-cols-2">
          {grupos.map((g) => (
            <div key={g.titulo}>
              <p className="mb-2 font-semibold text-slate-800">{g.titulo}</p>
              <ul className="space-y-1.5">
                {g.items.map((i) => (
                  <li key={i.texto} className="flex gap-2" data-check={i.ok ? "ok" : "falta"}>
                    <span aria-hidden className={i.ok ? "text-green-700" : i.critico ? "text-red-700" : "text-amber-600"}>{i.ok ? "✓" : i.critico ? "✗" : "!"}</span>
                    <span>
                      <span className={i.ok ? "text-slate-800" : "font-medium text-slate-900"}>{i.texto}</span>
                      {i.detalle && <span className="block text-xs text-slate-500 line-clamp-2">{i.detalle}</span>}
                      {i.critico && <span className="block text-xs text-red-700">Esencial para cotizar</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {pendientes.length > 0 && (
          <details className="rounded-lg border border-amber-200 bg-amber-50 p-3" open={enRevision}>
            <summary className="cursor-pointer font-semibold text-amber-900">Falta o está pendiente ({pendientes.length})</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-800">{pendientes.map((p) => <li key={p}>{p}</li>)}</ul>
          </details>
        )}

        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
          <p className="font-semibold text-blue-900">Próximos pasos sugeridos</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-800" data-pasos>{pasos.map((p) => <li key={p}>{p}</li>)}</ol>
        </div>
        <p className="text-xs text-slate-500">
          La ayuda usa solo lo que registró el solicitante y las reglas de la plataforma (umbral de licitación, tiempos de compra). No inventa especificaciones, proveedores ni precios: la decisión es del analista.
        </p>
      </div>
    </Tarjeta>
  );
}
