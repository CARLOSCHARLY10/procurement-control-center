import { Etiqueta } from "@/components/ui";
import { ESTADOS_SOLICITUD, type EstadoSolicitud as Estado } from "@/lib/solicitudes";

export function EstadoSolicitud({ estado }: { estado: string }) {
  const e = ESTADOS_SOLICITUD[estado as Estado];
  return e ? <Etiqueta color={e.color}>{e.etiqueta}</Etiqueta> : <Etiqueta>{estado}</Etiqueta>;
}
