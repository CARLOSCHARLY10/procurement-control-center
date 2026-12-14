export const ESTADOS_SOLICITUD = {
  BORRADOR: { etiqueta: "Borrador", color: "gris" },
  EN_APROBACION: { etiqueta: "En aprobación", color: "azul" },
  APROBADA: { etiqueta: "Aprobada", color: "verde" },
  EN_GESTION: { etiqueta: "En gestión de compra", color: "azul" },
  CERRADA: { etiqueta: "Cerrada", color: "gris" },
  RECHAZADA: { etiqueta: "Rechazada", color: "rojo" },
  ANULADA: { etiqueta: "Anulada", color: "rojo" },
} as const;
export type EstadoSolicitud = keyof typeof ESTADOS_SOLICITUD;

export const PRIORIDADES = { NORMAL: "Normal", URGENTE: "Urgente" } as const;
export type Prioridad = keyof typeof PRIORIDADES;

export const DECISIONES = {
  PENDIENTE: { etiqueta: "Pendiente", color: "azul" },
  APROBADA: { etiqueta: "Aprobada", color: "verde" },
  RECHAZADA: { etiqueta: "Rechazada", color: "rojo" },
  DEVUELTA: { etiqueta: "Devuelta", color: "gris" },
  OMITIDA: { etiqueta: "No requerida", color: "gris" },
} as const;

export const TIPOS_APROBADOR = {
  APROBADOR_AREA: "Aprobador del área",
  JEFATURA: "Jefatura de Compras",
  USUARIO: "Persona específica",
  ANALISTA_COMPRAS: "Analista de Compras (revisa y aprueba)",
} as const;

export const ACCIONES_HISTORIAL: Record<string, string> = {
  ENVIAR: "Enviada a aprobación",
  APROBAR: "Aprobada",
  RECHAZAR: "Rechazada",
  DEVOLVER: "Devuelta para corregir",
  ANULAR: "Anulada",
  ASIGNAR: "Analista de compras asignado",
  REASIGNAR: "Analista de compras reasignado",
  ASIGNAR_REVISION: "Analista de compras asignado para revisar y aprobar",
  REASIGNAR_REVISION: "Analista de compras reasignado para revisar y aprobar",
  PASAR_A_GESTION: "Pasa a gestión de compra con el analista que la aprobó",
  CERRAR: "Solicitud cerrada (compra completada)",
  CERRAR_AUTOMATICO: "Cerrada automáticamente (todo recibido)",
  EMITIR: "Orden de compra emitida",
  ENVIAR_APROBACION: "Enviada a aprobación de Jefatura (excede lo aprobado)",
  ADJUDICAR: "Oferta adjudicada",
  RETIRAR_ADJUDICACION: "Adjudicación retirada",
  VERIFICAR_APROBACION_GERENCIA: "Aprobación de la gerencia verificada por Compras",
};

export function accionHistorial(accion: string) {
  if (accion.startsWith("APROBAR_NIVEL_")) return `Aprobado el nivel ${accion.slice(14)}`;
  return ACCIONES_HISTORIAL[accion] ?? accion;
}

const formatoMoneda = new Intl.NumberFormat("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function dinero(valor: number | string | null | undefined, moneda = "USD") {
  return `${moneda} ${formatoMoneda.format(Number(valor ?? 0))}`;
}

export function hoyEcuador() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date());
}
