import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero, hoyEcuador } from "@/lib/solicitudes";
import { diasAtraso, ESTADOS_OC, ESTADOS_POR_ENTREGAR, TIPOS_SEGUIMIENTO, type EstadoOC, type TipoSeguimiento } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Celda, Etiqueta, Tabla } from "@/components/ui";

export const metadata: Metadata = { title: "Seguimiento de entregas" };

type OC = {
  id: string; codigo: string; estado: EstadoOC; monto_total: number; moneda: string; fecha_entrega: string | null; emitida_en: string;
  proveedor: { razon_social: string } | null; solicitud: { codigo: string } | null; comprador: { nombre_completo: string } | null;
  seguimientos: { tipo: TipoSeguimiento; comentario: string; registrado_en: string }[];
};

export default async function Seguimiento() {
  const sesion = await exigirRol(["COMPRADOR", "JEFATURA", "AUDITOR"]);
  const supabase = await crearClienteServidor();
  const hoy = hoyEcuador();
  let consulta = supabase
    .from("ordenes_compra")
    .select("id, codigo, estado, monto_total, moneda, fecha_entrega, emitida_en, proveedor:proveedores(razon_social), solicitud:solicitudes(codigo), comprador:perfiles!ordenes_compra_comprador_id_fkey(nombre_completo), seguimientos:oc_seguimientos(tipo, comentario, registrado_en)")
    .in("estado", ESTADOS_POR_ENTREGAR)
    .order("fecha_entrega", { nullsFirst: false })
    .limit(300);
  // El comprador ve sus órdenes; Jefatura y Auditor ven todas (además lo limita RLS)
  if (!tieneAlguno(sesion, ["JEFATURA", "AUDITOR"])) consulta = consulta.eq("comprador_id", sesion.usuarioId);
  const { data } = await consulta;
  const ocs = ((data ?? []) as unknown as OC[]).map((o) => ({ ...o, atraso: diasAtraso(o.fecha_entrega, hoy) }));
  const atrasadas = ocs.filter((o) => o.atraso > 0).length;

  return (
    <>
      <Encabezado titulo="Seguimiento de entregas" descripcion="Órdenes emitidas pendientes de entrega, de la fecha más próxima a la más lejana." />
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-600">Pendientes de entrega</p><p className="text-3xl font-bold">{ocs.length}</p></div>
        <div className="rounded-xl border border-red-200 bg-white p-4"><p className="text-sm text-red-700">Atrasadas</p><p className="text-3xl font-bold text-red-700">{atrasadas}</p></div>
        <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-600">Sin fecha de entrega</p><p className="text-3xl font-bold">{ocs.filter((o) => !o.fecha_entrega).length}</p></div>
      </div>
      <Tabla columnas={["OC", "Proveedor", "Analista de Compras", "Monto", "Entrega prevista", "Estado", "Última novedad"]} vacio={!ocs.length}>
        {ocs.map((o) => {
          const ultima = [...o.seguimientos].sort((a, b) => b.registrado_en.localeCompare(a.registrado_en))[0];
          return (
            <tr key={o.id} className={o.atraso > 0 ? "bg-red-50/50" : undefined}>
              <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/ordenes/${o.id}`} className="text-blue-800 hover:underline">{o.codigo}</Link><p className="text-slate-500">{o.solicitud?.codigo}</p></Celda>
              <Celda>{o.proveedor?.razon_social}</Celda>
              <Celda>{o.comprador?.nombre_completo}</Celda>
              <Celda className="whitespace-nowrap">{dinero(o.monto_total, o.moneda)}</Celda>
              <Celda className="whitespace-nowrap">{o.fecha_entrega ?? "—"}{o.atraso > 0 && <p><Etiqueta color="rojo">Atrasada {o.atraso} d</Etiqueta></p>}</Celda>
              <Celda><Etiqueta color={ESTADOS_OC[o.estado].color}>{ESTADOS_OC[o.estado].etiqueta}</Etiqueta></Celda>
              <Celda className="text-xs">{ultima ? <><strong>{TIPOS_SEGUIMIENTO[ultima.tipo]}</strong><p className="text-slate-600">{ultima.comentario}</p></> : <span className="text-slate-400">—</span>}</Celda>
            </tr>
          );
        })}
      </Tabla>
    </>
  );
}
