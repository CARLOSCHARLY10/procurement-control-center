export type EstadoFormulario = { ok?: boolean; mensaje?: string; errores?: Record<string, string> } | null;

/** Traduce errores técnicos de la base de datos a mensajes comprensibles. */
export function mensajeError(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "Ocurrió un error inesperado.";
  if (error.code === "42501") return "No tiene permiso para realizar esta acción.";
  if (error.code === "23505") return "Ya existe un registro con ese código o nombre.";
  if (error.code === "23503") return "El registro relacionado no existe o no está disponible.";
  if (error.code === "23514") return "Algún dato no cumple el formato requerido.";
  if (error.code === "P0001" && error.message) return error.message; // reglas de negocio de la base de datos
  return "No se pudo completar la operación. Intente de nuevo.";
}
