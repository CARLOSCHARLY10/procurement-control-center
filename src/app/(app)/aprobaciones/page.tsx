import type { Metadata } from "next";
import Link from "next/link";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero } from "@/lib/solicitudes";
import { tipoSolicitud } from "@/lib/plazos";
import { Encabezado } from "@/components/Encabezado";
import { MarcaLicitacion } from "@/components/MarcaLicitacion";
import { Celda, Etiqueta, Tabla } from "@/components/ui";

export const metadata: Metadata = { title: "Por revisar y aprobar" };

type Fila = {
  id: string; codigo: string; titulo: string; monto_estimado: number; moneda: string; prioridad: string; tipo_compra: string | null;
  fecha_requerida: string; licitacion?: string; alerta_fragmentacion?: boolean; conocimiento_valor?: string | null; enviada_en: string; nivel_actual: number; niveles_total: number;
  solicitante: { nombre_completo: string } | null; area: { nombre: string } | null; centro: { codigo: string } | null;
};

export default async function BandejaAprobacion() {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { data: pendientes } = await supabase.rpc("mis_aprobaciones_pendientes");
  const ids = ((pendientes ?? []) as { solicitud_id: string }[]).map((p) => p.solicitud_id);
  const { data } = ids.length
    ? await supabase
        .from("solicitudes")
        .select("id, codigo, titulo, licitacion, alerta_fragmentacion, conocimiento_valor, monto_estimado, moneda, prioridad, tipo_compra, fecha_requerida, enviada_en, nivel_actual, niveles_total, solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo), area:areas(nombre), centro:centros_costo(codigo)")
        .in("id", ids)
        .order("enviada_en")
    : { data: [] };
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado titulo="Por revisar y aprobar" descripcion="Solicitudes que esperan su decisión, de la más antigua a la más reciente. Ábrala para revisarla con la ayuda de Compras." />
      <Tabla columnas={["Código", "Título", "Solicitante", "Área · CC", "Monto", "Tipo de compra", "Nivel", "Enviada"]} vacio={!filas.length}>
        {filas.map((f) => (
          <tr key={f.id}>
            <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/solicitudes/${f.id}`} className="text-blue-800 hover:underline">{f.codigo}</Link></Celda>
            <Celda><Link href={`/solicitudes/${f.id}`} className="hover:underline">{f.titulo}</Link><MarcaLicitacion licitacion={f.licitacion} alerta={f.alerta_fragmentacion} conocimiento={f.conocimiento_valor} /></Celda>
            <Celda>{f.solicitante?.nombre_completo}</Celda>
            <Celda>{f.area?.nombre} · {f.centro?.codigo}</Celda>
            <Celda className="whitespace-nowrap text-right">{dinero(f.monto_estimado, f.moneda)}</Celda>
            <Celda>{f.prioridad === "URGENTE" ? <Etiqueta color="rojo">Urgente</Etiqueta> : tipoSolicitud(f.prioridad, f.tipo_compra)}</Celda>
            <Celda>{f.nivel_actual} de {f.niveles_total}</Celda>
            <Celda className="whitespace-nowrap">{fechaHora(f.enviada_en)}</Celda>
          </tr>
        ))}
      </Tabla>
    </>
  );
}
