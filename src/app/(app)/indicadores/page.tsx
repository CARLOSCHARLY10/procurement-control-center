import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero } from "@/lib/solicitudes";
import { periodo } from "@/lib/periodo";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Boton, Campo, Entrada, Tarjeta } from "@/components/ui";
import { BarrasHorizontales, ColumnasMensuales, type Dato } from "@/components/Graficos";

export const metadata: Metadata = { title: "Indicadores y reportes" };

type Indicadores = {
  solicitudes_enviadas: number; monto_aprobado: number; oc_emitidas: number; monto_oc: number; diferencia_vs_aprobado: number;
  dias_aprobacion: number | null; dias_asignacion: number | null; dias_hasta_oc: number | null; dias_entrega: number | null;
  entregas_recibidas: number; entregas_a_tiempo: number; oc_con_retraso_reportado: number; recepciones: number; recepciones_no_conformes: number;
  por_asignar: number; en_gestion: number; oc_por_entregar: number; oc_atrasadas: number;
  por_mes: { mes: string; monto: number; oc: number }[]; por_area: Dato[]; por_categoria: Dato[]; top_proveedores: Dato[]; por_comprador: Dato[];
};

function Indicador({ etiqueta, valor, detalle, href, alerta }: { etiqueta: string; valor: string; detalle?: string; href?: string; alerta?: boolean }) {
  const contenido = (
    <>
      <p className="text-sm text-slate-600">{etiqueta}</p>
      <p className={`mt-1 text-2xl font-bold ${alerta ? "text-red-700" : "text-slate-900"}`}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>}
    </>
  );
  const clase = `block rounded-xl border bg-white p-4 shadow-sm ${alerta ? "border-red-200" : "border-slate-200"}`;
  return href ? <Link href={href} className={`${clase} hover:border-blue-300`}>{contenido}</Link> : <div className={clase}>{contenido}</div>;
}

const dias = (v: number | null) => (v == null ? "—" : `${Number(v).toLocaleString("es-EC")} días`);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");
const sumarDias = (f: string, n: number) => new Date(Date.parse(f) + n * 864e5).toISOString().slice(0, 10);

export default async function PaginaIndicadores({ searchParams }: PageProps<"/indicadores">) {
  const sesion = await exigirRol(["JEFATURA", "AUDITOR", "COMPRADOR"]);
  const veTodo = tieneAlguno(sesion, ["JEFATURA", "AUDITOR"]);
  const sp = await searchParams;
  const { desde, hasta, hoy } = periodo(sp.desde, sp.hasta);
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("indicadores_compras", { p_desde: desde, p_hasta: hasta });
  const i = data as Indicadores | null;
  const q = `desde=${desde}&hasta=${hasta}`;
  const presets = [
    { nombre: "Este mes", desde: `${hoy.slice(0, 8)}01`, hasta: hoy },
    { nombre: "Últimos 90 días", desde: sumarDias(hoy, -89), hasta: hoy },
    { nombre: "Este año", desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy },
    { nombre: "Año anterior", desde: `${Number(hoy.slice(0, 4)) - 1}-01-01`, hasta: `${Number(hoy.slice(0, 4)) - 1}-12-31` },
  ];
  const reportes = [
    { tipo: "solicitudes", nombre: "Solicitudes", detalle: "Con solicitante, área, centro de costo, categoría, montos y tiempos" },
    { tipo: "ordenes", nombre: "Órdenes de compra", detalle: "Con solicitante, centro de costo, categoría, proveedor y situación de entrega" },
    { tipo: "lineas-oc", nombre: "Detalle de líneas de OC", detalle: "Productos, cantidades y precios, con solicitante y centro de costo" },
    { tipo: "recepciones", nombre: "Recepciones", detalle: "Con conformidad, solicitante, centro de costo y categoría" },
    { tipo: "ahorros", nombre: "Ahorros", detalle: "Negociado, vs. presupuesto, vs. histórico y realizado por OC" },
    { tipo: "proveedores", nombre: "Proveedores", detalle: "Listado completo (no depende del periodo)" },
  ];

  return (
    <>
      <Encabezado
        titulo="Indicadores y reportes"
        descripcion={veTodo ? "Datos de toda la empresa. Montos en USD." : "Datos de las compras a su cargo. Montos en USD."}
      />

      <form className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 print:hidden">
        <Campo etiqueta="Desde"><Entrada type="date" name="desde" defaultValue={desde} max={hoy} /></Campo>
        <Campo etiqueta="Hasta"><Entrada type="date" name="hasta" defaultValue={hasta} max={hoy} /></Campo>
        <Boton>Aplicar</Boton>
        <div className="flex flex-wrap gap-2 text-sm">
          {presets.map((p) => (
            <Link key={p.nombre} href={`/indicadores?desde=${p.desde}&hasta=${p.hasta}`}
              className={`rounded-full border px-3 py-1 ${p.desde === desde && p.hasta === hasta ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>
              {p.nombre}
            </Link>
          ))}
        </div>
      </form>

      {error || !i ? <Aviso tipo="error">No se pudieron calcular los indicadores.</Aviso> : (
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Situación actual</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Indicador etiqueta="Solicitudes por asignar analista" valor={String(i.por_asignar)} href="/compras" alerta={i.por_asignar > 0 && veTodo} />
              <Indicador etiqueta="Solicitudes en gestión de compra" valor={String(i.en_gestion)} href="/compras" />
              <Indicador etiqueta="OC pendientes de entrega" valor={String(i.oc_por_entregar)} href="/seguimiento" />
              <Indicador etiqueta="OC con entrega atrasada" valor={String(i.oc_atrasadas)} href="/seguimiento" alerta={i.oc_atrasadas > 0} />
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Periodo {desde} a {hasta}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Indicador etiqueta="Solicitudes enviadas" valor={String(i.solicitudes_enviadas)} />
              <Indicador etiqueta="Monto aprobado" valor={dinero(i.monto_aprobado)} />
              <Indicador etiqueta="Monto en órdenes de compra" valor={dinero(i.monto_oc)} detalle={`${i.oc_emitidas} OC emitidas`} />
              <Indicador
                etiqueta="Diferencia vs. lo aprobado"
                valor={dinero(i.diferencia_vs_aprobado)}
                detalle={Number(i.diferencia_vs_aprobado) >= 0 ? "Se compró por debajo de lo aprobado" : "Se compró por encima de lo aprobado"}
                alerta={Number(i.diferencia_vs_aprobado) < 0}
              />
              <Indicador etiqueta="Entregas a tiempo" valor={pct(i.entregas_a_tiempo, i.entregas_recibidas)} detalle={`${i.entregas_a_tiempo} de ${i.entregas_recibidas} OC recibidas · según la fecha comprometida vigente`} />
              <Indicador etiqueta="OC con retraso reportado" valor={String(i.oc_con_retraso_reportado)} />
              <Indicador etiqueta="Recepciones no conformes" valor={pct(i.recepciones_no_conformes, i.recepciones)} detalle={`${i.recepciones_no_conformes} de ${i.recepciones} recepciones`} alerta={i.recepciones_no_conformes > 0} />
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Tiempos promedio del proceso</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Indicador etiqueta="Envío → aprobación" valor={dias(i.dias_aprobacion)} />
              <Indicador etiqueta="Aprobación → asignación de analista" valor={dias(i.dias_asignacion)} />
              <Indicador etiqueta="Asignación → primera OC emitida" valor={dias(i.dias_hasta_oc)} />
              <Indicador etiqueta="OC emitida → recibida completa" valor={dias(i.dias_entrega)} />
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Tarjeta titulo="Monto en OC por mes"><ColumnasMensuales datos={i.por_mes.map((m) => ({ ...m, monto: Number(m.monto) }))} /></Tarjeta>
            <Tarjeta titulo="Principales proveedores (monto en OC)"><BarrasHorizontales datos={i.top_proveedores.map((d) => ({ ...d, monto: Number(d.monto) }))} columna="Proveedor" /></Tarjeta>
            <Tarjeta titulo="Monto en OC por área"><BarrasHorizontales datos={i.por_area.map((d) => ({ ...d, monto: Number(d.monto) }))} columna="Área" /></Tarjeta>
            <Tarjeta titulo="Monto en OC por categoría"><BarrasHorizontales datos={i.por_categoria.map((d) => ({ ...d, monto: Number(d.monto) }))} columna="Categoría" /></Tarjeta>
            {veTodo && <Tarjeta titulo="Monto en OC por analista"><BarrasHorizontales datos={i.por_comprador.map((d) => ({ ...d, monto: Number(d.monto) }))} columna="Analista de Compras" /></Tarjeta>}
          </div>

          <Tarjeta titulo="Reportes en Excel">
            <a href={`/reportes/completo?${q}`} className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-5 py-4 hover:border-blue-400">
              <span>
                <span className="block text-base font-semibold text-blue-900">⬇ Reporte completo de compras (.xlsx)</span>
                <span className="block text-sm text-blue-900/80">Hoja Resumen con indicadores y desgloses con barras (área, categoría, centro de costo, solicitante, proveedor y analista), más todas las hojas de detalle con filtros y totales.</span>
              </span>
              <span className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white">Descargar</span>
            </a>
            <p className="mb-3 text-sm text-slate-600">O descargue una sola hoja del periodo seleccionado. Cada descarga queda registrada en auditoría.</p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {reportes.map((r) => (
                <li key={r.tipo}>
                  <a href={`/reportes/${r.tipo}?${q}`} className="block rounded-lg border border-slate-200 px-4 py-3 hover:border-blue-300 hover:bg-blue-50">
                    <span className="text-sm font-medium text-blue-800">⬇ {r.nombre}</span>
                    <span className="block text-xs text-slate-500">{r.detalle}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>
      )}
    </>
  );
}
