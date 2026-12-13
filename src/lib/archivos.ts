/*
 * Validación de archivos adjuntos (se usa en el navegador y en el servidor).
 * La base de datos repite la validación de tipo, extensión y tamaño.
 */
import { TAMANO_MAXIMO, TIPOS_ARCHIVO } from "@/lib/compras";

/** Extensiones permitidas por tipo (igual que app.extension_permitida). */
export const EXTENSIONES: Record<string, string[]> = {
  "application/pdf": ["pdf"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "application/msword": ["doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/vnd.ms-excel": ["xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "text/plain": ["txt"],
  "text/csv": ["csv"],
};
const POR_EXTENSION = Object.fromEntries(Object.entries(EXTENSIONES).flatMap(([m, exts]) => exts.map((x) => [x, m])));
export const ACEPTA = [...Object.keys(TIPOS_ARCHIVO), ...Object.keys(POR_EXTENSION).map((x) => `.${x}`)].join(",");

export const extension = (nombre: string) => (/\.([a-z0-9]{1,5})$/i.exec(nombre)?.[1] ?? "").toLowerCase();

/** Tipo del archivo: el que informa el navegador o, si falta (p. ej. CSV en Windows), el de su extensión. */
export function tipoDeArchivo(nombre: string, tipoNavegador: string) {
  if (tipoNavegador && tipoNavegador in TIPOS_ARCHIVO) return tipoNavegador;
  const ext = extension(nombre);
  if (!tipoNavegador || tipoNavegador === "application/octet-stream" || tipoNavegador === "application/vnd.ms-excel") return POR_EXTENSION[ext] ?? tipoNavegador;
  return tipoNavegador;
}

/** Valida nombre, tipo y tamaño. Devuelve el mensaje de error o null. */
export function validarArchivo(nombre: string, tipo: string, tamano: number): string | null {
  if (!(tipo in TIPOS_ARCHIVO)) return `"${nombre}": formato no permitido. Use PDF, Word, Excel, JPG, JPEG o PNG.`;
  if (!EXTENSIONES[tipo].includes(extension(nombre))) return `"${nombre}": la extensión no corresponde a un formato permitido.`;
  if (tamano <= 0) return `"${nombre}" está vacío.`;
  if (tamano > TAMANO_MAXIMO) return `"${nombre}" pesa más de 10 MB.`;
  return null;
}

/**
 * Revisa los primeros bytes del archivo: deben corresponder a su tipo (un
 * ejecutable renombrado a .pdf no pasa). Devuelve true si el contenido es coherente.
 */
export function firmaValida(tipo: string, bytes: Uint8Array): boolean {
  const empieza = (...b: number[]) => b.every((v, i) => bytes[i] === v);
  switch (tipo) {
    case "application/pdf": return empieza(0x25, 0x50, 0x44, 0x46); // %PDF
    case "image/png": return empieza(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/jpeg": return empieza(0xff, 0xd8, 0xff);
    case "image/webp": return empieza(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": return empieza(0x50, 0x4b, 0x03, 0x04); // ZIP (Office)
    case "application/msword":
    case "application/vnd.ms-excel": return empieza(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1); // Office 97-2003
    case "text/plain":
    case "text/csv": {
      const muestra = bytes.subarray(0, 4096);
      return !muestra.includes(0) && !empieza(0x4d, 0x5a); // sin bytes nulos ni cabecera de ejecutable
    }
    default: return false;
  }
}
