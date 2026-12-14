import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero } from "@/lib/solicitudes";
import { periodo } from "@/lib/periodo";
import { ESTADOS_AHORRO, porcentaje, type EstadoAhorro } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Boton, Campo, Celda, Entrada, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { BarrasHorizontales, type Dato } from "@/components/Graficos";

export const metadata: Metadata = { title: "Ahorros" };

type Fila = {
  id: string; oc_id: string; oc_codigo: string; oc_estado: string; solicitud_codigo: string; proveedor: string; comprador: string | null;
  categoria: string | null; area: string | null; presupuesto: number; precio_inicial: number; precio_final: number; precio_historico: number | null;
  ahorro_negociado: number; ahorro_presupuesto: number; ahorro_historico: number | null; ahorro_realizado: number; estado: EstadoAhorro;
};

function Indicador({ etiqueta, valor, detalle, destacado }: { etiqueta: string; valor: string; detalle?: string; destacado?: boolean }) {
  return (
    <div className={`rounded-xl border bg-white p-4 shadow-sm ${destacado ? "border-emerald-200" : "border-slate-200"}`}>
      <p className="text-sm text-slate-600">{etiqueta}</p>
      <p className={`mt-1 text-2xl font-bold ${destacado ? "text-emerald-700" : "text-slate-900"}`}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>}
    </div>
  );
}

function agrupar(filas: Fila[], clave: (f: Fila) => string): Dato[] {
  const m = new Map<string, Dato>();
  for (const f of filas) {
    const k = clave(f) || "Sin dato";
    const d = m.get(k) ?? { nombre: k, monto: 0, oc: 0 };
    d.monto += Number(f.ahorro_negociado);
    d.oc += 1;
    m.set(k, d);
  }
  return [...m.values()].filter((d) => d.monto > 0).sort((a, b) => b.monto - a.monto).slice(0, 10);
}

export default async function PaginaAhorros({ searchParams }: PageProps<"/ahorros">) {
  const sesion = await exigirRol(["JEFATURA", "AUDITOR", "COMPRADOR"]);
  const esJefatura = tieneAlguno(sesion, ["JEFATURA"]);
  const esComprador = tieneAlguno(sesion, ["COMPRADOR"]);
  const sp = await searchParams;
  const { desde, hasta, hoy } = periodo(sp.desde, sp.hasta);
  const supabase = await crearClienteServidor();
  const [{ data, error }, { data: sinAhorro }] = await Promise.all([
    supabase.rpc("ahorros_detalle", { p_desde: desde, p_hasta: hasta }),
    esComprador
      ? supabase.from("ordenes_compra").select("id, codigo, monto_total, proveedor:proveedores(razon_social), ahorro:ahorros(id)")
          .eq("comprador_id", sesion.usuarioId).in("estado", ["EMITIDA", "RECEPCION_PARCIAL", "RECIBIDA", "CERRADA"]).order("emitida_en", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
  ]);
  const filas = (data ?? []) as Fila[];
  const suma = (f: (x: Fila) => number | null, lista = filas) => lista.reduce((t, x) => t + Number(f(x) ?? 0), 0);
  const inicial = suma((x) => x.precio_inicial);
  const negociado = suma((x) => x.ahorro_negociado);
  const conHistorico = filas.filter((x) => x.precio_historico != null);
  const validados = filas.filter((x) => x.estado === "VALIDADO");
  const porValidar = filas.filter((x) => x.estado === "REGISTRADO");
  const pendientesRegistro = ((sinAhorro ?? []) as unknown as { id: string; codigo: string; monto_total: number; proveedor: { razon_social: string } | null; ahorro: { id: string }[] | { id: string } | null }[])
    .filter((o) => !o.ahorro || (Array.isArray(o.ahorro) && !o.ahorro.length));
  const q = `desde=${desde}&hasta=${hasta}`;

  return (
    <>
      <Encabezado
        titulo="Ahorros"
        descripcion="Ahorro por orden de compra emitida en el periodo. Cada tipo de ahorro se mide por separado y nunca se suman entre sí."
        acciones={<a href={`/reportes/ahorros?${q}`} className="inline-flex rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-800">⬇ Descargar (.xlsx)</a>}
      />
      <form className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <Campo etiqueta="Desde"><Entrada type="date" name="desde" defaultValue={desde} max={hoy} /></Campo>
        <Campo etiqueta="Hasta"><Entrada type="date" name="hasta" defaultValue={hasta} max={hoy} /></Campo>
        <Boton>Aplicar</Boton>
      </form>
      {error && <div className="mb-4"><Aviso tipo="error">No se pudieron leer los ahorros.</Aviso></div>}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Indicador etiqueta="Ahorro negociado" valor={dinero(negociado)} detalle={`${porcentaje(negociado, inicial)} sobre las ofertas iniciales`} destacado />
        <Indicador etiqueta="Validado por Jefatura" valor={dinero(suma((x) => x.ahorro_negociado, validados))} detalle={`${validados.length} de ${filas.length} OC`} />
        <Indicador etiqueta="Ahorro vs. presupuesto" valor={dinero(suma((x) => x.ahorro_presupuesto))} detalle={porcentaje(suma((x) => x.ahorro_presupuesto), suma((x) => x.presupuesto))} />
        <Indicador etiqueta="Ahorro vs. precio histórico" valor={conHistorico.length ? dinero(suma((x) => x.ahorro_historico, conHistorico)) : "—"} detalle={`${conHistorico.length} OC con precio histórico`} />
        <Indicador etiqueta="Ahorro realizado" valor={dinero(suma((x) => x.ahorro_realizado))} detalle="Según lo efectivamente recibido" />
      </div>

      {esJefatura && porValidar.length > 0 && (
        <div className="mb-6"><Aviso>Tiene {porValidar.length} {porValidar.length === 1 ? "ahorro" : "ahorros"} por validar. Ábralos desde la tabla (estado “Por validar”).</Aviso></div>
      )}
      {pendientesRegistro.length > 0 && (
        <Tarjeta titulo="Sus OC emitidas sin ahorro registrado">
          <ul className="space-y-1 text-sm">
            {pendientesRegistro.map((o) => (
              <li key={o.id}>
                <Link href={`/ordenes/${o.id}`} className="font-mono text-xs text-blue-800 hover:underline">{o.codigo}</Link> · {o.proveedor?.razon_social} · {dinero(o.monto_total)}
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}

      <div className="my-6 grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Ahorro negociado por categoría"><BarrasHorizontales datos={agrupar(filas, (f) => f.categoria ?? "")} columna="Categoría" /></Tarjeta>
        <Tarjeta titulo="Ahorro negociado por analista"><BarrasHorizontales datos={agrupar(filas, (f) => f.comprador ?? "")} columna="Analista de Compras" /></Tarjeta>
      </div>

      <Tarjeta titulo="Detalle por orden de compra">
        <Tabla columnas={["OC", "Proveedor", "Categoría", "Precio inicial", "Precio final", "Ahorro negociado", "Vs. presupuesto", "Realizado", "Estado"]} vacio={!filas.length}>
          {filas.map((f) => (
            <tr key={f.id}>
              <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/ordenes/${f.oc_id}`} className="text-blue-800 hover:underline">{f.oc_codigo}</Link></Celda>
              <Celda>{f.proveedor}</Celda>
              <Celda>{f.categoria}</Celda>
              <Celda className="whitespace-nowrap">{dinero(f.precio_inicial)}</Celda>
              <Celda className="whitespace-nowrap">{dinero(f.precio_final)}</Celda>
              <Celda className="whitespace-nowrap font-medium text-emerald-700">{dinero(f.ahorro_negociado)} <span className="text-xs text-slate-500">({porcentaje(Number(f.ahorro_negociado), Number(f.precio_inicial))})</span></Celda>
              <Celda className="whitespace-nowrap">{dinero(f.ahorro_presupuesto)}</Celda>
              <Celda className="whitespace-nowrap">{dinero(f.ahorro_realizado)}</Celda>
              <Celda><Etiqueta color={ESTADOS_AHORRO[f.estado].color}>{ESTADOS_AHORRO[f.estado].etiqueta}</Etiqueta></Celda>
            </tr>
          ))}
        </Tabla>
        <p className="mt-3 text-xs text-slate-500">
          Negociado = oferta inicial − precio final. Vs. presupuesto = presupuesto asignado − precio final. Realizado = ahorro negociado en proporción a lo recibido. Las OC anuladas y los ahorros rechazados no se cuentan.
        </p>
      </Tarjeta>
    </>
  );
}
