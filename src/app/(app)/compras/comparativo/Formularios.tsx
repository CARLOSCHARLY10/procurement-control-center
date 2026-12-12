"use client";
import { useActionState, useState } from "react";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";
import {
  adjudicar, guardarCriterio, guardarPesos, guardarPuntajes, registrarAhorro, retirarAdjudicacion, validarAhorro, validarOferta,
} from "./acciones";

const claseTexto = "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

function Mensaje({ estado }: { estado: { ok?: boolean; mensaje?: string } | null }) {
  return estado?.mensaje ? <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso> : null;
}

export function ValidarOferta({ id, solicitudId }: { id: string; solicitudId: string }) {
  const [estado, accion] = useActionState(validarOferta, null);
  const [texto, setTexto] = useState("");
  return (
    <form action={accion} className="mt-3 space-y-2">
      <Mensaje estado={estado} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <Campo etiqueta="Comentario técnico (obligatorio si no cumple)"><textarea name="comentario" rows={2} maxLength={1000} className={claseTexto} value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" name="resultado" value="CUMPLE">Cumple</Boton>
        <Boton type="submit" name="resultado" value="NO_CUMPLE" variante="peligro">No cumple</Boton>
      </div>
    </form>
  );
}

type CriterioPeso = { id: string; nombre: string; tipo: string; peso: number };

export function Pesos({ solicitudId, criterios, editable }: { solicitudId: string; criterios: CriterioPeso[]; editable: boolean }) {
  const [estado, accion] = useActionState(guardarPesos, null);
  const [valores, setValores] = useState<Record<string, number>>(Object.fromEntries(criterios.map((c) => [c.id, c.peso])));
  const total = Object.values(valores).reduce((t, v) => t + (Number.isFinite(v) ? v : 0), 0);
  return (
    <form action={accion} className="space-y-3">
      <Mensaje estado={estado} />
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <ul className="space-y-2">
        {criterios.map((c) => (
          <li key={c.id} className="grid grid-cols-[1fr_5rem_minmax(0,8rem)] items-center gap-3 text-sm">
            <span>
              {c.nombre}
              <span className="block text-xs text-slate-500">{c.tipo === "MANUAL" ? "Puntaje manual 0-10" : "Se calcula solo"}</span>
            </span>
            <Entrada
              name={`peso_${c.id}`} type="number" min="0" max="100" step="1" value={valores[c.id] ?? 0} disabled={!editable}
              aria-label={`Peso de ${c.nombre}`}
              onChange={(e) => setValores({ ...valores, [c.id]: Number(e.target.value) })}
            />
            <span className="h-2 rounded-full bg-slate-100" aria-hidden>
              <span className="block h-2 rounded-full bg-[#257de0]" style={{ width: `${Math.min(valores[c.id] ?? 0, 100)}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <p className={`text-sm font-medium ${total === 100 ? "text-emerald-700" : "text-red-700"}`}>Suma: {total} de 100</p>
      {editable && <BotonEnvio disabled={total !== 100}>Guardar pesos</BotonEnvio>}
    </form>
  );
}

export type Fila = { etiqueta: string; valores: (string | null)[]; mejor?: number[]; destacar?: boolean };
export type CriterioFila = { id: string; nombre: string; peso: number; manual: boolean; puntajes: (number | null)[] };
export type Oferta = { id: string; proveedor: string; total: number | null; posicion: number | null; noCumple: boolean; adjudicada: boolean };

/** Matriz comparativa: ofertas en columnas; los puntajes manuales se editan aquí mismo. */
export function Matriz({ solicitudId, ofertas, filas, criterios, editable }: {
  solicitudId: string; ofertas: Oferta[]; filas: Fila[]; criterios: CriterioFila[]; editable: boolean;
}) {
  const [estado, accion] = useActionState(guardarPuntajes, null);
  const maxTotal = Math.max(...ofertas.map((o) => o.total ?? 0), 0.01);
  return (
    <form action={accion} className="space-y-3">
      <Mensaje estado={estado} />
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50">
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-medium text-slate-600">Concepto</th>
              {ofertas.map((o) => (
                <th key={o.id} scope="col" className={`min-w-44 px-3 py-2 text-left font-semibold ${o.noCumple ? "text-slate-400" : "text-slate-900"}`}>
                  {o.proveedor}
                  {o.adjudicada && <span className="ml-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800">Adjudicada</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filas.map((f) => (
              <tr key={f.etiqueta}>
                <th scope="row" className="sticky left-0 bg-white px-3 py-2 text-left font-medium text-slate-600">{f.etiqueta}</th>
                {f.valores.map((v, i) => (
                  <td key={ofertas[i].id} className={`px-3 py-2 align-top ${f.mejor?.includes(i) ? "bg-emerald-50 font-semibold text-emerald-800" : "text-slate-800"} ${f.destacar ? "whitespace-pre-line" : ""}`}>
                    {v ?? <span className="text-slate-400">—</span>}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="bg-slate-50">
              <th scope="row" colSpan={ofertas.length + 1} className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                Puntajes (0 a 10) × peso
              </th>
            </tr>
            {criterios.map((c) => (
              <tr key={c.id}>
                <th scope="row" className="sticky left-0 bg-white px-3 py-2 text-left font-medium text-slate-600">
                  {c.nombre} <span className="text-xs font-normal text-slate-500">({c.peso} %)</span>
                </th>
                {ofertas.map((o, i) => (
                  <td key={o.id} className="px-3 py-2">
                    {c.manual && editable && !o.noCumple ? (
                      <Entrada
                        name={`p_${o.id}_${c.id}`} type="number" min="0" max="10" step="0.5" className="w-20"
                        defaultValue={c.puntajes[i] ?? ""} aria-label={`${c.nombre} de ${o.proveedor}`}
                      />
                    ) : (c.puntajes[i] ?? (o.noCumple ? null : 0))?.toLocaleString("es-EC", { maximumFractionDigits: 2 }) ?? <span className="text-slate-400">—</span>}
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t-2 border-slate-300">
              <th scope="row" className="sticky left-0 bg-white px-3 py-3 text-left font-semibold text-slate-900">Puntaje ponderado</th>
              {ofertas.map((o) => (
                <td key={o.id} className="px-3 py-3">
                  {o.noCumple ? <span className="text-xs text-red-700">Excluida: no cumple</span> : (
                    <div>
                      <span className="text-base font-semibold">{(o.total ?? 0).toLocaleString("es-EC", { minimumFractionDigits: 2 })}</span>
                      {o.posicion != null && <span className="ml-2 text-xs text-slate-500">puesto {o.posicion}</span>}
                      <span className="mt-1 block h-1.5 w-full rounded-full bg-slate-100" aria-hidden>
                        <span className="block h-1.5 rounded-full bg-[#257de0]" style={{ width: `${((o.total ?? 0) / maxTotal) * 100}%` }} />
                      </span>
                    </div>
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {editable && criterios.some((c) => c.manual) && <BotonEnvio>Guardar puntajes</BotonEnvio>}
    </form>
  );
}

export function Adjudicar({ id, solicitudId, proveedor, esPrimera }: { id: string; solicitudId: string; proveedor: string; esPrimera: boolean }) {
  const [estado, accion] = useActionState(adjudicar, null);
  const [texto, setTexto] = useState("");
  return (
    <form action={accion} className="space-y-2 rounded-lg border border-slate-200 p-3">
      <Mensaje estado={estado} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <p className="text-sm font-medium">{proveedor}</p>
      {!esPrimera && <p className="text-xs text-amber-800">No es la de mayor puntaje: explique por qué la elige.</p>}
      <Campo etiqueta="Justificación"><textarea name="justificacion" rows={2} maxLength={2000} required className={claseTexto} value={texto} onChange={(e) => setTexto(e.target.value)} /></Campo>
      <BotonEnvio textoEnviando="Adjudicando…">Adjudicar a {proveedor}</BotonEnvio>
    </form>
  );
}

export function RetirarAdjudicacion({ id, solicitudId }: { id: string; solicitudId: string }) {
  const [estado, accion] = useActionState(retirarAdjudicacion, null);
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-red-700">Retirar adjudicación</summary>
      <form action={accion} className="mt-2 space-y-2">
        <Mensaje estado={estado} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="solicitud_id" value={solicitudId} />
        <Campo etiqueta="Motivo"><Entrada name="motivo" maxLength={500} required /></Campo>
        <BotonEnvio variante="peligro" textoEnviando="Retirando…">Retirar</BotonEnvio>
      </form>
    </details>
  );
}

export type ValoresAhorro = {
  presupuesto: number | null; precio_inicial: number | null; precio_historico: number | null; precio_referencia: number | null; justificacion: string;
};

export function RegistrarAhorro({ ocId, precioFinal, valores, sugerencias }: {
  ocId: string; precioFinal: number; valores: ValoresAhorro; sugerencias: string;
}) {
  const [estado, accion] = useActionState(registrarAhorro, null);
  // Campos controlados: si la base de datos rechaza el registro, no se pierde lo escrito
  const [v, setV] = useState({
    precio_inicial: valores.precio_inicial?.toString() ?? "", presupuesto: valores.presupuesto?.toString() ?? "",
    precio_historico: valores.precio_historico?.toString() ?? "", precio_referencia: valores.precio_referencia?.toString() ?? "",
    justificacion: valores.justificacion,
  });
  const campo = (k: keyof typeof v) => ({ name: k, value: v[k], onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }) });
  const negociado = Number(v.precio_inicial) - precioFinal;
  return (
    <form action={accion} className="space-y-3">
      <Mensaje estado={estado} />
      <input type="hidden" name="oc_id" value={ocId} />
      <p className="text-xs text-slate-500">{sugerencias}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Precio inicial ofertado (USD)"><Entrada type="number" min="0.01" step="0.01" required {...campo("precio_inicial")} /></Campo>
        <Campo etiqueta="Presupuesto asignado a esta OC (USD)"><Entrada type="number" min="0" step="0.01" required {...campo("presupuesto")} /></Campo>
        <Campo etiqueta="Precio histórico (opcional)" ayuda="Lo que se pagó la última vez por lo mismo."><Entrada type="number" min="0.01" step="0.01" {...campo("precio_historico")} /></Campo>
        <Campo etiqueta="Precio de referencia (opcional)" ayuda="Precio de mercado o lista."><Entrada type="number" min="0.01" step="0.01" {...campo("precio_referencia")} /></Campo>
      </div>
      <Campo etiqueta="¿Cómo se obtuvo el ahorro?"><textarea rows={2} maxLength={2000} required className={claseTexto} {...campo("justificacion")} /></Campo>
      {v.precio_inicial !== "" && (
        <p className={`text-sm ${negociado >= 0 ? "text-emerald-700" : "text-red-700"}`}>
          Ahorro negociado: USD {negociado.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
      )}
      <BotonEnvio>Guardar ahorro</BotonEnvio>
    </form>
  );
}

export function ValidarAhorro({ id, ocId }: { id: string; ocId: string }) {
  const [estado, accion] = useActionState(validarAhorro, null);
  return (
    <form action={accion} className="space-y-2">
      <Mensaje estado={estado} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="oc_id" value={ocId} />
      <Campo etiqueta="Comentario (obligatorio para rechazar)"><Entrada name="comentario" maxLength={1000} /></Campo>
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" name="decision" value="VALIDAR">Validar</Boton>
        <Boton type="submit" name="decision" value="RECHAZAR" variante="peligro">Rechazar</Boton>
      </div>
    </form>
  );
}

export function FormCriterio({ criterio }: {
  criterio?: { id: string; nombre: string; descripcion: string | null; peso_defecto: number; orden: number; activo: boolean; tipo: string };
}) {
  const [estado, accion] = useActionState(guardarCriterio, null);
  return (
    <form action={accion} className="space-y-3">
      <Mensaje estado={estado} />
      <input type="hidden" name="id" value={criterio?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2"><Campo etiqueta="Nombre"><Entrada name="nombre" maxLength={80} required defaultValue={criterio?.nombre} /></Campo></div>
        <Campo etiqueta="Peso por defecto (%)"><Entrada name="peso_defecto" type="number" min="0" max="100" required defaultValue={criterio?.peso_defecto ?? 0} /></Campo>
        <Campo etiqueta="Orden"><Entrada name="orden" type="number" min="0" max="999" defaultValue={criterio?.orden ?? 10} /></Campo>
        <div className="sm:col-span-3"><Campo etiqueta="Descripción"><Entrada name="descripcion" maxLength={300} defaultValue={criterio?.descripcion ?? ""} /></Campo></div>
        {criterio && (
          <Campo etiqueta="Estado">
            <select name="activo" defaultValue={String(criterio.activo)} className={claseTexto}>
              <option value="true">Activo</option>
              <option value="false">Inactivo</option>
            </select>
          </Campo>
        )}
      </div>
      <BotonEnvio>{criterio ? "Guardar" : "Crear criterio"}</BotonEnvio>
    </form>
  );
}
