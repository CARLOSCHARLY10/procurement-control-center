import { tieneAlguno, type Sesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { VerificarAprobacion } from "./FormulariosCompra";

type Solicitud = {
  id: string; estado: string; aprobacion_gerencia_requiere_verificar: boolean;
  aprobacion_gerencia_verificada_por: string | null; aprobacion_gerencia_verificada_en: string | null;
};

/**
 * Compras urgentes del asistente en las que el solicitante declaró tener la aprobación de la gerencia:
 * la plataforma no puede saber si el archivo es de verdad una aprobación, así que la Jefatura de Compras
 * lo revisa y deja constancia antes de gestionar la compra.
 */
export async function AprobacionGerencia({ s, sesion }: { s: Solicitud; sesion: Sesion }) {
  if (!s.aprobacion_gerencia_requiere_verificar) return null;
  const supabase = await crearClienteServidor();
  const [{ data: documentos }, { data: verificador }] = await Promise.all([
    supabase.from("adjuntos").select("id, nombre_archivo, descripcion").eq("entidad", "SOLICITUD").eq("registro_id", s.id)
      .eq("activo", true).eq("cargado", true).eq("tipo_documento", "APROBACION_GERENCIA").order("subido_en"),
    s.aprobacion_gerencia_verificada_por
      ? supabase.from("perfiles").select("nombre_completo").eq("id", s.aprobacion_gerencia_verificada_por).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const verificada = Boolean(s.aprobacion_gerencia_verificada_en);
  const puedeVerificar = !verificada && tieneAlguno(sesion, ["JEFATURA"]) && ["EN_APROBACION", "APROBADA"].includes(s.estado);

  return (
    <Tarjeta titulo="Aprobación de la gerencia">
      <div className="space-y-3 text-sm" data-aprobacion-gerencia>
        <p>
          {verificada
            ? <Etiqueta color="verde">Verificada por Compras</Etiqueta>
            : <Etiqueta color="rojo">Pendiente de verificar por Compras</Etiqueta>}
        </p>
        {verificada ? (
          <p className="text-slate-700">
            {(verificador as { nombre_completo: string } | null)?.nombre_completo ?? "Jefatura de Compras"} revisó el documento el {fechaHora(s.aprobacion_gerencia_verificada_en!)}.
          </p>
        ) : (
          <p className="text-slate-700">Compra urgente: el solicitante indicó que la gerencia ya la aprobó. La Jefatura de Compras debe revisar el documento antes de asignar el analista de compras.</p>
        )}
        <div>
          <p className="text-xs font-medium text-slate-600">Documento clasificado como «Aprobación de la gerencia» (ábralo en «Documentos adjuntos»):</p>
          {documentos?.length ? (
            <ul className="mt-1 list-disc pl-5 text-slate-800">
              {documentos.map((d) => <li key={d.id}>{d.nombre_archivo}{d.descripcion ? ` · ${d.descripcion}` : ""}</li>)}
            </ul>
          ) : <p className="mt-1 text-red-700">No hay ningún adjunto clasificado como aprobación.</p>}
        </div>
        {puedeVerificar && documentos?.length ? <VerificarAprobacion id={s.id} /> : null}
        {puedeVerificar && (
          <p className="text-xs text-slate-500">Si el documento no es una aprobación válida, no la verifique: anule la solicitud indicando el motivo o pida al solicitante una nueva con el documento correcto.</p>
        )}
      </div>
    </Tarjeta>
  );
}
