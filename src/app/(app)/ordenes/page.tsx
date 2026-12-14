import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero } from "@/lib/solicitudes";
import { ESTADOS_OC, type EstadoOC } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Boton, Celda, Etiqueta, Selector, Tabla } from "@/components/ui";

export const metadata: Metadata = { title: "Órdenes de compra" };

type Fila = {
  id: string; codigo: string | null; estado: EstadoOC; monto_total: number; moneda: string; creado_en: string; emitida_en: string | null;
  proveedor: { razon_social: string } | null; solicitud: { codigo: string; titulo: string } | null; comprador: { nombre_completo: string } | null;
};

export default async function ListaOC({ searchParams }: PageProps<"/ordenes">) {
  await exigirRol(["JEFATURA", "COMPRADOR", "AUDITOR", "SOLICITANTE", "APROBADOR"]);
  const { estado } = await searchParams;
  const supabase = await crearClienteServidor();
  // RLS limita qué órdenes ve cada usuario
  let consulta = supabase
    .from("ordenes_compra")
    .select("id, codigo, estado, monto_total, moneda, creado_en, emitida_en, proveedor:proveedores(razon_social), solicitud:solicitudes(codigo, titulo), comprador:perfiles!ordenes_compra_comprador_id_fkey(nombre_completo)")
    .order("creado_en", { ascending: false })
    .limit(200);
  if (typeof estado === "string" && estado in ESTADOS_OC) consulta = consulta.eq("estado", estado);
  const { data } = await consulta;
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado titulo="Órdenes de compra" descripcion="Órdenes que usted puede consultar según su rol." />
      <form className="mb-4 flex gap-2">
        <Selector name="estado" defaultValue={typeof estado === "string" ? estado : ""} aria-label="Estado" className="max-w-xs">
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS_OC).map(([k, v]) => <option key={k} value={k}>{v.etiqueta}</option>)}
        </Selector>
        <Boton variante="secundario">Filtrar</Boton>
      </form>
      <Tabla columnas={["OC", "Solicitud", "Proveedor", "Analista de Compras", "Monto", "Estado", "Fecha"]} vacio={!filas.length}>
        {filas.map((o) => (
          <tr key={o.id}>
            <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/ordenes/${o.id}`} className="text-blue-800 hover:underline">{o.codigo ?? "Borrador"}</Link></Celda>
            <Celda>{o.solicitud?.codigo}<p className="text-xs text-slate-500">{o.solicitud?.titulo}</p></Celda>
            <Celda>{o.proveedor?.razon_social}</Celda>
            <Celda>{o.comprador?.nombre_completo}</Celda>
            <Celda className="whitespace-nowrap">{dinero(o.monto_total, o.moneda)}</Celda>
            <Celda><Etiqueta color={ESTADOS_OC[o.estado].color}>{ESTADOS_OC[o.estado].etiqueta}</Etiqueta></Celda>
            <Celda className="whitespace-nowrap text-xs">{fechaHora(o.emitida_en ?? o.creado_en)}</Celda>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
