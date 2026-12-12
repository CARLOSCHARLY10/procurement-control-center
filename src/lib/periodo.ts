import { hoyEcuador } from "@/lib/solicitudes";

const fecha = /^\d{4}-\d{2}-\d{2}$/;

/** Periodo de consulta en fechas de Ecuador (por defecto: desde el 1 de enero hasta hoy). */
export function periodo(desde: unknown, hasta: unknown) {
  const hoy = hoyEcuador();
  let d = typeof desde === "string" && fecha.test(desde) ? desde : `${hoy.slice(0, 4)}-01-01`;
  let h = typeof hasta === "string" && fecha.test(hasta) ? hasta : hoy;
  if (d > h) [d, h] = [h, d];
  return { desde: d, hasta: h, hoy };
}

/** Límites del periodo como instantes (Ecuador es UTC-5 todo el año). */
export function limites(desde: string, hasta: string) {
  return { ini: `${desde}T00:00:00-05:00`, fin: `${hasta}T23:59:59.999-05:00` };
}
