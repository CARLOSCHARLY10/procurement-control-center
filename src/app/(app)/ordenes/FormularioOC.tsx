"use client";
import { useActionState, useState } from "react";
import { guardarOC } from "./acciones";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { dinero } from "@/lib/solicitudes";

export type LineaOC = { solicitud_linea_id: string | null; descripcion: string; cantidad: string; unidad: string; precio_unitario: string };
type Proveedor = { id: string; nombre: string };
type Cotizacion = { id: string; proveedor_id: string; nombre: string; condiciones_pago: string | null };

export type DatosOC = {
  id?: string; solicitud_id: string; proveedor_id: string; cotizacion_id: string; fecha_entrega: string;
  lugar_entrega: string; condiciones_pago: string; observaciones: string; lineas: LineaOC[];
};

const lineaVacia: LineaOC = { solicitud_linea_id: null, descripcion: "", cantidad: "1", unidad: "UND", precio_unitario: "" };
const claseTexto = "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

export function FormularioOC({ inicial, proveedores, cotizaciones, montoAprobado, comprometido, hoy }: {
  inicial: DatosOC; proveedores: Proveedor[]; cotizaciones: Cotizacion[]; montoAprobado: number; comprometido: number; hoy: string;
}) {
  const [estado, accion, pendiente] = useActionState(guardarOC, null);
  const [proveedor, setProveedor] = useState(inicial.proveedor_id);
  const [cotizacion, setCotizacion] = useState(inicial.cotizacion_id);
  const [condiciones, setCondiciones] = useState(inicial.condiciones_pago);
  const [lineas, setLineas] = useState<LineaOC[]>(inicial.lineas.length ? inicial.lineas : [{ ...lineaVacia }]);

  const total = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio_unitario) || 0), 0);
  const excede = comprometido + total > montoAprobado + 0.001;
  const cotizacionesProveedor = cotizaciones.filter((c) => c.proveedor_id === proveedor);
  const cambiar = (i: number, campo: keyof LineaOC, valor: string) =>
    setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));

  return (
    <form action={accion} className="space-y-6">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={inicial.id ?? ""} />
      <input type="hidden" name="solicitud_id" value={inicial.solicitud_id} />
      <input type="hidden" name="lineas" value={JSON.stringify(lineas)} />

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2">
        <Campo etiqueta="Proveedor">
          <Selector name="proveedor_id" value={proveedor} onChange={(e) => { setProveedor(e.target.value); setCotizacion(""); }} required>
            <option value="" disabled>Seleccione…</option>
            {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Cotización de respaldo" ayuda={proveedor && !cotizacionesProveedor.length ? "Este proveedor no tiene cotizaciones registradas." : undefined}>
          <Selector
            name="cotizacion_id"
            value={cotizacion}
            onChange={(e) => {
              setCotizacion(e.target.value);
              const c = cotizaciones.find((x) => x.id === e.target.value);
              if (c?.condiciones_pago && !condiciones) setCondiciones(c.condiciones_pago);
            }}
          >
            <option value="">Sin cotización</option>
            {cotizacionesProveedor.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Fecha de entrega"><Entrada name="fecha_entrega" type="date" min={hoy} defaultValue={inicial.fecha_entrega} /></Campo>
        <Campo etiqueta="Condiciones de pago">
          <Entrada name="condiciones_pago" value={condiciones} onChange={(e) => setCondiciones(e.target.value)} maxLength={200} placeholder="Ej.: 30 días" />
        </Campo>
        <div className="md:col-span-2"><Campo etiqueta="Lugar de entrega"><Entrada name="lugar_entrega" defaultValue={inicial.lugar_entrega} maxLength={300} /></Campo></div>
        <div className="md:col-span-2">
          <Campo etiqueta="Observaciones"><textarea name="observaciones" defaultValue={inicial.observaciones} rows={3} maxLength={2000} className={claseTexto} /></Campo>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-1 text-base font-semibold">Líneas</h2>
        <p className="mb-4 text-xs text-slate-500">Se copian de la solicitud; ajuste cantidades y precios según la cotización.</p>
        <div className="space-y-3">
          <div className="hidden grid-cols-12 gap-2 text-xs font-medium text-slate-500 md:grid">
            <span className="col-span-5">Descripción</span><span className="col-span-2">Cantidad</span><span className="col-span-1">Unidad</span>
            <span className="col-span-2">Precio unitario (USD)</span><span className="col-span-2 text-right">Subtotal</span>
          </div>
          {lineas.map((l, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-3 md:grid-cols-12 md:border-0 md:pb-0">
              <Entrada aria-label="Descripción" className="col-span-2 md:col-span-5" value={l.descripcion} onChange={(e) => cambiar(i, "descripcion", e.target.value)} required maxLength={500} />
              <Entrada aria-label="Cantidad" className="md:col-span-2" type="number" min="0.001" step="any" value={l.cantidad} onChange={(e) => cambiar(i, "cantidad", e.target.value)} required />
              <Entrada aria-label="Unidad" className="md:col-span-1" value={l.unidad} onChange={(e) => cambiar(i, "unidad", e.target.value)} required maxLength={20} />
              <Entrada aria-label="Precio unitario" className="md:col-span-2" type="number" min="0" step="0.01" value={l.precio_unitario} onChange={(e) => cambiar(i, "precio_unitario", e.target.value)} required />
              <div className="flex items-center justify-end gap-2 md:col-span-2">
                <span className="text-sm text-slate-700">{dinero((Number(l.cantidad) || 0) * (Number(l.precio_unitario) || 0))}</span>
                {lineas.length > 1 && (
                  <button type="button" onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))} className="text-xs text-red-700 hover:underline" aria-label={`Quitar línea ${i + 1}`}>Quitar</button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Boton type="button" variante="secundario" onClick={() => setLineas((ls) => [...ls, { ...lineaVacia }])} disabled={lineas.length >= 200}>+ Agregar línea</Boton>
          <div className="text-right text-sm">
            <p>Total de la OC: <strong>{dinero(total)}</strong></p>
            <p className="text-xs text-slate-500">Aprobado {dinero(montoAprobado)} · ya comprometido {dinero(comprometido)}</p>
          </div>
        </div>
        {excede && (
          <div className="mt-3"><Aviso>Esta OC supera el monto aprobado de la solicitud: al emitirla pasará a aprobación de la Jefatura de Compras.</Aviso></div>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        <Boton type="submit" name="emitir" value="1" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar y emitir"}</Boton>
        <Boton type="submit" name="emitir" value="0" variante="secundario" disabled={pendiente}>Guardar borrador</Boton>
      </div>
    </form>
  );
}
