import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { hoyEcuador } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { Aviso } from "@/components/ui";
import { FormularioOC } from "../../FormularioOC";
import { datosFormularioOC } from "../../datos";

export const metadata: Metadata = { title: "Editar orden de compra" };

export default async function EditarOC({ params }: PageProps<"/ordenes/[id]/editar">) {
  const sesion = await exigirRol(["COMPRADOR"]);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await crearClienteServidor();
  const [{ data: oc }, { data: lineas }] = await Promise.all([
    supabase.from("ordenes_compra").select("*").eq("id", id).maybeSingle(),
    supabase.from("oc_lineas").select("solicitud_linea_id, descripcion, cantidad, unidad, precio_unitario").eq("oc_id", id).order("orden"),
  ]);
  if (!oc) notFound();
  if (oc.estado !== "BORRADOR" || oc.comprador_id !== sesion.usuarioId) {
    return <Aviso tipo="error">Solo se pueden editar sus órdenes de compra en borrador.</Aviso>;
  }
  const { solicitud, proveedores, cotizaciones, comprometido } = await datosFormularioOC(oc.solicitud_id, id);

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/ordenes/${id}`} className="text-blue-700 hover:underline">← Volver a la orden</Link></p>
      <Encabezado titulo={`Editar ${oc.codigo ?? "orden de compra en borrador"}`} descripcion={`Solicitud ${solicitud?.codigo ?? ""} · ${solicitud?.titulo ?? ""}`} />
      <FormularioOC
        inicial={{
          id, solicitud_id: oc.solicitud_id, proveedor_id: oc.proveedor_id, cotizacion_id: oc.cotizacion_id ?? "",
          fecha_entrega: oc.fecha_entrega ?? "", lugar_entrega: oc.lugar_entrega ?? "", condiciones_pago: oc.condiciones_pago ?? "", observaciones: oc.observaciones ?? "",
          lineas: (lineas ?? []).map((l) => ({ solicitud_linea_id: l.solicitud_linea_id, descripcion: l.descripcion, cantidad: String(Number(l.cantidad)), unidad: l.unidad, precio_unitario: String(Number(l.precio_unitario)) })),
        }}
        proveedores={proveedores}
        cotizaciones={cotizaciones}
        montoAprobado={Number(solicitud?.monto_estimado ?? 0)}
        comprometido={comprometido}
        hoy={hoyEcuador()}
      />
    </>
  );
}
