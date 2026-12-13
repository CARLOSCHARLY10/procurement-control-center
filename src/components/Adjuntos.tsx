import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { tamanoLegible, type EntidadAdjunto } from "@/lib/compras";
import { retirarAdjunto } from "@/app/(app)/adjuntos/acciones";
import { SubirAdjunto } from "@/components/SubirAdjunto";
import { NOMBRE_TIPO_DOCUMENTO } from "@/lib/asistente/catalogo";

type Adjunto = { id: string; nombre_archivo: string; descripcion: string | null; tipo_documento: string | null; tamano_bytes: number; subido_por: string; subido_en: string; autor: { nombre_completo: string } | null };

/** Lista de adjuntos protegidos de un registro (visible solo si el usuario puede ver el registro). */
export async function Adjuntos({
  entidad, registroId, pagina, usuarioId, puedeAdjuntar, compacto = false,
}: {
  entidad: EntidadAdjunto; registroId: string; pagina: string; usuarioId: string; puedeAdjuntar: boolean; compacto?: boolean;
}) {
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("adjuntos")
    .select("id, nombre_archivo, descripcion, tipo_documento, tamano_bytes, subido_por, subido_en, autor:perfiles!adjuntos_subido_por_fkey(nombre_completo)")
    .eq("entidad", entidad)
    .eq("registro_id", registroId)
    .eq("activo", true)
    .order("subido_en");
  const adjuntos = (data ?? []) as unknown as Adjunto[];

  return (
    <div className="space-y-3">
      {adjuntos.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
          {adjuntos.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <a href={`/adjuntos/${a.id}`} className="font-medium text-blue-800 hover:underline" target="_blank" rel="noopener">📎 {a.nombre_archivo}</a>
                {(a.tipo_documento || a.descripcion) && (
                  <p className="text-xs text-slate-700">{a.tipo_documento && <span className="font-medium">{NOMBRE_TIPO_DOCUMENTO[a.tipo_documento]}</span>}{a.tipo_documento && a.descripcion && " · "}{a.descripcion}</p>
                )}
                <p className="text-xs text-slate-500">{tamanoLegible(a.tamano_bytes)} · {a.autor?.nombre_completo ?? "—"} · {fechaHora(a.subido_en)}</p>
              </div>
              {puedeAdjuntar && a.subido_por === usuarioId && (
                <form action={retirarAdjunto}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="pagina" value={pagina} />
                  <button className="text-xs text-red-700 hover:underline">Retirar</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : !compacto && <p className="text-sm text-slate-500">Sin documentos adjuntos.</p>}
      {puedeAdjuntar && <SubirAdjunto entidad={entidad} registroId={registroId} pagina={pagina} />}
    </div>
  );
}
