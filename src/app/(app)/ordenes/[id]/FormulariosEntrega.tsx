"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { cerrarOC, registrarRecepcion, registrarSeguimiento } from "../acciones";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";
import { TIPOS_SEGUIMIENTO } from "@/lib/compras";

const claseTexto = "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

type Pendiente = { oc_linea_id: string; descripcion: string; unidad: string; pendiente: number };

export function RegistrarRecepcion({ ocId, pendientes, hoy, minimo }: { ocId: string; pendientes: Pendiente[]; hoy: string; minimo: string }) {
  const [estado, accion, enviando] = useActionState(registrarRecepcion, null);
  const [lineas, setLineas] = useState(pendientes.map((p) => ({ oc_linea_id: p.oc_linea_id, cantidad: String(p.pendiente), observacion: "" })));
  const [conforme, setConforme] = useState("si");
  const cambiar = (i: number, campo: "cantidad" | "observacion", valor: string) =>
    setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));
  return (
    <form action={accion} className="space-y-4">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="oc_id" value={ocId} />
      <input type="hidden" name="lineas" value={JSON.stringify(lineas)} />
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr><th className="px-3 py-2 font-medium">Descripción</th><th className="px-3 py-2 font-medium">Pendiente</th><th className="px-3 py-2 font-medium">Recibido ahora</th><th className="px-3 py-2 font-medium">Observación</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pendientes.map((p, i) => (
              <tr key={p.oc_linea_id}>
                <td className="px-3 py-2">{p.descripcion}</td>
                <td className="whitespace-nowrap px-3 py-2">{p.pendiente} {p.unidad}</td>
                <td className="px-3 py-2"><Entrada aria-label={`Cantidad recibida ${p.descripcion}`} type="number" min="0" max={p.pendiente} step="any" value={lineas[i].cantidad} onChange={(e) => cambiar(i, "cantidad", e.target.value)} className="w-28" /></td>
                <td className="px-3 py-2"><Entrada aria-label={`Observación ${p.descripcion}`} value={lineas[i].observacion} onChange={(e) => cambiar(i, "observacion", e.target.value)} maxLength={500} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Fecha de recepción"><Entrada name="fecha_recepcion" type="date" defaultValue={hoy} max={hoy} min={minimo} required /></Campo>
        <Campo etiqueta="¿Llegó todo en buen estado?">
          <Selector name="conforme" value={conforme} onChange={(e) => setConforme(e.target.value)}>
            <option value="si">Sí, conforme</option>
            <option value="no">No, hay problemas (daños, faltantes, no cumple)</option>
          </Selector>
        </Campo>
      </div>
      <Campo etiqueta={conforme === "no" ? "Describa el problema (obligatorio)" : "Observaciones"}>
        <textarea name="observaciones" rows={2} maxLength={2000} required={conforme === "no"} className={claseTexto} />
      </Campo>
      <p className="text-xs text-slate-500">Si recibe solo una parte, escriba la cantidad que llegó: la orden quedará en recepción parcial. Podrá adjuntar la guía de remisión después de registrar.</p>
      <Boton type="submit" disabled={enviando}>{enviando ? "Registrando…" : "Confirmar recepción"}</Boton>
    </form>
  );
}

export function RegistrarSeguimiento({ ocId, hoy }: { ocId: string; hoy: string }) {
  const [estado, accion] = useActionState(registrarSeguimiento, null);
  const [tipo, setTipo] = useState("CONFIRMADA_PROVEEDOR");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <input type="hidden" name="oc_id" value={ocId} />
      <Campo etiqueta="Tipo">
        <Selector name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {Object.entries(TIPOS_SEGUIMIENTO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selector>
      </Campo>
      <Campo etiqueta="Comentario"><textarea name="comentario" rows={2} required minLength={3} maxLength={2000} className={claseTexto} /></Campo>
      <Campo etiqueta={tipo === "RETRASO" ? "Nueva fecha de entrega (obligatoria)" : "Nueva fecha de entrega (opcional)"}>
        <Entrada name="fecha_entrega_nueva" type="date" min={hoy} required={tipo === "RETRASO"} />
      </Campo>
      <p className="text-xs text-slate-500">Las confirmaciones, envíos y retrasos se avisan al solicitante.</p>
      <BotonEnvio>Registrar seguimiento</BotonEnvio>
    </form>
  );
}

export function CerrarOC({ id, conSaldo }: { id: string; conSaldo: boolean }) {
  const [estado, accion] = useActionState(cerrarOC, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      {conSaldo && (
        <Campo etiqueta="Motivo del cierre con saldo pendiente">
          <textarea name="comentario" rows={2} required maxLength={2000} className={claseTexto} placeholder="Ej.: el proveedor no entregará el saldo" />
        </Campo>
      )}
      <BotonEnvio variante={conSaldo ? "peligro" : "primario"} textoEnviando="Cerrando…">{conSaldo ? "Cerrar con saldo pendiente" : "Cerrar orden de compra"}</BotonEnvio>
    </form>
  );
}
