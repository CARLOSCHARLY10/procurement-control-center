import "server-only";
import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ESTADOS_SOLICITUD } from "@/lib/solicitudes";
import { tipoSolicitud } from "@/lib/plazos";
import { ESTADOS_OC, TIPOS_IDENTIFICACION } from "@/lib/compras";
import { limites } from "@/lib/periodo";
import type { Comparativo } from "@/lib/comparativo";

/*
 * Reportes de compras en Excel (.xlsx) con formato: hoja Resumen con indicadores
 * y desgloses con barras, y hojas de detalle como Tablas de Excel (filtros,
 * totales, encabezado fijo). Toda la información se lee con la sesión del usuario,
 * así que cada persona solo exporta lo que sus permisos le dejan ver.
 */

const MAX = 10000;
const AZUL = "FF1D4ED8";
const AZUL_CLARO = "FFEFF6FF";
const GRIS = "FF64748B";
const ROJO_CLARO = "FFFEE2E2";
const ROJO = "FF991B1B";
const VERDE_CLARO = "FFDCFCE7";
const VERDE = "FF166534";
const MONEDA = '"USD" #,##0.00';
const FECHA = "dd/mm/yyyy";
const FECHA_HORA = "dd/mm/yyyy hh:mm";

type Fila = Record<string, unknown>;
type Rel = Record<string, unknown> | null | undefined;
const r = (v: unknown) => (v ?? null) as Rel;
const t = (v: unknown) => (v == null ? "" : String(v));
const n = (v: unknown) => (v == null || v === "" ? null : Number(v));

/** Fecha 'AAAA-MM-DD' como fecha de Excel (sin desfase de zona horaria). */
function fecha(v: unknown): Date | null {
  if (!v) return null;
  const [y, m, d] = String(v).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
/** Instante como fecha y hora de Ecuador (UTC-5). */
function fechaHora(v: unknown): Date | null {
  if (!v) return null;
  return new Date(new Date(String(v)).getTime() - 5 * 3600 * 1000);
}
function hoyEc(): Date {
  return fecha(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil" }).format(new Date()))!;
}
const diasEntre = (a: Date | null, b: Date | null) => (a && b ? Math.round((b.getTime() - a.getTime()) / 864e5) : null);
const centro = (c: Rel) => (c ? `${t(c.codigo)} · ${t(c.nombre)}` : "");
const etiquetaSol = (v: unknown) => ESTADOS_SOLICITUD[v as keyof typeof ESTADOS_SOLICITUD]?.etiqueta ?? t(v);
const etiquetaOC = (v: unknown) => ESTADOS_OC[v as keyof typeof ESTADOS_OC]?.etiqueta ?? t(v);

// -----------------------------------------------------------------------------
// Lectura de datos (RLS del usuario)
// -----------------------------------------------------------------------------
const SOL = "codigo, titulo, estado, prioridad, tipo_compra, monto_estimado, fecha_requerida, enviada_en, aprobada_en, asignada_en, cerrada_en, area:areas(nombre), centro:centros_costo(codigo, nombre), categoria:categorias_compra(nombre), solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo), comprador:perfiles!solicitudes_comprador_id_fkey(nombre_completo)";
const SOL_EN_OC = "codigo, monto_estimado, area:areas(nombre), centro:centros_costo(codigo, nombre), categoria:categorias_compra(nombre), solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo)";

async function leer(supabase: SupabaseClient, desde: string, hasta: string, hojas: Set<string>) {
  const { ini, fin } = limites(desde, hasta);
  const vacio = Promise.resolve({ data: [] as Fila[], error: null });
  const [sol, oc, lin, rec, prov] = await Promise.all([
    hojas.has("solicitudes")
      ? supabase.from("solicitudes").select(SOL).not("codigo", "is", null).gte("enviada_en", ini).lte("enviada_en", fin).order("enviada_en").limit(MAX)
      : vacio,
    hojas.has("ordenes") || hojas.has("resumen")
      ? supabase.from("ordenes_compra")
          .select(`codigo, estado, monto_total, fecha_entrega, condiciones_pago, emitida_en, recibida_en, cerrada_en, anulada_en, requiere_aprobacion, proveedor:proveedores(razon_social, identificacion), comprador:perfiles!ordenes_compra_comprador_id_fkey(nombre_completo), solicitud:solicitudes(${SOL_EN_OC})`)
          .not("codigo", "is", null).gte("emitida_en", ini).lte("emitida_en", fin).order("emitida_en").limit(MAX)
      : vacio,
    hojas.has("lineas-oc")
      ? supabase.from("oc_lineas")
          .select(`orden, descripcion, cantidad, unidad, precio_unitario, subtotal, oc:ordenes_compra!inner(codigo, estado, emitida_en, proveedor:proveedores(razon_social), solicitud:solicitudes(${SOL_EN_OC}))`)
          .not("oc.codigo", "is", null).gte("oc.emitida_en", ini).lte("oc.emitida_en", fin).limit(MAX)
      : vacio,
    hojas.has("recepciones")
      ? supabase.from("recepciones")
          .select(`codigo, fecha_recepcion, conforme, observaciones, registrado_en, receptor:perfiles!recepciones_recibido_por_fkey(nombre_completo), oc:ordenes_compra(codigo, proveedor:proveedores(razon_social), solicitud:solicitudes(${SOL_EN_OC}))`)
          .gte("registrado_en", ini).lte("registrado_en", fin).order("registrado_en").limit(MAX)
      : vacio,
    hojas.has("proveedores")
      ? supabase.from("proveedores").select("tipo_identificacion, identificacion, razon_social, nombre_comercial, contacto, email, telefono, ciudad, activo").order("razon_social").limit(MAX)
      : vacio,
  ]);
  const error = sol.error || oc.error || lin.error || rec.error || prov.error;
  if (error) throw new Error("No se pudo leer la información");
  return {
    solicitudes: (sol.data ?? []) as Fila[], ordenes: (oc.data ?? []) as Fila[], lineas: (lin.data ?? []) as Fila[],
    recepciones: (rec.data ?? []) as Fila[], proveedores: (prov.data ?? []) as Fila[],
  };
}

// -----------------------------------------------------------------------------
// Utilidades de formato
// -----------------------------------------------------------------------------
type Columna = { titulo: string; ancho: number; formato?: string; total?: "sum" | "count" | "average"; valor: (f: Fila) => unknown };

function encabezadoHoja(ws: ExcelJS.Worksheet, titulo: string, subtitulo: string, columnas: number) {
  ws.mergeCells(1, 1, 1, Math.max(columnas, 4));
  const c1 = ws.getCell(1, 1);
  c1.value = titulo;
  c1.font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
  c1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
  c1.alignment = { vertical: "middle", indent: 1 };
  ws.getRow(1).height = 30;
  ws.mergeCells(2, 1, 2, Math.max(columnas, 4));
  const c2 = ws.getCell(2, 1);
  c2.value = subtitulo;
  c2.font = { italic: true, size: 10, color: { argb: GRIS } };
  c2.alignment = { indent: 1 };
}

function hojaTabla(libro: ExcelJS.Workbook, nombre: string, titulo: string, subtitulo: string, columnas: Columna[], filas: Fila[],
  resaltar?: { columna: number; rojo?: string[]; verde?: string[] }) {
  const ws = libro.addWorksheet(nombre, {
    properties: { tabColor: { argb: AZUL } },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  encabezadoHoja(ws, titulo, subtitulo, columnas.length);
  const inicio = 4;
  columnas.forEach((c, i) => { ws.getColumn(i + 1).width = c.ancho; });
  if (!filas.length) {
    ws.getCell(inicio, 1).value = "Sin registros en el periodo.";
    ws.getCell(inicio, 1).font = { italic: true, color: { argb: GRIS } };
    return ws;
  }
  ws.addTable({
    name: `Tabla_${nombre.replace(/[^A-Za-z]/g, "")}`,
    ref: `A${inicio}`,
    headerRow: true,
    totalsRow: true,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: columnas.map((c, i) => ({
      name: c.titulo,
      filterButton: true,
      ...(i === 0 ? { totalsRowLabel: `Total (${filas.length})` } : c.total ? { totalsRowFunction: c.total } : {}),
    })),
    rows: filas.map((f) => columnas.map((c) => c.valor(f) as ExcelJS.CellValue)),
  });
  columnas.forEach((c, i) => {
    if (c.formato) for (let fila = inicio + 1; fila <= inicio + filas.length + 1; fila++) ws.getCell(fila, i + 1).numFmt = c.formato;
  });
  ws.getRow(inicio).height = 32;
  ws.getRow(inicio).alignment = { wrapText: true, vertical: "middle" };
  ws.views = [{ state: "frozen", ySplit: inicio, xSplit: 1 }];
  if (resaltar) {
    const col = ws.getColumn(resaltar.columna).letter;
    const rango = `${col}${inicio + 1}:${col}${inicio + filas.length}`;
    const reglas: ExcelJS.ConditionalFormattingRule[] = [];
    for (const texto of resaltar.rojo ?? []) {
      reglas.push({ type: "containsText", operator: "containsText", text: texto, priority: 1,
        style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: ROJO_CLARO } }, font: { color: { argb: ROJO }, bold: true } } });
    }
    for (const texto of resaltar.verde ?? []) {
      reglas.push({ type: "containsText", operator: "containsText", text: texto, priority: 2,
        style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: VERDE_CLARO } }, font: { color: { argb: VERDE } } } });
    }
    if (reglas.length) ws.addConditionalFormatting({ ref: rango, rules: reglas });
  }
  return ws;
}

// -----------------------------------------------------------------------------
// Definición de las hojas de detalle
// -----------------------------------------------------------------------------
const colSolicitud = (k: (f: Fila) => Rel): Columna[] => [
  { titulo: "Solicitud", ancho: 18, valor: (f) => t(k(f)?.codigo) },
  { titulo: "Solicitante", ancho: 24, valor: (f) => t(r(k(f)?.solicitante)?.nombre_completo) },
  { titulo: "Área", ancho: 18, valor: (f) => t(r(k(f)?.area)?.nombre) },
  { titulo: "Centro de costo", ancho: 24, valor: (f) => centro(r(k(f)?.centro)) },
  { titulo: "Categoría de compra", ancho: 20, valor: (f) => t(r(k(f)?.categoria)?.nombre) },
];

const COLUMNAS = {
  solicitudes: [
    { titulo: "Código", ancho: 18, valor: (f) => t(f.codigo) },
    { titulo: "Título", ancho: 32, valor: (f) => t(f.titulo) },
    { titulo: "Estado", ancho: 20, valor: (f) => etiquetaSol(f.estado) },
    { titulo: "Tipo de compra", ancho: 15, valor: (f) => tipoSolicitud(f.prioridad as string, f.tipo_compra as string | null) },
    { titulo: "Solicitante", ancho: 24, valor: (f) => t(r(f.solicitante)?.nombre_completo) },
    { titulo: "Área", ancho: 18, valor: (f) => t(r(f.area)?.nombre) },
    { titulo: "Centro de costo", ancho: 24, valor: (f) => centro(r(f.centro)) },
    { titulo: "Categoría de compra", ancho: 20, valor: (f) => t(r(f.categoria)?.nombre) },
    { titulo: "Monto aprobado / estimado", ancho: 16, formato: MONEDA, total: "sum", valor: (f) => n(f.monto_estimado) },
    { titulo: "Fecha requerida", ancho: 12, formato: FECHA, valor: (f) => fecha(f.fecha_requerida) },
    { titulo: "Enviada", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.enviada_en) },
    { titulo: "Aprobada", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.aprobada_en) },
    { titulo: "Días para aprobar", ancho: 10, total: "average", formato: "0.0", valor: (f) => (f.aprobada_en && f.enviada_en ? (Date.parse(String(f.aprobada_en)) - Date.parse(String(f.enviada_en))) / 864e5 : null) },
    { titulo: "Analista de Compras", ancho: 22, valor: (f) => t(r(f.comprador)?.nombre_completo) },
    { titulo: "Asignada", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.asignada_en) },
    { titulo: "Cerrada", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.cerrada_en) },
  ] as Columna[],
  ordenes: [
    { titulo: "OC", ancho: 17, valor: (f) => t(f.codigo) },
    { titulo: "Estado", ancho: 18, valor: (f) => etiquetaOC(f.estado) },
    ...colSolicitud((f) => r(f.solicitud)),
    { titulo: "Proveedor", ancho: 28, valor: (f) => t(r(f.proveedor)?.razon_social) },
    { titulo: "RUC / Identificación", ancho: 16, valor: (f) => t(r(f.proveedor)?.identificacion) },
    { titulo: "Analista de Compras", ancho: 22, valor: (f) => t(r(f.comprador)?.nombre_completo) },
    { titulo: "Monto aprobado solicitud", ancho: 16, formato: MONEDA, valor: (f) => n(r(f.solicitud)?.monto_estimado) },
    { titulo: "Monto OC", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.monto_total) },
    { titulo: "Requirió aprobación por exceso", ancho: 12, valor: (f) => (f.requiere_aprobacion ? "Sí" : "No") },
    { titulo: "Condiciones de pago", ancho: 16, valor: (f) => t(f.condiciones_pago) },
    { titulo: "Fecha de entrega", ancho: 12, formato: FECHA, valor: (f) => fecha(f.fecha_entrega) },
    { titulo: "Emitida", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.emitida_en) },
    { titulo: "Recibida", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.recibida_en) },
    { titulo: "Cerrada", ancho: 16, formato: FECHA_HORA, valor: (f) => fechaHora(f.cerrada_en) },
    { titulo: "Situación de entrega", ancho: 18, valor: (f) => situacionEntrega(f) },
  ] as Columna[],
  "lineas-oc": [
    { titulo: "OC", ancho: 17, valor: (f) => t(r(f.oc)?.codigo) },
    { titulo: "Estado OC", ancho: 18, valor: (f) => etiquetaOC(r(f.oc)?.estado) },
    ...colSolicitud((f) => r(r(f.oc)?.solicitud)),
    { titulo: "Proveedor", ancho: 28, valor: (f) => t(r(r(f.oc)?.proveedor)?.razon_social) },
    { titulo: "Línea", ancho: 7, valor: (f) => n(f.orden) },
    { titulo: "Descripción", ancho: 36, valor: (f) => t(f.descripcion) },
    { titulo: "Cantidad", ancho: 10, formato: "#,##0.###", total: "sum", valor: (f) => n(f.cantidad) },
    { titulo: "Unidad", ancho: 8, valor: (f) => t(f.unidad) },
    { titulo: "Precio unitario", ancho: 14, formato: MONEDA, valor: (f) => n(f.precio_unitario) },
    { titulo: "Subtotal", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.subtotal) },
  ] as Columna[],
  recepciones: [
    { titulo: "Recepción", ancho: 18, valor: (f) => t(f.codigo) },
    { titulo: "OC", ancho: 17, valor: (f) => t(r(f.oc)?.codigo) },
    ...colSolicitud((f) => r(r(f.oc)?.solicitud)),
    { titulo: "Proveedor", ancho: 28, valor: (f) => t(r(r(f.oc)?.proveedor)?.razon_social) },
    { titulo: "Fecha de recepción", ancho: 12, formato: FECHA, valor: (f) => fecha(f.fecha_recepcion) },
    { titulo: "Resultado", ancho: 14, valor: (f) => (f.conforme ? "Conforme" : "No conforme") },
    { titulo: "Recibido por", ancho: 22, valor: (f) => t(r(f.receptor)?.nombre_completo) },
    { titulo: "Observaciones", ancho: 40, valor: (f) => t(f.observaciones) },
  ] as Columna[],
  proveedores: [
    { titulo: "Razón social", ancho: 32, valor: (f) => t(f.razon_social) },
    { titulo: "Tipo de identificación", ancho: 18, valor: (f) => TIPOS_IDENTIFICACION[f.tipo_identificacion as keyof typeof TIPOS_IDENTIFICACION] ?? t(f.tipo_identificacion) },
    { titulo: "Identificación", ancho: 16, valor: (f) => t(f.identificacion) },
    { titulo: "Nombre comercial", ancho: 22, valor: (f) => t(f.nombre_comercial) },
    { titulo: "Contacto", ancho: 20, valor: (f) => t(f.contacto) },
    { titulo: "Correo", ancho: 26, valor: (f) => t(f.email) },
    { titulo: "Teléfono", ancho: 14, valor: (f) => t(f.telefono) },
    { titulo: "Ciudad", ancho: 14, valor: (f) => t(f.ciudad) },
    { titulo: "Estado", ancho: 10, valor: (f) => (f.activo ? "Activo" : "Inactivo") },
  ] as Columna[],
  ahorros: [
    { titulo: "OC", ancho: 18, valor: (f) => t(f.oc_codigo) },
    { titulo: "Solicitud", ancho: 18, valor: (f) => t(f.solicitud_codigo) },
    { titulo: "Proveedor", ancho: 28, valor: (f) => t(f.proveedor) },
    { titulo: "Analista de Compras", ancho: 22, valor: (f) => t(f.comprador) },
    { titulo: "Área", ancho: 18, valor: (f) => t(f.area) },
    { titulo: "Categoría de compra", ancho: 20, valor: (f) => t(f.categoria) },
    { titulo: "Emitida", ancho: 12, formato: FECHA, valor: (f) => fechaHora(f.emitida_en) },
    { titulo: "Presupuesto", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.presupuesto) },
    { titulo: "Precio inicial", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.precio_inicial) },
    { titulo: "Precio final (OC)", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.precio_final) },
    { titulo: "Precio histórico", ancho: 15, formato: MONEDA, valor: (f) => n(f.precio_historico) },
    { titulo: "Mejor oferta que cumple", ancho: 15, formato: MONEDA, valor: (f) => n(f.mejor_oferta) },
    { titulo: "Ahorro negociado", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.ahorro_negociado) },
    { titulo: "% ahorro negociado", ancho: 11, formato: "0.0%", valor: (f) => (n(f.precio_inicial) ? Number(f.ahorro_negociado) / Number(f.precio_inicial) : null) },
    { titulo: "Ahorro vs. presupuesto", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.ahorro_presupuesto) },
    { titulo: "Ahorro vs. histórico", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.ahorro_historico) },
    { titulo: "Recibido", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.monto_recibido) },
    { titulo: "Ahorro realizado", ancho: 15, formato: MONEDA, total: "sum", valor: (f) => n(f.ahorro_realizado) },
    { titulo: "Estado", ancho: 12, valor: (f) => ({ REGISTRADO: "Por validar", VALIDADO: "Validado" } as Record<string, string>)[t(f.estado)] ?? t(f.estado) },
    { titulo: "Justificación", ancho: 40, valor: (f) => t(f.justificacion) },
  ] as Columna[],
};

function situacionEntrega(f: Fila): string {
  if (["CERRADA", "RECIBIDA"].includes(String(f.estado))) {
    const entrega = fecha(f.fecha_entrega);
    const recibida = fechaHora(f.recibida_en);
    if (!recibida) return "Cerrada con saldo";
    if (!entrega) return "Recibida";
    return recibida.getTime() <= entrega.getTime() + 864e5 - 1 ? "Recibida a tiempo" : "Recibida con atraso";
  }
  if (["EMITIDA", "RECEPCION_PARCIAL"].includes(String(f.estado))) {
    const atraso = diasEntre(fecha(f.fecha_entrega), hoyEc());
    return atraso && atraso > 0 ? `Atrasada ${atraso} días` : "En plazo";
  }
  return "";
}

// -----------------------------------------------------------------------------
// Hoja Resumen
// -----------------------------------------------------------------------------
type Indicadores = Record<string, number | null>;

function agrupar(filas: Fila[], clave: (f: Fila) => string) {
  const mapa = new Map<string, { monto: number; oc: number }>();
  for (const f of filas) {
    const k = clave(f) || "(sin dato)";
    const v = mapa.get(k) ?? { monto: 0, oc: 0 };
    v.monto += Number(f.monto_total ?? 0);
    v.oc += 1;
    mapa.set(k, v);
  }
  return [...mapa.entries()].map(([nombre, v]) => ({ nombre, ...v })).sort((a, b) => b.monto - a.monto);
}

function hojaResumen(libro: ExcelJS.Workbook, subtitulo: string, ind: Indicadores | null, ordenes: Fila[]) {
  const ws = libro.addWorksheet("Resumen", { properties: { tabColor: { argb: "FF16A34A" } }, views: [{ showGridLines: false }],
    pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  [26, 18, 12, 12, 4, 26, 18, 12, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  encabezadoHoja(ws, "Reporte de compras · Grupo Consenso", subtitulo, 9);

  // Tarjetas de indicadores (2 filas x 4)
  const vigentes = ordenes.filter((o) => o.estado !== "ANULADA");
  const montoOC = vigentes.reduce((s, o) => s + Number(o.monto_total ?? 0), 0);
  const tarjetas: [string, number | string | null, string?][] = [
    ["Solicitudes enviadas", ind?.solicitudes_enviadas ?? null],
    ["Monto aprobado", ind?.monto_aprobado ?? null, MONEDA],
    ["Órdenes de compra emitidas", vigentes.length],
    ["Monto en órdenes de compra", montoOC, MONEDA],
    ["Diferencia vs. lo aprobado", ind?.diferencia_vs_aprobado ?? null, MONEDA],
    ["Entregas a tiempo", ind && ind.entregas_recibidas ? Number(ind.entregas_a_tiempo) / Number(ind.entregas_recibidas) : null, "0%"],
    ["% recepciones no conformes", ind && ind.recepciones ? Number(ind.recepciones_no_conformes) / Number(ind.recepciones) : null, "0%"],
    ["OC con entrega atrasada (hoy)", ind?.oc_atrasadas ?? null],
  ];
  const posiciones = [[4, 1], [4, 3], [4, 6], [4, 8], [7, 1], [7, 3], [7, 6], [7, 8]];
  tarjetas.forEach(([etiqueta, valor, formato], i) => {
    const [fila, col] = posiciones[i];
    ws.mergeCells(fila, col, fila, col + 1);
    ws.mergeCells(fila + 1, col, fila + 1, col + 1);
    const e = ws.getCell(fila, col);
    e.value = etiqueta;
    e.font = { size: 9, color: { argb: GRIS } };
    const v = ws.getCell(fila + 1, col);
    v.value = valor ?? "—";
    v.font = { bold: true, size: 16, color: { argb: (etiqueta.startsWith("Diferencia") && Number(valor) < 0) || (etiqueta.includes("atrasada") && Number(valor) > 0) ? ROJO : "FF0F172A" } };
    if (formato) v.numFmt = formato;
    for (const f of [fila, fila + 1]) for (const c of [col, col + 1]) {
      ws.getCell(f, c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_CLARO } };
      ws.getCell(f, c).alignment = { indent: 1, vertical: "middle" };
    }
  });
  ws.getRow(5).height = 26;
  ws.getRow(8).height = 26;

  // Desgloses con barras de datos
  const bloques: [string, ReturnType<typeof agrupar>][] = [
    ["Por área", agrupar(vigentes, (o) => t(r(r(o.solicitud)?.area)?.nombre))],
    ["Por categoría de compra", agrupar(vigentes, (o) => t(r(r(o.solicitud)?.categoria)?.nombre))],
    ["Por centro de costo", agrupar(vigentes, (o) => centro(r(r(o.solicitud)?.centro)))],
    ["Por solicitante", agrupar(vigentes, (o) => t(r(r(o.solicitud)?.solicitante)?.nombre_completo))],
    ["Principales proveedores", agrupar(vigentes, (o) => t(r(o.proveedor)?.razon_social)).slice(0, 10)],
    ["Por analista", agrupar(vigentes, (o) => t(r(o.comprador)?.nombre_completo))],
  ];
  let filaIzq = 11;
  let filaDer = 11;
  bloques.forEach(([titulo, datos], i) => {
    const col = i % 2 === 0 ? 1 : 6;
    let fila = i % 2 === 0 ? filaIzq : filaDer;
    const t1 = ws.getCell(fila, col);
    t1.value = titulo;
    t1.font = { bold: true, size: 12, color: { argb: AZUL } };
    fila++;
    ["", "Monto en OC", "N.º OC", "% del total"].forEach((h, k) => {
      const c = ws.getCell(fila, col + k);
      c.value = k === 0 ? titulo.replace(/^Por |^Principales /, "").replace(/^./, (x) => x.toUpperCase()) : h;
      c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
      c.alignment = { horizontal: k === 0 ? "left" : "right", indent: k === 0 ? 1 : 0 };
    });
    const primera = fila + 1;
    if (!datos.length) {
      ws.getCell(primera, col).value = "Sin órdenes de compra en el periodo";
      ws.getCell(primera, col).font = { italic: true, color: { argb: GRIS } };
      fila = primera;
    }
    datos.forEach((d, k) => {
      fila = primera + k;
      ws.getCell(fila, col).value = d.nombre;
      ws.getCell(fila, col).alignment = { indent: 1 };
      ws.getCell(fila, col + 1).value = d.monto;
      ws.getCell(fila, col + 1).numFmt = MONEDA;
      ws.getCell(fila, col + 2).value = d.oc;
      ws.getCell(fila, col + 3).value = montoOC ? d.monto / montoOC : 0;
      ws.getCell(fila, col + 3).numFmt = "0.0%";
      if (k % 2 === 1) for (let c = 0; c < 4; c++) ws.getCell(fila, col + c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    });
    if (datos.length) {
      const letra = ws.getColumn(col + 1).letter;
      ws.addConditionalFormatting({
        ref: `${letra}${primera}:${letra}${primera + datos.length - 1}`,
        rules: [{ type: "dataBar", priority: 1, minLength: 0, maxLength: 100, gradient: false, showValue: true,
          cfvo: [{ type: "num", value: 0 }, { type: "max" }], color: { argb: "FF257DE0" } } as unknown as ExcelJS.ConditionalFormattingRule],
      });
    }
    if (i % 2 === 0) filaIzq = fila + 3; else filaDer = fila + 3;
  });
  const nota = Math.max(filaIzq, filaDer);
  ws.mergeCells(nota, 1, nota, 9);
  ws.getCell(nota, 1).value = "Montos en USD. Solo incluye la información que su usuario tiene permitido ver. Las hojas siguientes tienen filtros en cada columna y totales al final.";
  ws.getCell(nota, 1).font = { italic: true, size: 9, color: { argb: GRIS } };
}

// -----------------------------------------------------------------------------
// Libro completo o por hoja
// -----------------------------------------------------------------------------
export const REPORTES = ["completo", "solicitudes", "ordenes", "lineas-oc", "recepciones", "ahorros", "proveedores"] as const;
export type TipoReporte = (typeof REPORTES)[number];

const NOMBRES: Record<Exclude<TipoReporte, "completo">, { hoja: string; titulo: string; resaltar?: { columna: number; rojo?: string[]; verde?: string[] } }> = {
  solicitudes: { hoja: "Solicitudes", titulo: "Solicitudes de compra", resaltar: { columna: 3, rojo: ["Rechazada", "Anulada"], verde: ["Cerrada", "Aprobada"] } },
  ordenes: { hoja: "Órdenes de compra", titulo: "Órdenes de compra", resaltar: { columna: 19, rojo: ["Atrasada", "con atraso", "saldo"], verde: ["a tiempo", "En plazo"] } },
  "lineas-oc": { hoja: "Líneas de OC", titulo: "Detalle de líneas de órdenes de compra" },
  recepciones: { hoja: "Recepciones", titulo: "Recepciones", resaltar: { columna: 10, rojo: ["No conforme"], verde: ["Conforme"] } },
  ahorros: { hoja: "Ahorros", titulo: "Ahorros por orden de compra", resaltar: { columna: 19, verde: ["Validado"] } },
  proveedores: { hoja: "Proveedores", titulo: "Proveedores", resaltar: { columna: 9, rojo: ["Inactivo"] } },
};

export async function generarReporte(supabase: SupabaseClient, tipo: TipoReporte, desde: string, hasta: string, usuario: string) {
  const hojas = new Set<string>(tipo === "completo" ? ["resumen", "solicitudes", "ordenes", "lineas-oc", "recepciones", "ahorros", "proveedores"] : [tipo]);
  const datos = await leer(supabase, desde, hasta, hojas);
  const libro = new ExcelJS.Workbook();
  libro.creator = "Procurement Control Center · Grupo Consenso";
  libro.created = new Date();
  const generado = new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", dateStyle: "short", timeStyle: "short" }).format(new Date());
  const periodoTxt = (d: string) => d.split("-").reverse().join("/");
  const subtitulo = `Periodo ${periodoTxt(desde)} al ${periodoTxt(hasta)} · Generado el ${generado} por ${usuario}`;

  if (hojas.has("resumen")) {
    const { data } = await supabase.rpc("indicadores_compras", { p_desde: desde, p_hasta: hasta });
    hojaResumen(libro, subtitulo, data as Indicadores | null, datos.ordenes);
  }
  let ahorros: Fila[] = [];
  if (hojas.has("ahorros")) {
    const { data, error } = await supabase.rpc("ahorros_detalle", { p_desde: desde, p_hasta: hasta });
    if (error) throw new Error("No se pudo leer la información");
    ahorros = (data ?? []) as Fila[];
  }
  const fuentes: Record<Exclude<TipoReporte, "completo">, Fila[]> = {
    solicitudes: datos.solicitudes, ordenes: datos.ordenes, "lineas-oc": datos.lineas, recepciones: datos.recepciones, ahorros, proveedores: datos.proveedores,
  };
  let filas = 0;
  for (const k of Object.keys(NOMBRES) as Exclude<TipoReporte, "completo">[]) {
    if (!hojas.has(k)) continue;
    const def = NOMBRES[k];
    const sub = k === "proveedores" ? `Listado completo · Generado el ${generado} por ${usuario}` : subtitulo;
    hojaTabla(libro, def.hoja, def.titulo, sub, COLUMNAS[k], fuentes[k], def.resaltar);
    filas += fuentes[k].length;
  }
  const buffer = await libro.xlsx.writeBuffer();
  return { buffer: Buffer.from(buffer), filas };
}

// -----------------------------------------------------------------------------
// Cuadro comparativo de una solicitud (ofertas en columnas)
// -----------------------------------------------------------------------------
export async function generarComparativo(datos: Comparativo, usuario: string) {
  const { solicitud: s, ofertas, criterios, puntaje } = datos;
  const libro = new ExcelJS.Workbook();
  libro.creator = "Procurement Control Center · Grupo Consenso";
  libro.created = new Date();
  const ws = libro.addWorksheet("Cuadro comparativo", {
    properties: { tabColor: { argb: AZUL } },
    views: [{ showGridLines: false, state: "frozen", xSplit: 1, ySplit: 5 }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  const generado = new Intl.DateTimeFormat("es-EC", { timeZone: "America/Guayaquil", dateStyle: "short", timeStyle: "short" }).format(new Date());
  const columnas = ofertas.length + 1;
  encabezadoHoja(ws, `Cuadro comparativo · ${t(s.codigo)}`,
    `${t(s.titulo)} · Aprobado USD ${Number(s.monto_estimado).toLocaleString("es-EC", { minimumFractionDigits: 2 })} · Generado el ${generado} por ${usuario}`, columnas);
  ws.getColumn(1).width = 30;
  ofertas.forEach((_, i) => { ws.getColumn(i + 2).width = 30; });

  const borde: Partial<ExcelJS.Borders> = { bottom: { style: "thin", color: { argb: "FFE2E8F0" } } };
  const cab = ws.getRow(5);
  cab.getCell(1).value = "Concepto";
  ofertas.forEach((o, i) => { cab.getCell(i + 2).value = o.proveedor + (o.adjudicada ? "  ★ Adjudicada" : ""); });
  cab.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
    c.alignment = { wrapText: true, vertical: "middle" };
  });
  cab.height = 30;

  const validas = ofertas.filter((o) => o.validacion !== "NO_CUMPLE");
  const minMonto = validas.length ? Math.min(...validas.map((o) => o.monto)) : null;
  const plazos = validas.map((o) => o.plazo).filter((p): p is number => p != null);
  const minPlazo = plazos.length ? Math.min(...plazos) : null;
  let fila = 6;
  const agregar = (etiqueta: string, valores: unknown[], opciones: { formato?: string; mejor?: (i: number) => boolean; seccion?: boolean } = {}) => {
    const row = ws.getRow(fila++);
    row.getCell(1).value = etiqueta;
    row.getCell(1).font = { bold: true, color: { argb: opciones.seccion ? AZUL : "FF334155" } };
    valores.forEach((v, i) => {
      const c = row.getCell(i + 2);
      c.value = (v ?? "") as ExcelJS.CellValue;
      if (opciones.formato) c.numFmt = opciones.formato;
      c.alignment = { wrapText: true, vertical: "top" };
      if (opciones.mejor?.(i)) {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: VERDE_CLARO } };
        c.font = { bold: true, color: { argb: VERDE } };
      }
      if (ofertas[i].validacion === "NO_CUMPLE" && !opciones.seccion) c.font = { ...(c.font ?? {}), color: { argb: GRIS } };
    });
    row.eachCell({ includeEmpty: true }, (c) => { c.border = borde; });
    return row;
  };
  agregar("RUC / Identificación", ofertas.map((o) => o.ruc));
  agregar("Monto ofertado", ofertas.map((o) => o.monto), { formato: MONEDA, mejor: (i) => validas.length > 1 && ofertas[i].monto === minMonto && ofertas[i].validacion !== "NO_CUMPLE" });
  agregar("Diferencia vs. mejor precio", ofertas.map((o) => (minMonto ? (o.monto - minMonto) / minMonto : null)), { formato: "0.0%" });
  agregar("Oferta inicial", ofertas.map((o) => o.precio_inicial), { formato: MONEDA });
  agregar("Descuento negociado", ofertas.map((o) => (o.precio_inicial && o.precio_inicial > o.monto ? o.precio_inicial - o.monto : null)), { formato: MONEDA });
  agregar("Plazo de entrega (días)", ofertas.map((o) => o.plazo), { mejor: (i) => plazos.length > 1 && ofertas[i].plazo === minPlazo && ofertas[i].validacion !== "NO_CUMPLE" });
  agregar("Garantía", ofertas.map((o) => o.garantia));
  agregar("Condiciones de pago", ofertas.map((o) => o.condiciones_pago));
  agregar("Válida hasta", ofertas.map((o) => fecha(o.validez_hasta)), { formato: FECHA });
  agregar("Especificaciones", ofertas.map((o) => o.especificaciones));
  agregar("Exclusiones / diferencias", ofertas.map((o) => o.exclusiones));
  agregar("Validación técnica del área", ofertas.map((o) => ({ PENDIENTE: "Pendiente", CUMPLE: "Cumple", NO_CUMPLE: "No cumple" })[o.validacion]
    + (o.validacion_comentario ? `: ${o.validacion_comentario}` : "")));
  fila++;
  agregar("PUNTAJES (0 a 10)", ofertas.map(() => ""), { seccion: true });
  for (const c of criterios.filter((x) => x.peso > 0)) {
    agregar(`${c.nombre} (${c.peso} %)`, ofertas.map((o) => (o.validacion === "NO_CUMPLE" ? null : puntaje(o.id, c.id) ?? 0)), { formato: "0.00" });
  }
  const total = agregar("Puntaje ponderado", ofertas.map((o) => o.total), { formato: "0.00" });
  total.getCell(1).font = { bold: true, size: 12 };
  total.eachCell({ includeEmpty: true }, (c) => { c.border = { top: { style: "medium", color: { argb: AZUL } } }; });
  if (ofertas.length) {
    const letra = (i: number) => ws.getColumn(i).letter;
    ws.addConditionalFormatting({
      ref: `${letra(2)}${total.number}:${letra(ofertas.length + 1)}${total.number}`,
      rules: [{ type: "dataBar", priority: 1, cfvo: [{ type: "num", value: 0 }, { type: "num", value: 10 }], color: { argb: "FF257DE0" }, gradient: false } as unknown as ExcelJS.ConditionalFormattingRule],
    });
  }
  agregar("Puesto en el ranking", ofertas.map((o) => (o.validacion === "NO_CUMPLE" ? "Excluida (no cumple)" : o.posicion)));
  fila++;
  const adjudicadas = ofertas.filter((o) => o.adjudicada);
  agregar("Adjudicación", ofertas.map((o) => (o.adjudicada ? `Adjudicada: ${t(o.justificacion)}` : "")), { seccion: true });
  fila++;
  ws.mergeCells(fila, 1, fila, Math.max(columnas, 4));
  const nota = ws.getCell(fila, 1);
  nota.value = `En verde, el mejor valor de cada fila. Precio y plazo se puntúan solos (la mejor oferta obtiene 10). `
    + `El puntaje no reemplaza la validación técnica del área ni la decisión de adjudicación.${adjudicadas.length ? "" : " Aún no hay oferta adjudicada."}`;
  nota.font = { italic: true, size: 9, color: { argb: GRIS } };
  nota.alignment = { wrapText: true };
  ws.getRow(fila).height = 28;
  const buffer = await libro.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
