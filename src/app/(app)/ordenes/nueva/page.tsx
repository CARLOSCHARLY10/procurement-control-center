import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { hoyEcuador } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { Aviso } from "@/components/ui";
import { FormularioOC } from "../FormularioOC";
import { datosFormularioOC } from "../datos";

export const metadata: Metadata = { title: "Nueva orden de compra" };

export default async function NuevaOC({ searchParams }: PageProps<"/ordenes/nueva">) {
  const sesion = await exigirRol(["COMPRADOR"]);
  const { solicitud: sid } = await searchParams;
  if (typeof sid !== "string" || !z.uuid().safeParse(sid).success) notFound();
  const { solicitud, proveedores, cotizaciones, comprometido } = await datosFormularioOC(sid);
  if (!solicitud) notFound();
  if (solicitud.estado !== "EN_GESTION" || solicitud.comprador_id !== sesion.usuarioId) {
    return <Aviso tipo="error">Solo el analista de compras asignado puede crear órdenes de compra para esta solicitud.</Aviso>;
  }
  const supabase = await crearClienteServidor();
  const [{ data: lineas }, { data: adjudicadas }] = await Promise.all([
    supabase.from("solicitud_lineas").select("id, descripcion, cantidad, unidad, precio_estimado").eq("solicitud_id", sid).order("orden"),
    supabase.from("cotizaciones").select("id, proveedor_id, condiciones_pago").eq("solicitud_id", sid).eq("adjudicada", true).eq("activo", true),
  ]);
  // Si hay una sola oferta adjudicada, la OC parte de ella
  const adj = adjudicadas?.length === 1 ? adjudicadas[0] : null;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/solicitudes/${sid}`} className="text-blue-700 hover:underline">← {solicitud.codigo}</Link></p>
      <Encabezado titulo="Nueva orden de compra" descripcion={`Para la solicitud ${solicitud.codigo} · ${solicitud.titulo}. El código OC se asigna al emitirla.`} />
      {!proveedores.length && <div className="mb-4"><Aviso tipo="error">No hay proveedores activos. Regístrelos en <Link href="/proveedores" className="underline">Proveedores</Link>.</Aviso></div>}
      <FormularioOC
        inicial={{
          solicitud_id: sid, proveedor_id: adj?.proveedor_id ?? "", cotizacion_id: adj?.id ?? "", fecha_entrega: "", lugar_entrega: "",
          condiciones_pago: adj?.condiciones_pago ?? "", observaciones: "",
          lineas: (lineas ?? []).map((l) => ({ solicitud_linea_id: l.id, descripcion: l.descripcion, cantidad: String(Number(l.cantidad)), unidad: l.unidad, precio_unitario: String(Number(l.precio_estimado)) })),
        }}
        proveedores={proveedores}
        cotizaciones={cotizaciones}
        montoAprobado={Number(solicitud.monto_estimado)}
        comprometido={comprometido}
        hoy={hoyEcuador()}
      />
    </>
  );
}
