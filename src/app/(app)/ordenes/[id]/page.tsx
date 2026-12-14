import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero } from "@/lib/solicitudes";
import { ACCIONES_OC, diasAtraso, ESTADOS_COMPROMETIDOS, ESTADOS_OC, ESTADOS_POR_ENTREGAR, TIPOS_SEGUIMIENTO, type EstadoOC, type TipoSeguimiento } from "@/lib/compras";
import { hoyEcuador } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { Adjuntos } from "@/components/Adjuntos";
import { Aviso, Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { AnularOC, BotonImprimir, DecidirOC, EmitirOC } from "./AccionesOC";
import { CerrarOC, RegistrarRecepcion, RegistrarSeguimiento } from "./FormulariosEntrega";
import { AhorroOC } from "./AhorroOC";

export const metadata: Metadata = { title: "Orden de compra" };

const CONFIRMACIONES = {
  GUARDADA: "Borrador guardado. Revise y emita la orden cuando esté lista.",
  EMITIDA: "Orden de compra emitida. Se avisó al solicitante.",
  EN_APROBACION: "La orden supera el monto aprobado: se envió a aprobación de la Jefatura de Compras.",
  APROBADA: "Aprobó la orden de compra: quedó emitida.",
  DEVUELTA: "La orden fue devuelta al analista para corregirla.",
  ANULADA: "La orden de compra fue anulada.",
  RECIBIDA: "Recepción registrada: la orden quedó recibida completa. Se avisó al analista.",
  RECEPCION_PARCIAL: "Recepción parcial registrada. Se avisó al analista.",
  CERRADA: "La orden de compra quedó cerrada.",
  CERRADA_CON_SOLICITUD: "La orden de compra quedó cerrada. Como era la última y todo se recibió, la solicitud también se cerró automáticamente y se avisó al solicitante.",
} as const;

type Proveedor = { razon_social: string; identificacion: string; contacto: string | null; email: string | null; telefono: string | null; direccion: string | null; ciudad: string | null };

export default async function FichaOC({ params, searchParams }: PageProps<"/ordenes/[id]">) {
  const sesion = await exigirSesion();
  const { id } = await params;
  const { hecho, aviso } = await searchParams;
  const confirmacion = typeof hecho === "string" && Object.hasOwn(CONFIRMACIONES, hecho) ? CONFIRMACIONES[hecho as keyof typeof CONFIRMACIONES] : null;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await crearClienteServidor();
  const [{ data: oc }, { data: lineas }, { data: historial }, { data: porAprobar }, { data: porRecibir }, { data: pendientes }, { data: recepciones }, { data: seguimientos }] = await Promise.all([
    supabase
      .from("ordenes_compra")
      .select("*, proveedor:proveedores(razon_social, identificacion, contacto, email, telefono, direccion, ciudad), comprador:perfiles!ordenes_compra_comprador_id_fkey(nombre_completo), solicitud:solicitudes(id, codigo, titulo, monto_estimado, moneda), cotizacion:cotizaciones(numero_proveedor, monto, moneda, fecha)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("oc_lineas").select("id, orden, descripcion, cantidad, unidad, precio_unitario, subtotal").eq("oc_id", id).order("orden"),
    supabase.from("historial_estados").select("id, accion, comentario, ocurrido_en, usuario_id").eq("entidad", "OC").eq("registro_id", id).order("ocurrido_en", { ascending: false }),
    supabase.rpc("mis_oc_por_aprobar"),
    supabase.rpc("mis_recepciones_pendientes"),
    supabase.rpc("oc_pendientes", { p_oc: id }),
    supabase.from("recepciones").select("id, codigo, fecha_recepcion, conforme, observaciones, recibido_por, registrado_en, receptor:perfiles!recepciones_recibido_por_fkey(nombre_completo), lineas:recepcion_lineas(id, cantidad, observacion, linea:oc_lineas(descripcion, unidad))").eq("oc_id", id).order("registrado_en"),
    supabase.from("oc_seguimientos").select("id, tipo, comentario, fecha_entrega_nueva, registrado_en, autor:perfiles!oc_seguimientos_registrado_por_fkey(nombre_completo)").eq("oc_id", id).order("registrado_en", { ascending: false }),
  ]);
  if (!oc) notFound();

  const estado = oc.estado as EstadoOC;
  const p = oc.proveedor as Proveedor | null;
  const sol = oc.solicitud as { id: string; codigo: string; titulo: string; monto_estimado: number; moneda: string } | null;
  const cot = oc.cotizacion as { numero_proveedor: string | null; monto: number; moneda: string; fecha: string } | null;
  const esComprador = oc.comprador_id === sesion.usuarioId && tieneAlguno(sesion, ["COMPRADOR"]);
  const puedoDecidir = ((porAprobar ?? []) as { oc_id: string }[]).some((x) => x.oc_id === id);
  const puedoAnular = (esComprador && ["BORRADOR", "EN_APROBACION"].includes(estado)) || (tieneAlguno(sesion, ["JEFATURA"]) && ["BORRADOR", "EN_APROBACION", "EMITIDA"].includes(estado));
  const puedoRecibir = ((porRecibir ?? []) as { oc_id: string }[]).some((x) => x.oc_id === id);
  const gestionaEntrega = esComprador || tieneAlguno(sesion, ["JEFATURA"]);
  const hoy = hoyEcuador();
  const atraso = ESTADOS_POR_ENTREGAR.includes(estado) ? diasAtraso(oc.fecha_entrega, hoy) : 0;
  const listaPendientes = ((pendientes ?? []) as { oc_linea_id: string; descripcion: string; unidad: string; cantidad: number; recibido: number; pendiente: number }[]);
  const recs = (recepciones ?? []) as unknown as {
    id: string; codigo: string; fecha_recepcion: string; conforme: boolean; observaciones: string | null; recibido_por: string; registrado_en: string;
    receptor: { nombre_completo: string } | null; lineas: { id: string; cantidad: number; observacion: string | null; linea: { descripcion: string; unidad: string } | null }[];
  }[];
  const segs = (seguimientos ?? []) as unknown as { id: string; tipo: TipoSeguimiento; comentario: string; fecha_entrega_nueva: string | null; registrado_en: string; autor: { nombre_completo: string } | null }[];
  const emitidaEn = oc.emitida_en ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date(oc.emitida_en)) : hoy;

  const { data: otras } = esComprador && estado === "BORRADOR" && sol
    ? await supabase.from("ordenes_compra").select("monto_total").eq("solicitud_id", sol.id).neq("id", id).in("estado", ESTADOS_COMPROMETIDOS)
    : { data: [] };
  const excede = (otras ?? []).reduce((t, o) => t + Number(o.monto_total), 0) + Number(oc.monto_total) > Number(sol?.monto_estimado ?? 0);

  const ids = [...new Set((historial ?? []).map((h) => h.usuario_id).filter(Boolean))] as string[];
  const { data: actores } = ids.length ? await supabase.from("perfiles").select("id, nombre_completo").in("id", ids) : { data: [] };
  const nombreDe = new Map((actores ?? []).map((a) => [a.id, a.nombre_completo]));

  return (
    <>
      <p className="mb-2 text-sm print:hidden"><Link href="/ordenes" className="text-blue-700 hover:underline">← Órdenes de compra</Link></p>
      <Encabezado
        titulo={`${oc.codigo ?? "Orden de compra (borrador)"}`}
        descripcion={`Solicitud ${sol?.codigo ?? ""} · ${sol?.titulo ?? ""}`}
        acciones={<div className="flex items-center gap-3">{atraso > 0 && <Etiqueta color="rojo">Atrasada {atraso} {atraso === 1 ? "día" : "días"}</Etiqueta>}<Etiqueta color={ESTADOS_OC[estado].color}>{ESTADOS_OC[estado].etiqueta}</Etiqueta><span className="print:hidden">{ESTADOS_COMPROMETIDOS.includes(estado) && estado !== "EN_APROBACION" && <BotonImprimir />}</span></div>}
      />
      {confirmacion && <div className="mb-4 print:hidden"><Aviso tipo="exito">{confirmacion}</Aviso></div>}
      {typeof aviso === "string" && <div className="mb-4 print:hidden"><Aviso tipo="error">El borrador se guardó, pero no se pudo emitir: {aviso}</Aviso></div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Tarjeta titulo="Proveedor y condiciones">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Proveedor</dt><dd className="font-medium">{p?.razon_social}</dd><dd className="text-xs text-slate-500">{p?.identificacion}</dd></div>
              <div><dt className="text-slate-500">Contacto</dt><dd>{[p?.contacto, p?.email, p?.telefono].filter(Boolean).join(" · ") || "—"}</dd></div>
              <div><dt className="text-slate-500">Fecha de entrega</dt><dd>{oc.fecha_entrega ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Condiciones de pago</dt><dd>{oc.condiciones_pago ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Lugar de entrega</dt><dd>{oc.lugar_entrega ?? "—"}</dd></div>
              <div><dt className="text-slate-500">Cotización de respaldo</dt><dd>{cot ? `${cot.numero_proveedor ? `N.º ${cot.numero_proveedor} · ` : ""}${dinero(cot.monto, cot.moneda)} · ${cot.fecha}` : "—"}</dd></div>
              <div><dt className="text-slate-500">Analista de Compras</dt><dd>{(oc.comprador as { nombre_completo: string } | null)?.nombre_completo}</dd></div>
              <div><dt className="text-slate-500">Emitida</dt><dd>{oc.emitida_en ? fechaHora(oc.emitida_en) : "—"}</dd></div>
              {oc.recibida_en && <div><dt className="text-slate-500">Recibida completa</dt><dd>{fechaHora(oc.recibida_en)}</dd></div>}
              {oc.cerrada_en && <div><dt className="text-slate-500">Cerrada</dt><dd>{fechaHora(oc.cerrada_en)}</dd></div>}
              {oc.observaciones && <div className="sm:col-span-2"><dt className="text-slate-500">Observaciones</dt><dd className="whitespace-pre-line">{oc.observaciones}</dd></div>}
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Líneas">
            <Tabla columnas={["#", "Descripción", "Cantidad", "Precio unit.", "Subtotal"]} vacio={!lineas?.length}>
              {lineas?.map((l) => (
                <tr key={l.id}>
                  <Celda>{l.orden}</Celda>
                  <Celda>{l.descripcion}</Celda>
                  <Celda>{Number(l.cantidad)} {l.unidad}</Celda>
                  <Celda>{dinero(l.precio_unitario, oc.moneda)}</Celda>
                  <Celda className="text-right">{dinero(l.subtotal, oc.moneda)}</Celda>
                </tr>
              ))}
            </Tabla>
            <p className="mt-3 text-right text-sm">Total: <strong>{dinero(oc.monto_total, oc.moneda)}</strong></p>
            {sol && <p className="text-right text-xs text-slate-500">Monto aprobado en la solicitud: {dinero(sol.monto_estimado, sol.moneda)}</p>}
          </Tarjeta>

          {ESTADOS_COMPROMETIDOS.includes(estado) && estado !== "EN_APROBACION" && (
            <Tarjeta titulo="Recepción">
              <div className="space-y-4">
                <Tabla columnas={["Descripción", "Pedido", "Recibido", "Pendiente"]} vacio={!listaPendientes.length}>
                  {listaPendientes.map((l) => (
                    <tr key={l.oc_linea_id}>
                      <Celda>{l.descripcion}</Celda>
                      <Celda>{Number(l.cantidad)} {l.unidad}</Celda>
                      <Celda>{Number(l.recibido)}</Celda>
                      <Celda className={Number(l.pendiente) > 0 ? "font-semibold text-amber-700" : "text-emerald-700"}>{Number(l.pendiente)}</Celda>
                    </tr>
                  ))}
                </Tabla>
                {recs.map((r) => (
                  <div key={r.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium"><span className="font-mono text-xs">{r.codigo}</span> · recibido el {r.fecha_recepcion} por {r.receptor?.nombre_completo}</p>
                      {r.conforme ? <Etiqueta color="verde">Conforme</Etiqueta> : <Etiqueta color="rojo">No conforme</Etiqueta>}
                    </div>
                    <ul className="mt-1 list-disc pl-5 text-slate-700">
                      {r.lineas.map((x) => <li key={x.id}>{Number(x.cantidad)} {x.linea?.unidad} · {x.linea?.descripcion}{x.observacion ? ` — ${x.observacion}` : ""}</li>)}
                    </ul>
                    {r.observaciones && <p className="mt-1 text-slate-700">“{r.observaciones}”</p>}
                    <div className="mt-2">
                      <Adjuntos entidad="RECEPCION" registroId={r.id} pagina={`/ordenes/${id}`} usuarioId={sesion.usuarioId} puedeAdjuntar={r.recibido_por === sesion.usuarioId && estado !== "CERRADA"} compacto />
                    </div>
                  </div>
                ))}
                {puedoRecibir && listaPendientes.some((l) => Number(l.pendiente) > 0) && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-4">
                    <h3 className="mb-3 text-sm font-semibold">Confirmar lo recibido</h3>
                    <RegistrarRecepcion
                      ocId={id}
                      hoy={hoy}
                      minimo={emitidaEn}
                      pendientes={listaPendientes.filter((l) => Number(l.pendiente) > 0).map((l) => ({ oc_linea_id: l.oc_linea_id, descripcion: l.descripcion, unidad: l.unidad, pendiente: Number(l.pendiente) }))}
                    />
                  </div>
                )}
              </div>
            </Tarjeta>
          )}

          {(segs.length > 0 || (gestionaEntrega && ESTADOS_POR_ENTREGAR.includes(estado))) && (
            <Tarjeta titulo="Seguimiento de la entrega">
              {segs.length ? (
                <ol className="mb-4 space-y-3">
                  {segs.map((g) => (
                    <li key={g.id} className={`border-l-2 pl-3 text-sm ${g.tipo === "RETRASO" ? "border-red-300" : "border-blue-200"}`}>
                      <p className="font-medium">{TIPOS_SEGUIMIENTO[g.tipo]}{g.fecha_entrega_nueva ? ` · nueva fecha ${g.fecha_entrega_nueva}` : ""}</p>
                      <p className="text-xs text-slate-500">{fechaHora(g.registrado_en)} · {g.autor?.nombre_completo}</p>
                      <p className="mt-1 text-slate-700">{g.comentario}</p>
                    </li>
                  ))}
                </ol>
              ) : <p className="mb-4 text-sm text-slate-500">Sin novedades registradas.</p>}
              {gestionaEntrega && ESTADOS_POR_ENTREGAR.includes(estado) && (
                <details className="rounded-lg border border-dashed border-slate-300 p-3 print:hidden">
                  <summary className="cursor-pointer text-sm font-medium text-blue-800">+ Registrar novedad</summary>
                  <div className="mt-3"><RegistrarSeguimiento ocId={id} hoy={hoy} /></div>
                </details>
              )}
            </Tarjeta>
          )}

          <Tarjeta titulo="Documentos adjuntos">
            <Adjuntos entidad="OC" registroId={id} pagina={`/ordenes/${id}`} usuarioId={sesion.usuarioId} puedeAdjuntar={esComprador && !["ANULADA", "CERRADA"].includes(estado)} />
          </Tarjeta>

          {["EMITIDA", "RECEPCION_PARCIAL", "RECIBIDA", "CERRADA"].includes(estado) && sol && (esComprador || tieneAlguno(sesion, ["JEFATURA", "AUDITOR"])) && (
            <div className="print:hidden">
              <AhorroOC
                ocId={id} solicitudId={sol.id} montoAprobado={Number(sol.monto_estimado)} montoOC={Number(oc.monto_total)}
                cotizacionId={oc.cotizacion_id} esComprador={esComprador} esJefatura={tieneAlguno(sesion, ["JEFATURA"])} usuarioId={sesion.usuarioId}
              />
            </div>
          )}

          <Tarjeta titulo="Historial">
            {historial?.length ? (
              <ol className="space-y-3">
                {historial.map((h) => (
                  <li key={h.id} className="border-l-2 border-blue-200 pl-3 text-sm">
                    <p className="font-medium">{ACCIONES_OC[h.accion] ?? h.accion}</p>
                    <p className="text-xs text-slate-500">{fechaHora(h.ocurrido_en)} · {nombreDe.get(h.usuario_id ?? "") ?? "Sistema"}</p>
                    {h.comentario && <p className="mt-1 text-slate-700">“{h.comentario}”</p>}
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-slate-500">Aún no se ha emitido.</p>}
          </Tarjeta>
        </div>

        <div className="space-y-6 print:hidden">
          {esComprador && estado === "BORRADOR" && (
            <Tarjeta titulo="Borrador">
              <div className="space-y-3">
                <Link href={`/ordenes/${id}/editar`} className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">Editar</Link>
                <EmitirOC id={id} excede={excede} />
              </div>
            </Tarjeta>
          )}
          {puedoDecidir && <Tarjeta titulo="Su decisión (excede lo aprobado)"><DecidirOC id={id} /></Tarjeta>}
          {gestionaEntrega && ["RECIBIDA", "RECEPCION_PARCIAL"].includes(estado) && (
            <Tarjeta titulo="Cierre">
              <p className="mb-3 text-sm text-slate-600">
                {estado === "RECIBIDA"
                  ? "Todo fue recibido. Al cerrar la orden, si es la última de la solicitud, la solicitud también se cerrará automáticamente."
                  : "Si el saldo pendiente no llegará, puede cerrar la orden indicando el motivo. En ese caso la solicitud se cierra manualmente."}
              </p>
              <CerrarOC id={id} conSaldo={estado === "RECEPCION_PARCIAL"} />
            </Tarjeta>
          )}
          {sol && (
            <Tarjeta titulo="Solicitud">
              <Link href={`/solicitudes/${sol.id}`} className="text-sm text-blue-800 hover:underline">{sol.codigo} · {sol.titulo}</Link>
            </Tarjeta>
          )}
          {puedoAnular && <Tarjeta><AnularOC id={id} /></Tarjeta>}
        </div>
      </div>
    </>
  );
}
