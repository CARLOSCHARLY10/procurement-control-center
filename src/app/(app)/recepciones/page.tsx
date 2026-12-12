import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero, hoyEcuador } from "@/lib/solicitudes";
import { diasAtraso, ESTADOS_OC, type EstadoOC } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";

export const metadata: Metadata = { title: "Recepciones" };

type OC = {
  id: string; codigo: string; estado: EstadoOC; monto_total: number; moneda: string; fecha_entrega: string | null;
  proveedor: { razon_social: string } | null; solicitud: { codigo: string; titulo: string } | null;
};

export default async function Recepciones() {
  const sesion = await exigirRol(["SOLICITANTE", "APROBADOR"]);
  const supabase = await crearClienteServidor();
  const hoy = hoyEcuador();
  const { data: pendientes } = await supabase.rpc("mis_recepciones_pendientes");
  const ids = ((pendientes ?? []) as { oc_id: string }[]).map((p) => p.oc_id);
  const [{ data: ocs }, { data: mias }] = await Promise.all([
    ids.length
      ? supabase.from("ordenes_compra").select("id, codigo, estado, monto_total, moneda, fecha_entrega, proveedor:proveedores(razon_social), solicitud:solicitudes(codigo, titulo)").in("id", ids).order("fecha_entrega", { nullsFirst: false })
      : Promise.resolve({ data: [] }),
    supabase.from("recepciones").select("id, codigo, fecha_recepcion, conforme, oc:ordenes_compra(id, codigo, proveedor:proveedores(razon_social))").eq("recibido_por", sesion.usuarioId).order("registrado_en", { ascending: false }).limit(50),
  ]);
  const lista = (ocs ?? []) as unknown as OC[];
  const historial = (mias ?? []) as unknown as { id: string; codigo: string; fecha_recepcion: string; conforme: boolean; oc: { id: string; codigo: string; proveedor: { razon_social: string } | null } | null }[];

  return (
    <>
      <Encabezado titulo="Recepciones" descripcion="Confirme lo que llegó de las órdenes de compra de su área. Abra la orden y registre lo recibido." />
      <div className="space-y-6">
        <Tarjeta titulo="Pendientes de recibir">
          <Tabla columnas={["OC", "Solicitud", "Proveedor", "Monto", "Entrega prevista", "Estado"]} vacio={!lista.length}>
            {lista.map((o) => {
              const atraso = diasAtraso(o.fecha_entrega, hoy);
              return (
                <tr key={o.id}>
                  <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/ordenes/${o.id}`} className="text-blue-800 hover:underline">{o.codigo}</Link></Celda>
                  <Celda>{o.solicitud?.codigo}<p className="text-xs text-slate-500">{o.solicitud?.titulo}</p></Celda>
                  <Celda>{o.proveedor?.razon_social}</Celda>
                  <Celda className="whitespace-nowrap">{dinero(o.monto_total, o.moneda)}</Celda>
                  <Celda className="whitespace-nowrap">{o.fecha_entrega ?? "—"}{atraso > 0 && <p><Etiqueta color="rojo">Atrasada {atraso} d</Etiqueta></p>}</Celda>
                  <Celda><Etiqueta color={ESTADOS_OC[o.estado].color}>{ESTADOS_OC[o.estado].etiqueta}</Etiqueta></Celda>
                </tr>
              );
            })}
          </Tabla>
        </Tarjeta>
        <Tarjeta titulo="Recepciones que registré">
          <Tabla columnas={["Recepción", "OC", "Proveedor", "Fecha", "Resultado"]} vacio={!historial.length}>
            {historial.map((r) => (
              <tr key={r.id}>
                <Celda className="font-mono text-xs">{r.codigo}</Celda>
                <Celda className="font-mono text-xs">{r.oc && <Link href={`/ordenes/${r.oc.id}`} className="text-blue-800 hover:underline">{r.oc.codigo}</Link>}</Celda>
                <Celda>{r.oc?.proveedor?.razon_social}</Celda>
                <Celda>{r.fecha_recepcion}</Celda>
                <Celda>{r.conforme ? <Etiqueta color="verde">Conforme</Etiqueta> : <Etiqueta color="rojo">No conforme</Etiqueta>}</Celda>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      </div>
    </>
  );
}
