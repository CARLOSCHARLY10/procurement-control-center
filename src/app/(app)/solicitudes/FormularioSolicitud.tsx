"use client";
import { useActionState, useState } from "react";
import { guardarSolicitud } from "./acciones";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { dinero, PRIORIDADES } from "@/lib/solicitudes";

type Linea = { descripcion: string; cantidad: string; unidad: string; precio_estimado: string };
type Opcion = { id: string; nombre: string };

export type DatosSolicitud = {
  id?: string;
  titulo: string;
  descripcion: string;
  centro_costo_id: string;
  categoria_id: string;
  fecha_requerida: string;
  prioridad: string;
  lineas: Linea[];
};

const lineaVacia: Linea = { descripcion: "", cantidad: "1", unidad: "UND", precio_estimado: "" };

export function FormularioSolicitud({
  inicial,
  centros,
  categorias,
  fechaMinima,
}: {
  inicial?: DatosSolicitud;
  centros: Opcion[];
  categorias: Opcion[];
  fechaMinima: string;
}) {
  const [estado, accion, pendiente] = useActionState(guardarSolicitud, null);
  const [lineas, setLineas] = useState<Linea[]>(inicial?.lineas.length ? inicial.lineas : [{ ...lineaVacia }]);

  const total = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio_estimado) || 0), 0);
  const cambiar = (i: number, campo: keyof Linea, valor: string) =>
    setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));

  return (
    <form action={accion} className="space-y-6">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={inicial?.id ?? ""} />
      <input type="hidden" name="lineas" value={JSON.stringify(lineas)} />

      <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 md:grid-cols-2">
        <div className="md:col-span-2">
          <Campo etiqueta="Título" ayuda="Resumen corto de lo que necesita.">
            <Entrada name="titulo" defaultValue={inicial?.titulo} required maxLength={150} />
          </Campo>
        </div>
        <Campo etiqueta="Centro de costo">
          <Selector name="centro_costo_id" defaultValue={inicial?.centro_costo_id ?? ""} required>
            <option value="" disabled>Seleccione…</option>
            {centros.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Categoría">
          <Selector name="categoria_id" defaultValue={inicial?.categoria_id ?? ""} required>
            <option value="" disabled>Seleccione…</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Fecha requerida">
          <Entrada name="fecha_requerida" type="date" min={fechaMinima} defaultValue={inicial?.fecha_requerida} required />
        </Campo>
        <Campo etiqueta="Prioridad">
          <Selector name="prioridad" defaultValue={inicial?.prioridad ?? "MEDIA"}>
            {Object.entries(PRIORIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selector>
        </Campo>
        <div className="md:col-span-2">
          <Campo etiqueta="Descripción y justificación">
            <textarea
              name="descripcion"
              defaultValue={inicial?.descripcion}
              required
              maxLength={4000}
              rows={4}
              className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </Campo>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-base font-semibold">Líneas</h2>
        <div className="space-y-3">
          <div className="hidden grid-cols-12 gap-2 text-xs font-medium text-slate-500 md:grid">
            <span className="col-span-5">Descripción del bien o servicio</span>
            <span className="col-span-2">Cantidad</span>
            <span className="col-span-1">Unidad</span>
            <span className="col-span-2">Precio unit. estimado (USD)</span>
            <span className="col-span-2 text-right">Subtotal</span>
          </div>
          {lineas.map((l, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-3 md:grid-cols-12 md:border-0 md:pb-0">
              <Entrada aria-label="Descripción" className="col-span-2 md:col-span-5" value={l.descripcion} onChange={(e) => cambiar(i, "descripcion", e.target.value)} required maxLength={500} placeholder="Ej.: Laptop 16 GB RAM" />
              <Entrada aria-label="Cantidad" className="md:col-span-2" type="number" min="0.001" step="any" value={l.cantidad} onChange={(e) => cambiar(i, "cantidad", e.target.value)} required />
              <Entrada aria-label="Unidad" className="md:col-span-1" value={l.unidad} onChange={(e) => cambiar(i, "unidad", e.target.value)} required maxLength={20} />
              <Entrada aria-label="Precio unitario estimado" className="md:col-span-2" type="number" min="0" step="0.01" value={l.precio_estimado} onChange={(e) => cambiar(i, "precio_estimado", e.target.value)} required />
              <div className="flex items-center justify-end gap-2 md:col-span-2">
                <span className="text-sm text-slate-700">{dinero((Number(l.cantidad) || 0) * (Number(l.precio_estimado) || 0))}</span>
                {lineas.length > 1 && (
                  <button type="button" onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))} className="text-xs text-red-700 hover:underline" aria-label={`Quitar línea ${i + 1}`}>
                    Quitar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <Boton type="button" variante="secundario" onClick={() => setLineas((ls) => [...ls, { ...lineaVacia }])} disabled={lineas.length >= 100}>
            + Agregar línea
          </Boton>
          <p className="text-sm">Monto estimado: <strong>{dinero(total)}</strong></p>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Boton type="submit" name="enviar" value="1" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar y enviar a aprobación"}</Boton>
        <Boton type="submit" name="enviar" value="0" variante="secundario" disabled={pendiente}>Guardar borrador</Boton>
      </div>
    </form>
  );
}
