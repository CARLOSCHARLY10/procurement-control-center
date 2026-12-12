/**
 * CSV para Excel en español: separador ";", decimales con coma y BOM UTF-8.
 * Las celdas que empiezan con = + - @ se neutralizan (evita fórmulas maliciosas).
 */
export type Columna<T> = { titulo: string; valor: (fila: T) => string | number | boolean | null | undefined };

function celda(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "";
  let texto: string;
  if (typeof v === "number") texto = Number.isFinite(v) ? String(v).replace(".", ",") : "";
  else if (typeof v === "boolean") texto = v ? "Sí" : "No";
  else texto = v;
  if (/^[=+\-@\t\r]/.test(texto) && typeof v !== "number") texto = `'${texto}`;
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function generarCsv<T>(columnas: Columna<T>[], filas: T[]): string {
  const lineas = [columnas.map((c) => celda(c.titulo)).join(";"), ...filas.map((f) => columnas.map((c) => celda(c.valor(f))).join(";"))];
  return "﻿" + lineas.join("\r\n") + "\r\n";
}
