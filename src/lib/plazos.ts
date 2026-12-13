/*
 * Tiempos de compra (mismo cálculo que la base de datos: public.dias_compra y
 * app.sumar_dias_habiles). Se usa en el formulario para mostrar la fecha real;
 * la validación definitiva la hace la base de datos al enviar.
 */
export type Plazo = { prioridad: string; dias_habiles: number; descripcion: string | null };
export type CategoriaFicha = { id: string; nombre: string; dias_atencion: number | null; guia_ficha: string | null; tipo_compra_defecto: string | null };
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

/** Tipos de compra: definen el plazo salvo en Urgente. */
export const TIPOS_COMPRA = { RECURRENTE: "Recurrente", NO_RECURRENTE: "No recurrente", PROYECTO_INVERSION: "Proyecto / inversión" } as const;
export const GUIA_TIPO_COMPRA: Record<string, string> = {
  RECURRENTE: "Se compra con frecuencia, con proveedores y precios conocidos (útiles, insumos, repuestos habituales, servicios periódicos).",
  NO_RECURRENTE: "Compra nueva o puntual: hay que buscar proveedores, cotizar, comparar y aprobar (equipos, proyectos, servicios especiales).",
  PROYECTO_INVERSION: "Iniciativa con objetivo propio, etapas o inversión: requiere evaluación técnica y económica (obras, sistemas, automatizaciones).",
};

export const NOMBRE_PLAZO: Record<string, string> = { URGENTE: "Urgente", RECURRENTE: "Recurrente", NO_RECURRENTE: "No recurrente", PROYECTO_INVERSION: "Proyecto / inversión" };

/** El único selector que ve el solicitante. */
export const OPCIONES_COMPRA = { RECURRENTE: "Recurrente", NO_RECURRENTE: "No recurrente", PROYECTO_INVERSION: "Proyecto / inversión", URGENTE: "Urgente" } as const;

/** Cómo se muestra una solicitud: Urgente, o su tipo de compra. */
export function tipoSolicitud(prioridad: string | null | undefined, tipo: string | null | undefined) {
  if (prioridad === "URGENTE") return "Urgente";
  return tipo ? OPCIONES_COMPRA[tipo as keyof typeof OPCIONES_COMPRA] ?? tipo : "Sin clasificar";
}

/** Tipo efectivo: el elegido o, si no hay, el que sugiere la categoría. */
export const tipoEfectivo = (tipo: string | null | undefined, categoria?: CategoriaFicha | null) =>
  tipo || categoria?.tipo_compra_defecto || "";

/**
 * Urgente manda sobre todo. En las demás prioridades el plazo lo da el tipo de
 * compra (si falta, No recurrente) y una categoría con plazo propio mayor lo impone.
 */
export function diasCompra(plazos: Plazo[], prioridad: string, tipo: string | null | undefined, categoria?: CategoriaFicha | null) {
  const de = (k: string, def: number) => plazos.find((p) => p.prioridad === k)?.dias_habiles ?? def;
  if (prioridad === "URGENTE") return de("URGENTE", 2);
  const t = tipoEfectivo(tipo, categoria) || "NO_RECURRENTE";
  return Math.max(de(t, t === "RECURRENTE" ? 7 : 15), categoria?.dias_atencion ?? 0);
}

export const fechaLegible = (f: string) => f.split("-").reverse().join("/");

/** Qué significa cada prioridad (se muestra al solicitante). */
export const GUIA_PRIORIDAD: Record<string, string> = {
  NORMAL: "Toda compra planificada. El plazo lo da el tipo de compra (recurrente o no recurrente).",
  URGENTE: "Riesgo para personas, operación detenida (o en menos de 72 h), sanción legal inminente o emergencia. Exige criterio, justificación y documento de respaldo. La falta de planificación no la convierte en urgente.",
};
