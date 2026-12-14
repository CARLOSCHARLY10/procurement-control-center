"use client";
import { useActionState, useState } from "react";
import { anularSolicitud, decidirSolicitud, duplicarSolicitud, enviarSolicitud } from "../acciones";
import { Aviso, Boton, Campo } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";
import { textoDevolucion } from "@/lib/asistente/analista";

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

/**
 * Decisión sobre la solicitud. Para el Analista de Compras muestra las preguntas sugeridas por la
 * ayuda de Compras: las que marque se agregan al comentario para devolver la solicitud.
 */
export function Decidir({ id, analista = false, preguntas = [] }: { id: string; analista?: boolean; preguntas?: string[] }) {
  const [estado, accion] = useActionState(decidirSolicitud, null);
  const [comentario, setComentario] = useState("");
  const [elegidas, setElegidas] = useState<string[]>([]);
  if (estado?.ok) return <Aviso tipo="exito">{estado.mensaje}</Aviso>;
  const alternar = (p: string) => setElegidas((l) => (l.includes(p) ? l.filter((x) => x !== p) : [...l, p]));
  const agregar = () => {
    const texto = textoDevolucion(elegidas.filter((p) => !comentario.includes(p)));
    if (texto) setComentario((c) => (c.trim() ? `${c.trim()}\n${texto}` : texto));
  };
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={id} />
      {analista && preguntas.length > 0 && (
        <fieldset className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm" data-preguntas-sugeridas>
          <legend className="px-1 text-xs font-semibold text-blue-900">Preguntas sugeridas para el solicitante</legend>
          {preguntas.map((p) => (
            <label key={p} className="flex items-start gap-2">
              <input type="checkbox" className="mt-1" checked={elegidas.includes(p)} onChange={() => alternar(p)} />
              <span>{p}</span>
            </label>
          ))}
          <div className="flex flex-wrap gap-2">
            <Boton type="button" variante="secundario" onClick={() => setElegidas(elegidas.length === preguntas.length ? [] : preguntas)}>
              {elegidas.length === preguntas.length ? "Quitar todas" : "Marcar todas"}
            </Boton>
            <Boton type="button" onClick={agregar} disabled={!elegidas.length}>Agregar al comentario</Boton>
          </div>
        </fieldset>
      )}
      <Campo etiqueta="Comentario" ayuda={analista ? "Obligatorio para devolver o rechazar. Al devolver, el solicitante recibe estas preguntas y corrige su solicitud." : "Obligatorio para rechazar o devolver."}>
        <textarea name="comentario" rows={analista ? 6 : 3} maxLength={2000} className={claseTexto} value={comentario} onChange={(ev) => setComentario(ev.target.value)} />
      </Campo>
      <div className="flex flex-wrap gap-2">
        <BotonEnvio name="decision" value="APROBAR" textoEnviando="Registrando…">{analista ? "Aprobar y pasar a gestión" : "Aprobar"}</BotonEnvio>
        <Boton type="submit" name="decision" value="DEVOLVER" variante="secundario">{analista ? "Devolver con preguntas" : "Devolver para corregir"}</Boton>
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
