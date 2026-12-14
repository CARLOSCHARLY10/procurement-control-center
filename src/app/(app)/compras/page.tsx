import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero } from "@/lib/solicitudes";
import { tipoSolicitud } from "@/lib/plazos";
import { Encabezado } from "@/components/Encabezado";
import { EstadoSolicitud } from "@/components/EstadoSolicitud";
import { MarcaLicitacion } from "@/components/MarcaLicitacion";
import { Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";

export const metadata: Metadata = { title: "Gestión de compras" };

type Fila = {
  id: string; codigo: string; titulo: string; estado: string; monto_estimado: number; moneda: string; prioridad: string; tipo_compra: string | null;
  fecha_requerida: string; licitacion?: string; alerta_fragmentacion?: boolean; conocimiento_valor?: string | null; aprobacion_gerencia_requiere_verificar?: boolean; aprobacion_gerencia_verificada_en?: string | null; aprobada_en: string | null; area: { nombre: string } | null; comprador: { nombre_completo: string } | null;
};

const columnas = "id, codigo, titulo, aprobacion_gerencia_requiere_verificar, aprobacion_gerencia_verificada_en, licitacion, alerta_fragmentacion, conocimiento_valor, estado, monto_estimado, moneda, prioridad, tipo_compra, fecha_requerida, aprobada_en, area:areas(nombre), comprador:perfiles!solicitudes_comprador_id_fkey(nombre_completo)";

function TablaSolicitudes({ filas, conComprador }: { filas: Fila[]; conComprador?: boolean }) {
  const cols = ["Código", "Título", "Área", "Monto aprobado", "Tipo de compra", "Fecha requerida", ...(conComprador ? ["Analista de Compras"] : []), "Estado"];
  return (
    <Tabla columnas={cols} vacio={!filas.length}>
      {filas.map((f) => (
        <tr key={f.id}>
          <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/solicitudes/${f.id}`} className="text-blue-800 hover:underline">{f.codigo}</Link></Celda>
          <Celda><Link href={`/solicitudes/${f.id}`} className="hover:underline">{f.titulo}</Link><MarcaLicitacion licitacion={f.licitacion} alerta={f.alerta_fragmentacion} conocimiento={f.conocimiento_valor} />{f.aprobacion_gerencia_requiere_verificar && !f.aprobacion_gerencia_verificada_en && <span className="ml-2"><Etiqueta color="rojo">Verificar aprobación de la gerencia</Etiqueta></span>}</Celda>
          <Celda>{f.area?.nombre}</Celda>
          <Celda className="whitespace-nowrap">{dinero(f.monto_estimado, f.moneda)}</Celda>
          <Celda>{f.prioridad === "URGENTE" ? <Etiqueta color="rojo">Urgente</Etiqueta> : tipoSolicitud(f.prioridad, f.tipo_compra)}</Celda>
          <Celda>{f.fecha_requerida}</Celda>
          {conComprador && <Celda>{f.comprador?.nombre_completo ?? "—"}</Celda>}
          <Celda><EstadoSolicitud estado={f.estado} /></Celda>
        </tr>
      ))}
    </Tabla>
  );
}

export default async function GestionCompras() {
  const sesion = await exigirRol(["JEFATURA", "COMPRADOR", "AUDITOR"]);
  const supabase = await crearClienteServidor();
  const veTodo = tieneAlguno(sesion, ["JEFATURA", "AUDITOR"]);
  const esComprador = tieneAlguno(sesion, ["COMPRADOR"]);

  const [porAsignar, enGestion, mias, ocPorAprobar, sinAnalista] = await Promise.all([
    veTodo ? supabase.from("solicitudes").select(columnas).eq("estado", "APROBADA").order("aprobada_en") : Promise.resolve({ data: [] }),
    veTodo ? supabase.from("solicitudes").select(columnas).eq("estado", "EN_GESTION").order("asignada_en", { ascending: false }).limit(200) : Promise.resolve({ data: [] }),
    esComprador ? supabase.from("solicitudes").select(columnas).eq("estado", "EN_GESTION").eq("comprador_id", sesion.usuarioId).order("fecha_requerida") : Promise.resolve({ data: [] }),
    tieneAlguno(sesion, ["JEFATURA"]) ? supabase.rpc("mis_oc_por_aprobar") : Promise.resolve({ data: [] }),
    tieneAlguno(sesion, ["JEFATURA"]) ? supabase.rpc("solicitudes_sin_analista") : Promise.resolve({ data: [] }),
  ]);
  const idsSinAnalista = ((sinAnalista.data ?? []) as { solicitud_id: string }[]).map((x) => x.solicitud_id);
  const { data: porRevisar } = idsSinAnalista.length
    ? await supabase.from("solicitudes").select(columnas).in("id", idsSinAnalista).order("enviada_en")
    : { data: [] };
  const idsOC = ((ocPorAprobar.data ?? []) as { oc_id: string }[]).map((o) => o.oc_id);
  const { data: ocs } = idsOC.length
    ? await supabase.from("ordenes_compra").select("id, codigo, monto_total, moneda, creado_en, proveedor:proveedores(razon_social), solicitud:solicitudes(codigo, monto_estimado)").in("id", idsOC)
    : { data: [] };

  return (
    <>
      <Encabezado titulo="Gestión de compras" descripcion="Solicitudes por asignar analista, en gestión y órdenes que requieren su decisión." />
      <div className="space-y-6">
        {esComprador && (
          <Tarjeta titulo="Mis solicitudes asignadas"><TablaSolicitudes filas={(mias.data ?? []) as unknown as Fila[]} /></Tarjeta>
        )}
        {tieneAlguno(sesion, ["JEFATURA"]) && (
          <Tarjeta titulo="Por revisar sin analista (asigne quién la revisa y aprueba)"><TablaSolicitudes filas={(porRevisar ?? []) as unknown as Fila[]} /></Tarjeta>
        )}
        {tieneAlguno(sesion, ["JEFATURA"]) && (
          <Tarjeta titulo="Órdenes de compra por aprobar (exceden lo aprobado)">
            <Tabla columnas={["OC", "Solicitud", "Proveedor", "Monto OC", "Aprobado", "Enviada"]} vacio={!ocs?.length}>
              {((ocs ?? []) as unknown as { id: string; codigo: string; monto_total: number; moneda: string; creado_en: string; proveedor: { razon_social: string } | null; solicitud: { codigo: string; monto_estimado: number } | null }[]).map((o) => (
                <tr key={o.id}>
                  <Celda className="font-mono text-xs"><Link href={`/ordenes/${o.id}`} className="text-blue-800 hover:underline">{o.codigo}</Link></Celda>
                  <Celda>{o.solicitud?.codigo}</Celda>
                  <Celda>{o.proveedor?.razon_social}</Celda>
                  <Celda>{dinero(o.monto_total, o.moneda)}</Celda>
                  <Celda>{dinero(o.solicitud?.monto_estimado, o.moneda)}</Celda>
                  <Celda className="text-xs">{fechaHora(o.creado_en)}</Celda>
                </tr>
              ))}
            </Tabla>
          </Tarjeta>
        )}
        {veTodo && (
          <>
            <Tarjeta titulo="Aprobadas por asignar analista o por verificar (compras urgentes)"><TablaSolicitudes filas={(porAsignar.data ?? []) as unknown as Fila[]} /></Tarjeta>
            <Tarjeta titulo="En gestión de compra"><TablaSolicitudes filas={(enGestion.data ?? []) as unknown as Fila[]} conComprador /></Tarjeta>
          </>
        )}
      </div>
    </>
  );
}
