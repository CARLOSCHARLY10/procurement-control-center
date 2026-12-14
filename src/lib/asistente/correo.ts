/**
 * Informe de la solicitud para las personas a informar: se arma solo con las respuestas del solicitante
 * (sin agregar datos) y se usa tanto en la vista previa como en el correo que se envía.
 */
import { NOMBRE_APOYO, NOMBRE_NECESIDAD, OPCIONES_DISPONIBILIDAD, OPCIONES_PLANIFICACION, OPCIONES_VALOR } from "./catalogo";
import { componerImpacto, componerJustificacion, generarDescripcion, nombreAprobacionUrgencia, pendientesDeConfirmar, textoCantidad, type EstadoAsistente } from "./motor";

export const MAX_CORREOS = 10;
const CORREO = /^[^\s@<>(),;:"']+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

/** Normaliza y valida una dirección (null si no es válida). */
export function correoValido(c: string): string | null {
  const v = c.trim().toLowerCase();
  return v.length <= 254 && CORREO.test(v) ? v : null;
}

/** Separa un texto pegado («a@x.com; b@y.com») en direcciones. */
export const separarCorreos = (texto: string) => texto.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);

/** ¿El dominio del correo está en la lista de dominios corporativos permitidos? */
export function dominioPermitido(correo: string, dominios: string[]) {
  const d = correo.split("@")[1]?.toLowerCase() ?? "";
  return dominios.some((x) => d === x || d.endsWith(`.${x}`));
}

/** Dominios corporativos configurados (variable CORREO_DOMINIOS_PERMITIDOS, separados por coma). */
export const dominiosConfigurados = (valor: string | undefined) =>
  (valor ?? "").split(",").map((x) => x.trim().toLowerCase().replace(/^@/, "")).filter(Boolean);

export type ContextoInforme = {
  codigo: string | null; empresa: string; solicitante: string; area: string | null; categoria: string | null;
  criterioUrgencia: string | null; licitacion: string; total: number; adjuntos: number; url: string | null; fechaEnvio: string;
};

const dinero = (n: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(n);
const fecha = (f: string) => f.split("-").reverse().join("/");
const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Filas del informe (etiqueta, valor). */
export function filasInforme(e: EstadoAsistente, c: ContextoInforme): [string, string][] {
  const P = "Pendiente de confirmar";
  const op = <T extends readonly (readonly [string, string])[]>(lista: T, k: string) => lista.find(([x]) => x === k)?.[1] ?? P;
  const filas: [string, string][] = [
    ["Solicitud", c.codigo ?? "Se asigna al enviar"],
    ["Empresa", c.empresa],
    ["Solicitante", `${c.solicitante}${c.area ? ` · ${c.area}` : ""}`],
    ["Necesidad", e.necesidad_tipo ? NOMBRE_NECESIDAD[e.necesidad_tipo] : P],
    ["Qué se necesita", e.titulo.trim() || P],
    ["Cantidad", textoCantidad(e) ?? P],
    ["Categoría", c.categoria ?? P],
    ["Tipo de compra", { RECURRENTE: "Compra recurrente", NO_RECURRENTE: "Compra no recurrente", PROYECTO_INVERSION: "Proyecto / inversión", "": P }[e.tipo_compra]],
  ];
  if (e.urgente) {
    filas.push(["Urgencia", `Sí${c.criterioUrgencia ? ` · ${c.criterioUrgencia}` : ""}`]);
    filas.push(["Qué pasó", e.justificacion_urgencia.trim() || componerJustificacion(e) || P]);
    filas.push(["Si no llega a tiempo", e.impacto_no_compra.trim() || componerImpacto(e) || P]);
    filas.push(["Aprobación de la alta gerencia", nombreAprobacionUrgencia(e.r.urg_aprobacion) ?? P]);
  }
  filas.push(
    ["Fecha requerida", e.fecha_requerida ? fecha(e.fecha_requerida) : P],
    ["Planificación anual", op(OPCIONES_PLANIFICACION, e.planificacion_anual)],
    ["Valor estimado", c.total > 0 ? dinero(c.total) : op(OPCIONES_VALOR, e.conocimiento_valor)],
    ["Disponibilidad presupuestaria", op(OPCIONES_DISPONIBILIDAD, e.disponibilidad_presupuesto)],
    ["Licitación", c.licitacion],
    ["Qué se espera de Compras", e.apoyo_compras.length ? e.apoyo_compras.map((a) => NOMBRE_APOYO[a] ?? a).join(", ") : P],
    ["Archivos adjuntos", c.adjuntos ? `${c.adjuntos}` : "Ninguno"],
  );
  return filas;
}

/** Asunto, texto y HTML del correo. */
export function informeSolicitud(e: EstadoAsistente, c: ContextoInforme) {
  const filas = filasInforme(e, c);
  const descripcion = (e.descripcion_editada ?? generarDescripcion(e)).trim();
  const pendientes = pendientesDeConfirmar(e, c.adjuntos).filter((p) => !p.startsWith("Documentos de apoyo"));
  const asunto = `${e.urgente ? "[URGENTE] " : ""}Solicitud de compra ${c.codigo ?? ""}: ${e.titulo.trim()}`.replace(/\s+/g, " ").slice(0, 180);
  const aviso = "Este es un resumen informativo generado por la plataforma de Compras a partir de las respuestas del solicitante. No autoriza la contratación: la solicitud la revisa y aprueba el Analista de Compras.";
  const texto = [
    `${c.solicitante} registró una solicitud de compra el ${c.fechaEnvio} y te incluyó entre las personas a informar.`,
    "",
    ...filas.map(([k, v]) => `${k}: ${v}`),
    "",
    "Descripción:",
    descripcion,
    ...(pendientes.length ? ["", `Por confirmar con Compras: ${pendientes.join(", ")}.`] : []),
    ...(c.url ? ["", `Ver la solicitud: ${c.url}`] : []),
    "",
    aviso,
  ].join("\n");
  const html = `<!doctype html><html lang="es"><body style="font-family:Arial,sans-serif;color:#0f172a;font-size:14px">
<p>${escapar(c.solicitante)} registró una solicitud de compra el ${escapar(c.fechaEnvio)} y te incluyó entre las personas a informar.</p>
${e.urgente ? `<p style="background:#fee2e2;color:#991b1b;padding:8px;border-radius:6px"><strong>Compra urgente.</strong> Debe contar con la aprobación de la Gerencia General o de la Gerencia Financiera.</p>` : ""}
<table cellpadding="6" style="border-collapse:collapse;border:1px solid #e2e8f0">${filas
    .map(([k, v]) => `<tr><td style="border:1px solid #e2e8f0;color:#475569;width:220px">${escapar(k)}</td><td style="border:1px solid #e2e8f0">${escapar(v)}</td></tr>`)
    .join("")}</table>
<p><strong>Descripción</strong><br>${escapar(descripcion).replace(/\n/g, "<br>")}</p>
${pendientes.length ? `<p><strong>Por confirmar con Compras:</strong> ${escapar(pendientes.join(", "))}.</p>` : ""}
${c.url ? `<p><a href="${escapar(c.url)}">Ver la solicitud en la plataforma</a> (requiere acceso)</p>` : ""}
<p style="color:#64748b;font-size:12px">${escapar(aviso)}</p></body></html>`;
  return { asunto, texto, html };
}
