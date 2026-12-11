export const ESTADOS_OC = {
  BORRADOR: { etiqueta: "Borrador", color: "gris" },
  EN_APROBACION: { etiqueta: "En aprobación (excede lo aprobado)", color: "azul" },
  EMITIDA: { etiqueta: "Emitida", color: "verde" },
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
};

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
export const ENTIDADES_ADJUNTO = ["SOLICITUD", "COTIZACION", "OC"] as const;
export type EntidadAdjunto = (typeof ENTIDADES_ADJUNTO)[number];

export function tamanoLegible(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
