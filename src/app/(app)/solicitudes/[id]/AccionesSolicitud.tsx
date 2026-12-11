"use client";
import { useActionState, useState } from "react";
import { anularSolicitud, decidirSolicitud, duplicarSolicitud, enviarSolicitud } from "../acciones";
import { Aviso, Boton, Campo } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

const claseTexto =
  "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

export function Enviar({ id }: { id: string }) {
  const [estado, accion] = useActionState(enviarSolicitud, null);
  return (
    <form action={accion} className="space-y-2">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <BotonEnvio textoEnviando="Enviando…">Enviar a aprobación</BotonEnvio>
    </form>
  );
}

export function Decidir({ id }: { id: string }) {
  const [estado, accion] = useActionState(decidirSolicitud, null);
  if (estado?.ok) return <Aviso tipo="exito">{estado.mensaje}</Aviso>;
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <Campo etiqueta="Comentario" ayuda="Obligatorio para rechazar o devolver.">
        <textarea name="comentario" rows={3} maxLength={2000} className={claseTexto} />
      </Campo>
      <div className="flex flex-wrap gap-2">
        <BotonEnvio name="decision" value="APROBAR" textoEnviando="Registrando…">Aprobar</BotonEnvio>
        <Boton type="submit" name="decision" value="DEVOLVER" variante="secundario">Devolver para corregir</Boton>
        <Boton type="submit" name="decision" value="RECHAZAR" variante="peligro">Rechazar</Boton>
      </div>
    </form>
  );
}

export function Anular({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion] = useActionState(anularSolicitud, null);
  if (estado?.ok) return <Aviso tipo="exito">{estado.mensaje}</Aviso>;
  if (!abierto) return <Boton variante="peligro" onClick={() => setAbierto(true)}>Anular solicitud</Boton>;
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

export function Duplicar({ id }: { id: string }) {
  const [estado, accion] = useActionState(duplicarSolicitud, null);
  return (
    <form action={accion} className="space-y-2">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-slate-600">Cree un borrador nuevo con los mismos datos y líneas para corregirlo y enviarlo. Esta solicitud no cambia.</p>
      <BotonEnvio textoEnviando="Duplicando…">Duplicar solicitud</BotonEnvio>
    </form>
  );
}
