/*
 * Tiempos de compra (mismo cálculo que la base de datos: public.dias_compra y
 * app.sumar_dias_habiles). Se usa en el formulario para mostrar la fecha real;
 * la validación definitiva la hace la base de datos al enviar.
 */
export type Plazo = { prioridad: string; dias_habiles: number; descripcion: string | null };
export type CategoriaFicha = { id: string; nombre: string; dias_atencion: number | null; guia_ficha: string | null };
export type CriterioPrioridad = { id: string; prioridad: string; nombre: string; descripcion: string | null };

export function sumarDiasHabiles(desde: string, dias: number) {
  const d = new Date(`${desde}T12:00:00Z`);
  let n = 0;
  while (n < dias) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dia = d.getUTCDay();
    if (dia !== 0 && dia !== 6) n++;
  }
  return d.toISOString().slice(0, 10);
}

export function diasCompra(plazos: Plazo[], prioridad: string, categoria?: CategoriaFicha | null) {
  const base = plazos.find((p) => p.prioridad === prioridad)?.dias_habiles ?? 15;
  return ["MEDIA", "BAJA"].includes(prioridad) ? Math.max(base, categoria?.dias_atencion ?? 0) : base;
}

export const fechaLegible = (f: string) => f.split("-").reverse().join("/");

/** Qué significa cada prioridad (se muestra al solicitante). */
export const GUIA_PRIORIDAD: Record<string, string> = {
  URGENTE: "Riesgo para personas, operación detenida (o en menos de 72 h), sanción legal inminente o emergencia. Exige criterio, justificación y documento de respaldo.",
  ALTA: "Riesgo de parar la operación en 2 semanas, compromiso firme con cliente, requisito regulatorio o hito de proyecto. Exige criterio y justificación.",
  MEDIA: "Necesidad planificada o mejora operativa con fecha deseada. Es la prioridad normal.",
  BAJA: "Mejora o conveniencia sin impacto en la operación; hay stock suficiente.",
};
