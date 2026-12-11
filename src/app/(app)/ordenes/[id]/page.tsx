import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero } from "@/lib/solicitudes";
import { ACCIONES_OC, ESTADOS_OC, type EstadoOC } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Adjuntos } from "@/components/Adjuntos";
import { Aviso, Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { AnularOC, BotonImprimir, DecidirOC, EmitirOC } from "./AccionesOC";

export const metadata: Metadata = { title: "Orden de compra" };

const CONFIRMACIONES = {
  GUARDADA: "Borrador guardado. Revise y emita la orden cuando esté lista.",
  EMITIDA: "Orden de compra emitida. Se avisó al solicitante.",
  EN_APROBACION: "La orden supera el monto aprobado: se envió a aprobación de la Jefatura de Compras.",
  APROBADA: "Aprobó la orden de compra: quedó emitida.",
  DEVUELTA: "La orden fue devuelta al comprador para corregirla.",
  ANULADA: "La orden de compra fue anulada.",
} as const;

type Proveedor = { razon_social: string; identificacion: string; contacto: string | null; email: string | null; telefono: string | null; direccion: string | null; ciudad: string | null };

export default async function FichaOC({ params, searchParams }: PageProps<"/ordenes/[id]">) {
  const sesion = await exigirSesion();
  const { id } = await params;
  const { hecho, aviso } = await searchParams;
  const confirmacion = typeof hecho === "string" && Object.hasOwn(CONFIRMACIONES, hecho) ? CONFIRMACIONES[hecho as keyof typeof CONFIRMACIONES] : null;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await crearClienteServidor();
  const [{ data: oc }, { data: lineas }, { data: historial }, { data: porAprobar }] = await Promise.all([
    supabase
      .from("ordenes_compra")
      .select("*, proveedor:proveedores(razon_social, identificacion, contacto, email, telefono, direccion, ciudad), comprador:perfiles!ordenes_compra_comprador_id_fkey(nombre_completo), solicitud:solicitudes(id, codigo, titulo, monto_estimado, moneda), cotizacion:cotizaciones(numero_proveedor, monto, moneda, fecha)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("oc_lineas").select("id, orden, descripcion, cantidad, unidad, precio_unitario, subtotal").eq("oc_id", id).order("orden"),
    supabase.from("historial_estados").select("id, accion, comentario, ocurrido_en, usuario_id").eq("entidad", "OC").eq("registro_id", id).order("ocurrido_en", { ascending: false }),
    supabase.rpc("mis_oc_por_aprobar"),
  ]);
  if (!oc) notFound();

  const estado = oc.estado as EstadoOC;
  const p = oc.proveedor as Proveedor | null;
  const sol = oc.solicitud as { id: string; codigo: string; titulo: string; monto_estimado: number; moneda: string } | null;
  const cot = oc.cotizacion as { numero_proveedor: string | null; monto: number; moneda: string; fecha: string } | null;
  const esComprador = oc.comprador_id === sesion.usuarioId && tieneAlguno(sesion, ["COMPRADOR"]);
  const puedoDecidir = ((porAprobar ?? []) as { oc_id: string }[]).some((x) => x.oc_id === id);
  const puedoAnular = (esComprador && ["BORRADOR", "EN_APROBACION"].includes(estado)) || (tieneAlguno(sesion, ["JEFATURA"]) && estado !== "ANULADA");

  const { data: otras } = esComprador && estado === "BORRADOR" && sol
    ? await supabase.from("ordenes_compra").select("monto_total").eq("solicitud_id", sol.id).neq("id", id).in("estado", ["EMITIDA", "EN_APROBACION"])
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
        acciones={<div className="flex items-center gap-3"><Etiqueta color={ESTADOS_OC[estado].color}>{ESTADOS_OC[estado].etiqueta}</Etiqueta><span className="print:hidden">{estado === "EMITIDA" && <BotonImprimir />}</span></div>}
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
              <div><dt className="text-slate-500">Comprador</dt><dd>{(oc.comprador as { nombre_completo: string } | null)?.nombre_completo}</dd></div>
              <div><dt className="text-slate-500">Emitida</dt><dd>{oc.emitida_en ? fechaHora(oc.emitida_en) : "—"}</dd></div>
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

          <Tarjeta titulo="Documentos adjuntos">
            <Adjuntos entidad="OC" registroId={id} pagina={`/ordenes/${id}`} usuarioId={sesion.usuarioId} puedeAdjuntar={esComprador && estado !== "ANULADA"} />
          </Tarjeta>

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
