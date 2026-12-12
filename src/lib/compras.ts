export const ESTADOS_OC = {
  BORRADOR: { etiqueta: "Borrador", color: "gris" },
  EN_APROBACION: { etiqueta: "En aprobación (excede lo aprobado)", color: "azul" },
  EMITIDA: { etiqueta: "Emitida", color: "verde" },
  RECEPCION_PARCIAL: { etiqueta: "Recepción parcial", color: "azul" },
  RECIBIDA: { etiqueta: "Recibida", color: "verde" },
  CERRADA: { etiqueta: "Cerrada", color: "gris" },
  ANULADA: { etiqueta: "Anulada", color: "rojo" },
} as const;
export type EstadoOC = keyof typeof ESTADOS_OC;

export const TIPOS_IDENTIFICACION = {
  RUC: "RUC (13 dígitos)",
  CEDULA: "Cédula (10 dígitos)",
  PASAPORTE: "Pasaporte",
  EXTERIOR: "Proveedor del exterior",
} as const;
export type TipoIdentificacion = keyof typeof TIPOS_IDENTIFICACION;

export const ACCIONES_OC: Record<string, string> = {
  EMITIR: "Emitida",
  ENVIAR_APROBACION: "Enviada a aprobación de Jefatura (excede lo aprobado)",
  APROBAR: "Aprobada por Jefatura y emitida",
  DEVOLVER: "Devuelta al comprador para corregir",
  ANULAR: "Anulada",
  RECEPCION_PARCIAL: "Recepción parcial",
  RECEPCION_TOTAL: "Recibida completa",
  CERRAR: "Cerrada",
  CERRAR_CON_SALDO: "Cerrada con saldo pendiente",
};

/** Estados de OC que cuentan como compromiso de la solicitud. */
export const ESTADOS_COMPROMETIDOS = ["EN_APROBACION", "EMITIDA", "RECEPCION_PARCIAL", "RECIBIDA", "CERRADA"];
/** Estados de OC pendientes de entrega. */
export const ESTADOS_POR_ENTREGAR = ["EMITIDA", "RECEPCION_PARCIAL"];

export const TIPOS_SEGUIMIENTO = {
  CONFIRMADA_PROVEEDOR: "Proveedor confirmó la orden",
  EN_TRANSITO: "Pedido en camino",
  RETRASO: "Retraso (nueva fecha)",
  NOTA: "Nota interna",
} as const;
export type TipoSeguimiento = keyof typeof TIPOS_SEGUIMIENTO;

/** Días de atraso respecto de la fecha de entrega (0 si no está atrasada). */
export function diasAtraso(fechaEntrega: string | null, hoy: string) {
  if (!fechaEntrega || fechaEntrega >= hoy) return 0;
  return Math.round((Date.parse(hoy) - Date.parse(fechaEntrega)) / 864e5);
}

/** Tipos de archivo permitidos (deben coincidir con el bucket y la base de datos). */
export const TIPOS_ARCHIVO: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPG",
  "image/webp": "WEBP",
  "application/msword": "Word",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word",
  "application/vnd.ms-excel": "Excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel",
  "text/plain": "Texto",
  "text/csv": "CSV",
};
export const TAMANO_MAXIMO = 10 * 1024 * 1024;
export const ENTIDADES_ADJUNTO = ["SOLICITUD", "COTIZACION", "OC", "RECEPCION", "AHORRO"] as const;
export type EntidadAdjunto = (typeof ENTIDADES_ADJUNTO)[number];

export function tamanoLegible(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const VALIDACION_TECNICA = {
  PENDIENTE: { etiqueta: "Validación pendiente", color: "gris" },
  CUMPLE: { etiqueta: "Cumple", color: "verde" },
  NO_CUMPLE: { etiqueta: "No cumple", color: "rojo" },
} as const;
export type ValidacionTecnica = keyof typeof VALIDACION_TECNICA;

export const ESTADOS_AHORRO = {
  REGISTRADO: { etiqueta: "Por validar", color: "azul" },
  VALIDADO: { etiqueta: "Validado", color: "verde" },
  RECHAZADO: { etiqueta: "Rechazado", color: "rojo" },
} as const;
export type EstadoAhorro = keyof typeof ESTADOS_AHORRO;

export const TIPOS_CRITERIO = { PRECIO: "Automático (precio)", PLAZO: "Automático (plazo)", MANUAL: "Puntaje manual 0-10" } as const;
export type TipoCriterio = keyof typeof TIPOS_CRITERIO;

export function porcentaje(parte: number, total: number) {
  return total ? `${((parte / total) * 100).toLocaleString("es-EC", { maximumFractionDigits: 1 })} %` : "—";
}
