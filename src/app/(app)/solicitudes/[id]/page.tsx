import { tipoSolicitud } from "@/lib/plazos";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { accionHistorial, DECISIONES, dinero, hoyEcuador, TIPOS_APROBADOR } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { EstadoSolicitud } from "@/components/EstadoSolicitud";
import { Aviso, Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { Anular, Decidir, Duplicar, Enviar } from "./AccionesSolicitud";
import { GestionCompra } from "./GestionCompra";
import { AprobacionGerencia } from "./AprobacionGerencia";
import { ValidacionTecnica } from "./ValidacionTecnica";
import { FichaTecnica } from "./FichaTecnica";
import { Requerimiento } from "./Requerimiento";
import { AyudaAnalista } from "./AyudaAnalista";
import { estadoDesdeSolicitud, revisionAnalista, type SolicitudParaRevision } from "@/lib/asistente/analista";
import { Adjuntos } from "@/components/Adjuntos";

export const metadata: Metadata = { title: "Ficha de solicitud" };

type Nombre = { nombre_completo: string } | null;

const CONFIRMACIONES = {
  APROBAR: "Su aprobación quedó registrada.",
  RECHAZAR: "La solicitud fue rechazada y se avisó al solicitante.",
  DEVOLVER: "La solicitud fue devuelta al solicitante para que la corrija.",
  CERRAR: "La solicitud quedó cerrada: compra completada. Se avisó al solicitante.",
  ENVIADA: "Tu solicitud fue enviada. El Analista de Compras la revisará, te escribirá si falta algo y la aprobará. El registro no representa autorización para contratar.",
  DUPLICAR: "Se creó este borrador nuevo copiando la solicitud anterior. Revise los datos (sobre todo la fecha requerida) y envíelo cuando esté listo.",
} as const;

export default async function FichaSolicitud({ params, searchParams }: PageProps<"/solicitudes/[id]">) {
  const sesion = await exigirSesion();
  const { id } = await params;
  const { aviso, hecho } = await searchParams;
  const confirmacion = typeof hecho === "string" && Object.hasOwn(CONFIRMACIONES, hecho)
    ? CONFIRMACIONES[hecho as keyof typeof CONFIRMACIONES] : null;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await crearClienteServidor();
  const [{ data: s }, { data: lineas }, { data: aprobaciones }, { data: historial }, { data: pendientes }, { data: adjuntos }] = await Promise.all([
    supabase
      .from("solicitudes")
      .select("*, solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo, email), area:areas(nombre), centro:centros_costo(codigo, nombre), categoria:categorias_compra(nombre), criterio:criterios_prioridad(nombre)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("solicitud_lineas").select("id, orden, descripcion, cantidad, unidad, precio_estimado, subtotal").eq("solicitud_id", id).order("orden"),
    supabase.from("aprobaciones").select("id, ronda, nivel, tipo_aprobador, decision, comentario, decidido_en, aprobador:perfiles(nombre_completo)").eq("solicitud_id", id).order("ronda", { ascending: false }).order("nivel"),
    supabase.from("historial_estados").select("id, accion, estado_nuevo, comentario, ocurrido_en, usuario_id").eq("entidad", "SOLICITUD").eq("registro_id", id).order("ocurrido_en", { ascending: false }),
    supabase.rpc("mis_aprobaciones_pendientes"),
    supabase.from("adjuntos").select("tipo_documento").eq("entidad", "SOLICITUD").eq("registro_id", id).eq("activo", true).eq("cargado", true),
  ]);
  if (!s) notFound(); // no existe o RLS no le permite verla

  const esSolicitante = s.solicitante_id === sesion.usuarioId;
  const puedoDecidir = ((pendientes ?? []) as { solicitud_id: string }[]).some((p) => p.solicitud_id === id);
  const puedoAnular =
    (esSolicitante && ["BORRADOR", "EN_APROBACION"].includes(s.estado)) ||
    (tieneAlguno(sesion, ["JEFATURA"]) && ["BORRADOR", "EN_APROBACION", "APROBADA", "EN_GESTION"].includes(s.estado));
  const puedeAdjuntar =
    (esSolicitante && s.estado === "BORRADOR") ||
    (s.comprador_id === sesion.usuarioId && s.estado === "EN_GESTION" && tieneAlguno(sesion, ["COMPRADOR"]));

  // Nombres de quienes actuaron en el historial (perfiles visibles para usuarios activos)
  const ids = [...new Set((historial ?? []).map((h) => h.usuario_id).filter(Boolean))] as string[];
  const { data: actores } = ids.length ? await supabase.from("perfiles").select("id, nombre_completo").in("id", ids) : { data: [] };
  const nombreDe = new Map((actores ?? []).map((a) => [a.id, a.nombre_completo]));
  const rondaActual = s.ronda as number;
  const flujo = (aprobaciones ?? []).filter((a) => a.ronda === rondaActual);
  const nivelActual = flujo.find((a) => a.nivel === s.nivel_actual);
  const enRevisionAnalista = s.estado === "EN_APROBACION" && nivelActual?.tipo_aprobador === "ANALISTA_COMPRAS";
  const esAnalistaAsignado = s.comprador_id === sesion.usuarioId && tieneAlguno(sesion, ["COMPRADOR"]);
  const verAyuda = (esAnalistaAsignado || tieneAlguno(sesion, ["JEFATURA"]))
    && (enRevisionAnalista || (["APROBADA", "EN_GESTION"].includes(s.estado) && !!s.comprador_id));
  const revision = verAyuda
    ? revisionAnalista(estadoDesdeSolicitud(s as unknown as SolicitudParaRevision, lineas ?? []), {
        hoy: hoyEcuador(),
        fechaMinima: enRevisionAnalista ? s.fecha_minima : null,
        adjuntos: adjuntos?.length ?? 0,
        tiposAdjuntos: (adjuntos ?? []).map((a) => a.tipo_documento).filter(Boolean) as string[],
        licitacion: s.licitacion,
        alertaFragmentacion: s.alerta_fragmentacion,
        aprobacionVerificada: s.aprobacion_gerencia_requiere_verificar ? Boolean(s.aprobacion_gerencia_verificada_en) : null,
      })
    : null;
  const textoConfirmacion = hecho === "APROBAR" && s.estado === "EN_GESTION"
    ? "Aprobada: la solicitud pasó a gestión de compra contigo como analista. Ya puedes registrar cotizaciones."
    : hecho === "APROBAR" && s.estado === "APROBADA" && s.aprobacion_gerencia_requiere_verificar && !s.aprobacion_gerencia_verificada_en
      ? "Aprobada. Es una compra urgente: pasará a gestión en cuanto la Jefatura de Compras verifique la aprobación de la gerencia."
      : hecho === "DEVOLVER" && s.comprador_id === sesion.usuarioId
        ? "La solicitud fue devuelta al solicitante con tus preguntas. Volverá a ti cuando la corrija y la reenvíe."
        : confirmacion;

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/solicitudes" className="text-blue-700 hover:underline">← Solicitudes</Link></p>
      <Encabezado
        titulo={`${s.codigo ?? "Borrador"} · ${s.titulo}`}
        descripcion={`Solicitado por ${(s.solicitante as Nombre)?.nombre_completo ?? "—"} el ${fechaHora(s.creado_en)}`}
        acciones={<EstadoSolicitud estado={s.estado} />}
      />
      {textoConfirmacion && <div className="mb-4"><Aviso tipo="exito">{textoConfirmacion}</Aviso></div>}
      {typeof aviso === "string" && <div className="mb-4"><Aviso tipo="error">El borrador se guardó, pero no se pudo enviar: {aviso}</Aviso></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Tarjeta titulo="Datos generales">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Área</dt><dd>{(s.area as { nombre: string } | null)?.nombre}</dd></div>
              <div><dt className="text-slate-500">Centro de costo</dt><dd>{(s.centro as { codigo: string; nombre: string } | null)?.codigo} · {(s.centro as { nombre: string } | null)?.nombre}</dd></div>
              <div><dt className="text-slate-500">Categoría</dt><dd>{(s.categoria as { nombre: string } | null)?.nombre}</dd></div>
              <div><dt className="text-slate-500">Fecha requerida</dt><dd>{s.fecha_requerida ?? "Por definir"}</dd></div>
              <div>
                <dt className="text-slate-500">Tipo de compra</dt>
                <dd>
                  <Etiqueta color={s.prioridad === "URGENTE" ? "rojo" : s.tipo_compra === "RECURRENTE" ? "verde" : s.tipo_compra ? "azul" : "gris"}>{tipoSolicitud(s.prioridad, s.tipo_compra)}</Etiqueta>
                  {(s.criterio as { nombre: string } | null)?.nombre && <span className="block text-xs text-slate-600">{(s.criterio as { nombre: string }).nombre}</span>}
                </dd>
              </div>
              <div><dt className="text-slate-500">Monto estimado</dt><dd className="font-semibold">{Number(s.monto_estimado) === 0 && ["DESCONOCIDO", "EVALUACION"].includes(s.conocimiento_valor) ? "Por determinar (Compras obtendrá referencias)" : dinero(s.monto_estimado, s.moneda)}</dd></div>
              {s.fecha_minima && <div><dt className="text-slate-500">Fecha mínima de compra</dt><dd>{s.fecha_minima}</dd></div>}
            </dl>
            {(s.justificacion_urgencia || s.impacto_no_compra) && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                <p className="font-medium text-amber-900">Justificación de la urgencia</p>
                {s.justificacion_urgencia && <p className="mt-1 whitespace-pre-line text-slate-800">{s.justificacion_urgencia}</p>}
                {s.impacto_no_compra && <p className="mt-1 text-slate-800"><span className="text-slate-600">Si no llega a tiempo:</span> {s.impacto_no_compra}</p>}
              </div>
            )}
          </Tarjeta>

          {(s.origen === "ASISTENTE" || s.licitacion === "REQUIERE" || s.alerta_fragmentacion) && <Requerimiento s={s} />}

          {revision && <AyudaAnalista revision={revision} enRevision={enRevisionAnalista} />}

          <FichaTecnica s={s} />

          <Tarjeta titulo="Líneas">
            <Tabla columnas={["#", "Descripción", "Cantidad", "Precio unit.", "Subtotal"]} vacio={!lineas?.length}>
              {lineas?.map((l) => (
                <tr key={l.id}>
                  <Celda>{l.orden}</Celda>
                  <Celda>{l.descripcion}</Celda>
                  <Celda>{Number(l.cantidad)} {l.unidad}</Celda>
                  <Celda>{dinero(l.precio_estimado, s.moneda)}</Celda>
                  <Celda className="text-right">{dinero(l.subtotal, s.moneda)}</Celda>
                </tr>
              ))}
            </Tabla>
          </Tarjeta>

          <Tarjeta titulo="Documentos adjuntos">
            <Adjuntos entidad="SOLICITUD" registroId={id} pagina={`/solicitudes/${id}`} usuarioId={sesion.usuarioId} puedeAdjuntar={puedeAdjuntar} />
          </Tarjeta>

          {s.estado === "EN_GESTION" && s.comprador_id !== sesion.usuarioId && (esSolicitante || tieneAlguno(sesion, ["APROBADOR"])) && (
            <ValidacionTecnica solicitudId={id} puedeValidar />
          )}

          <AprobacionGerencia s={s} sesion={sesion} />

          <GestionCompra s={s} sesion={sesion} enRevisionAnalista={enRevisionAnalista} />

          <Tarjeta titulo="Historial">
            {historial?.length ? (
              <ol className="space-y-3">
                {historial.map((h) => (
                  <li key={h.id} className="border-l-2 border-blue-200 pl-3 text-sm">
                    <p className="font-medium">{accionHistorial(h.accion)}</p>
                    <p className="text-xs text-slate-500">{fechaHora(h.ocurrido_en)} · {nombreDe.get(h.usuario_id ?? "") ?? "Sistema"}</p>
                    {h.comentario && <p className="mt-1 text-slate-700">“{h.comentario}”</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-slate-500">Aún no se ha enviado.</p>}
          </Tarjeta>
        </div>

        <div className="space-y-6">
          {puedoDecidir && (enRevisionAnalista ? (
            <Tarjeta titulo="Revisión del Analista de Compras"><Decidir id={id} analista preguntas={revision?.preguntas ?? []} /></Tarjeta>
          ) : (
            <Tarjeta titulo={`Su decisión · nivel ${s.nivel_actual} de ${s.niveles_total}`}><Decidir id={id} /></Tarjeta>
          ))}
          {esSolicitante && s.estado === "BORRADOR" && (
            <Tarjeta titulo="Borrador">
              <div className="space-y-3">
                <Link href={`/solicitudes/${id}/editar`} className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">Editar</Link>
                <Enviar id={id} />
              </div>
            </Tarjeta>
          )}

          <Tarjeta titulo="Flujo de aprobación">
            {flujo.length ? (
              <ol className="space-y-3">
                {flujo.map((a) => {
                  const d = DECISIONES[a.decision as keyof typeof DECISIONES];
                  const actual = s.estado === "EN_APROBACION" && a.nivel === s.nivel_actual;
                  return (
                    <li key={a.id} className={`rounded-lg border p-3 text-sm ${actual ? "border-blue-300 bg-blue-50" : "border-slate-200"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">Nivel {a.nivel}</span>
                        <Etiqueta color={d.color}>{d.etiqueta}</Etiqueta>
                      </div>
                      <p className="text-xs text-slate-600">{TIPOS_APROBADOR[a.tipo_aprobador as keyof typeof TIPOS_APROBADOR]}</p>
                      {a.tipo_aprobador === "ANALISTA_COMPRAS" && a.decision === "PENDIENTE" && (
                        <p className="mt-1 text-xs text-slate-700">{(a.aprobador as unknown as Nombre)?.nombre_completo ?? "Sin asignar: la Jefatura de Compras asignará el analista"}</p>
                      )}
                      {a.decidido_en && (
                        <p className="mt-1 text-xs text-slate-500">{(a.aprobador as unknown as Nombre)?.nombre_completo} · {fechaHora(a.decidido_en)}</p>
                      )}
                      {a.comentario && <p className="mt-1 text-slate-700">“{a.comentario}”</p>}
                    </li>
                  );
                })}
              </ol>
            ) : <p className="text-sm text-slate-500">Al enviarla, la revisa y aprueba el Analista de Compras de la categoría.</p>}
          </Tarjeta>

          {puedoAnular && <Tarjeta><Anular id={id} /></Tarjeta>}
          {esSolicitante && (s.estado === "ANULADA" || s.estado === "RECHAZADA") && (
            <Tarjeta titulo="¿Aún necesita esta compra?"><Duplicar id={id} /></Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}
