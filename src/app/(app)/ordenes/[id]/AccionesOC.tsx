"use client";
import { useActionState, useState } from "react";
import { anularOC, decidirOC, emitirOC } from "../acciones";
import { Aviso, Boton, Campo } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

const claseTexto = "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

export function EmitirOC({ id, excede }: { id: string; excede: boolean }) {
  const [estado, accion] = useActionState(emitirOC, null);
  return (
    <form action={accion} className="space-y-2">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      {excede && <p className="text-xs text-slate-600">Supera el monto aprobado: al emitirla pasará a aprobación de la Jefatura.</p>}
      <BotonEnvio textoEnviando="Emitiendo…">Emitir orden de compra</BotonEnvio>
    </form>
  );
}

export function DecidirOC({ id }: { id: string }) {
  const [estado, accion] = useActionState(decidirOC, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <Campo etiqueta="Comentario (obligatorio para devolver)"><textarea name="comentario" rows={2} maxLength={2000} className={claseTexto} /></Campo>
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" name="decision" value="APROBAR">Aprobar y emitir</Boton>
        <Boton type="submit" name="decision" value="DEVOLVER" variante="secundario">Devolver al comprador</Boton>
      </div>
    </form>
  );
}

export function AnularOC({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion] = useActionState(anularOC, null);
  if (!abierto) return <Boton variante="peligro" onClick={() => setAbierto(true)}>Anular orden de compra</Boton>;
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <Campo etiqueta="Motivo de la anulación"><textarea name="motivo" rows={2} required maxLength={2000} className={claseTexto} /></Campo>
      <div className="flex gap-2">
        <BotonEnvio variante="peligro" textoEnviando="Anulando…">Confirmar anulación</BotonEnvio>
        <Boton type="button" variante="secundario" onClick={() => setAbierto(false)}>Cancelar</Boton>
      </div>
    </form>
  );
}

export function BotonImprimir() {
  return <Boton type="button" variante="secundario" onClick={() => window.print()}>Imprimir / guardar PDF</Boton>;
}
