"use client";
import { useActionState, useEffect, useRef } from "react";
import { asignarComprador, guardarCotizacion, verificarAprobacion } from "@/app/(app)/compras/acciones";
import { cerrarSolicitud } from "@/app/(app)/ordenes/acciones";
import { Aviso, Campo, Entrada, Selector } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

type Opcion = { id: string; nombre: string };
const claseTexto = "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

export function AsignarComprador({ id, compradores, actual }: { id: string; compradores: Opcion[]; actual: string }) {
  const [estado, accion] = useActionState(asignarComprador, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <Campo etiqueta="Analista de Compras">
        <Selector name="comprador_id" defaultValue={actual} required>
          <option value="" disabled>Seleccione…</option>
          {compradores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </Selector>
      </Campo>
      {!compradores.length && <p className="text-xs text-slate-500">No hay usuarios activos con rol Analista de Compras.</p>}
      <BotonEnvio textoEnviando="Asignando…">{actual ? "Reasignar analista" : "Asignar analista"}</BotonEnvio>
    </form>
  );
}

export function VerificarAprobacion({ id }: { id: string }) {
  const [estado, accion] = useActionState(verificarAprobacion, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input type="checkbox" name="confirmo" value="si" required className="mt-1" />
        <span>Abrí el documento y confirmo que es la aprobación de la Gerencia General o Financiera para esta compra (remitente o firma, fecha y lo que se aprueba).</span>
      </label>
      <BotonEnvio textoEnviando="Registrando…">Verifiqué la aprobación de la gerencia</BotonEnvio>
    </form>
  );
}

export function NuevaCotizacion({ solicitudId, proveedores, hoy }: { solicitudId: string; proveedores: Opcion[]; hoy: string }) {
  const [estado, accion] = useActionState(guardarCotizacion, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (estado?.ok) ref.current?.reset(); }, [estado]);
  return (
    <form ref={ref} action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Campo etiqueta="Proveedor">
            <Selector name="proveedor_id" defaultValue="" required>
              <option value="" disabled>Seleccione…</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </Selector>
          </Campo>
        </div>
        <Campo etiqueta="N.º de cotización del proveedor"><Entrada name="numero_proveedor" maxLength={60} /></Campo>
        <Campo etiqueta="Monto total (USD)"><Entrada name="monto" type="number" min="0.01" step="0.01" required /></Campo>
        <Campo etiqueta="Fecha"><Entrada name="fecha" type="date" defaultValue={hoy} required /></Campo>
        <Campo etiqueta="Válida hasta"><Entrada name="validez_hasta" type="date" /></Campo>
        <Campo etiqueta="Plazo de entrega (días)"><Entrada name="plazo_entrega_dias" type="number" min="0" max="3650" /></Campo>
        <Campo etiqueta="Condiciones de pago"><Entrada name="condiciones_pago" maxLength={200} placeholder="Ej.: 30 días" /></Campo>
        <Campo etiqueta="Precio inicial ofertado (USD)" ayuda="Primera oferta, antes de negociar. Vacío = igual al monto."><Entrada name="precio_inicial" type="number" min="0.01" step="0.01" /></Campo>
        <Campo etiqueta="Garantía"><Entrada name="garantia" maxLength={300} placeholder="Ej.: 2 años en sitio" /></Campo>
        <Campo etiqueta="Observaciones"><Entrada name="observaciones" maxLength={2000} /></Campo>
        <div className="sm:col-span-3">
          <Campo etiqueta="Especificaciones técnicas ofertadas" ayuda="El área solicitante las revisará para la validación técnica (no ve precios)."><textarea name="especificaciones" rows={2} maxLength={2000} className={claseTexto} /></Campo>
        </div>
        <div className="sm:col-span-3">
          <Campo etiqueta="Exclusiones o diferencias"><textarea name="exclusiones" rows={2} maxLength={1000} className={claseTexto} placeholder="Lo que la oferta no incluye" /></Campo>
        </div>
      </div>
      <BotonEnvio>Registrar cotización</BotonEnvio>
    </form>
  );
}

export function CerrarSolicitud({ id }: { id: string }) {
  const [estado, accion] = useActionState(cerrarSolicitud, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-slate-600">Todas las órdenes de compra están cerradas o anuladas, pero alguna se cerró con saldo pendiente. Cierre la solicitud para dar por terminada la compra; se avisará al solicitante.</p>
      <Campo etiqueta="Comentario (opcional)"><Entrada name="comentario" maxLength={2000} /></Campo>
      <BotonEnvio textoEnviando="Cerrando…">Cerrar solicitud</BotonEnvio>
    </form>
  );
}
