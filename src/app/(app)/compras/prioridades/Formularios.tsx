"use client";
import { useActionState } from "react";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";
import { NOMBRE_PLAZO } from "@/lib/plazos";
import { guardarCriterioPrioridad, guardarPlazos } from "./acciones";

export function Plazos({ plazos }: { plazos: { prioridad: string; dias_habiles: number }[] }) {
  const [estado, accion] = useActionState(guardarPlazos, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <div className="grid gap-3 sm:grid-cols-3">
        {plazos.map((p) => (
          <Campo key={p.prioridad} etiqueta={`${NOMBRE_PLAZO[p.prioridad] ?? p.prioridad} (días hábiles)`}>
            <Entrada name={`dias_${p.prioridad}`} type="number" min={1} max={180} defaultValue={p.dias_habiles} required />
          </Campo>
        ))}
      </div>
      <BotonEnvio>Guardar tiempos</BotonEnvio>
    </form>
  );
}

export function NuevoCriterio() {
  const [estado, accion] = useActionState(guardarCriterioPrioridad, null);
  return (
    <form action={accion} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      <input type="hidden" name="prioridad" value="URGENTE" />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Criterio de urgencia"><Entrada name="nombre" maxLength={150} required /></Campo>
        <Campo etiqueta="Ejemplos o aclaración"><Entrada name="descripcion" maxLength={500} /></Campo>
      </div>
      <BotonEnvio>Agregar criterio</BotonEnvio>
    </form>
  );
}
