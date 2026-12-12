import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion, requiereMfa, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { generarCsv, type Columna } from "@/lib/csv";
import { limites, periodo } from "@/lib/periodo";
import { ESTADOS_SOLICITUD, PRIORIDADES } from "@/lib/solicitudes";
import { ESTADOS_OC, TIPOS_IDENTIFICACION } from "@/lib/compras";

const MAX = 10000;
type Fila = Record<string, unknown>;
const t = (v: unknown) => (v == null ? "" : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));
const rel = (f: Fila, k: string, campo: string) => t((f[k] as Fila | null)?.[campo]);
const fechaEc = (v: unknown) =>
  v ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Guayaquil", dateStyle: "short", timeStyle: "short" }).format(new Date(String(v))) : "";
const etiqueta = (mapa: Record<string, { etiqueta: string }>, v: unknown) => mapa[String(v)]?.etiqueta ?? t(v);

/**
 * Reportes descargables (CSV para Excel). Usan la sesión del usuario: la base de
 * datos solo entrega lo que sus permisos le dejan ver. Cada descarga se audita.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/reportes/[tipo]">) {
  const { tipo } = await params;
  const sesion = await obtenerSesion();
  if (!sesion || !sesion.perfil.activo || (requiereMfa(sesion) && sesion.nivelMfa !== "aal2")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!tieneAlguno(sesion, ["JEFATURA", "AUDITOR", "COMPRADOR"])) return new NextResponse("No autorizado", { status: 403 });

  const { desde, hasta } = periodo(request.nextUrl.searchParams.get("desde"), request.nextUrl.searchParams.get("hasta"));
  const { ini, fin } = limites(desde, hasta);
  const supabase = await crearClienteServidor();
  let csv: string;
  let filas = 0;

  if (tipo === "solicitudes") {
    const { data, error } = await supabase
      .from("solicitudes")
      .select("codigo, titulo, estado, prioridad, monto_estimado, moneda, fecha_requerida, enviada_en, aprobada_en, asignada_en, cerrada_en, area:areas(nombre), centro:centros_costo(codigo), categoria:categorias_compra(nombre), solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo), comprador:perfiles!solicitudes_comprador_id_fkey(nombre_completo)")
      .not("codigo", "is", null).gte("enviada_en", ini).lte("enviada_en", fin).order("enviada_en").limit(MAX);
    if (error) return new NextResponse("No se pudo generar el reporte", { status: 500 });
    const cols: Columna<Fila>[] = [
      { titulo: "Código", valor: (f) => t(f.codigo) }, { titulo: "Título", valor: (f) => t(f.titulo) },
      { titulo: "Estado", valor: (f) => etiqueta(ESTADOS_SOLICITUD, f.estado) }, { titulo: "Prioridad", valor: (f) => PRIORIDADES[f.prioridad as keyof typeof PRIORIDADES] },
      { titulo: "Área", valor: (f) => rel(f, "area", "nombre") }, { titulo: "Centro de costo", valor: (f) => rel(f, "centro", "codigo") },
      { titulo: "Categoría", valor: (f) => rel(f, "categoria", "nombre") }, { titulo: "Solicitante", valor: (f) => rel(f, "solicitante", "nombre_completo") },
      { titulo: "Monto estimado", valor: (f) => n(f.monto_estimado) }, { titulo: "Moneda", valor: (f) => t(f.moneda) },
      { titulo: "Fecha requerida", valor: (f) => t(f.fecha_requerida) }, { titulo: "Enviada", valor: (f) => fechaEc(f.enviada_en) },
      { titulo: "Aprobada", valor: (f) => fechaEc(f.aprobada_en) }, { titulo: "Comprador", valor: (f) => rel(f, "comprador", "nombre_completo") },
      { titulo: "Asignada", valor: (f) => fechaEc(f.asignada_en) }, { titulo: "Cerrada", valor: (f) => fechaEc(f.cerrada_en) },
    ];
    filas = data.length; csv = generarCsv(cols, data as Fila[]);
  } else if (tipo === "ordenes") {
    const { data, error } = await supabase
      .from("ordenes_compra")
      .select("codigo, estado, monto_total, moneda, fecha_entrega, condiciones_pago, emitida_en, recibida_en, cerrada_en, anulada_en, requiere_aprobacion, proveedor:proveedores(razon_social, identificacion), comprador:perfiles!ordenes_compra_comprador_id_fkey(nombre_completo), solicitud:solicitudes(codigo, monto_estimado, area:areas(nombre))")
      .not("codigo", "is", null).gte("emitida_en", ini).lte("emitida_en", fin).order("emitida_en").limit(MAX);
    if (error) return new NextResponse("No se pudo generar el reporte", { status: 500 });
    const cols: Columna<Fila>[] = [
      { titulo: "OC", valor: (f) => t(f.codigo) }, { titulo: "Estado", valor: (f) => etiqueta(ESTADOS_OC, f.estado) },
      { titulo: "Solicitud", valor: (f) => rel(f, "solicitud", "codigo") },
      { titulo: "Área", valor: (f) => t(((f.solicitud as Fila | null)?.area as Fila | null)?.nombre) },
      { titulo: "Proveedor", valor: (f) => rel(f, "proveedor", "razon_social") }, { titulo: "RUC / Identificación", valor: (f) => rel(f, "proveedor", "identificacion") },
      { titulo: "Comprador", valor: (f) => rel(f, "comprador", "nombre_completo") },
      { titulo: "Monto OC", valor: (f) => n(f.monto_total) }, { titulo: "Monto aprobado solicitud", valor: (f) => n((f.solicitud as Fila | null)?.monto_estimado) },
      { titulo: "Moneda", valor: (f) => t(f.moneda) }, { titulo: "Requirió aprobación por exceso", valor: (f) => Boolean(f.requiere_aprobacion) },
      { titulo: "Condiciones de pago", valor: (f) => t(f.condiciones_pago) }, { titulo: "Fecha de entrega", valor: (f) => t(f.fecha_entrega) },
      { titulo: "Emitida", valor: (f) => fechaEc(f.emitida_en) }, { titulo: "Recibida", valor: (f) => fechaEc(f.recibida_en) },
      { titulo: "Cerrada", valor: (f) => fechaEc(f.cerrada_en) }, { titulo: "Anulada", valor: (f) => fechaEc(f.anulada_en) },
    ];
    filas = data.length; csv = generarCsv(cols, data as Fila[]);
  } else if (tipo === "lineas-oc") {
    const { data, error } = await supabase
      .from("oc_lineas")
      .select("orden, descripcion, cantidad, unidad, precio_unitario, subtotal, oc:ordenes_compra!inner(codigo, estado, emitida_en, proveedor:proveedores(razon_social))")
      .not("oc.codigo", "is", null).gte("oc.emitida_en", ini).lte("oc.emitida_en", fin).limit(MAX);
    if (error) return new NextResponse("No se pudo generar el reporte", { status: 500 });
    const cols: Columna<Fila>[] = [
      { titulo: "OC", valor: (f) => rel(f, "oc", "codigo") }, { titulo: "Estado OC", valor: (f) => etiqueta(ESTADOS_OC, (f.oc as Fila | null)?.estado) },
      { titulo: "Proveedor", valor: (f) => t(((f.oc as Fila | null)?.proveedor as Fila | null)?.razon_social) },
      { titulo: "Línea", valor: (f) => n(f.orden) }, { titulo: "Descripción", valor: (f) => t(f.descripcion) },
      { titulo: "Cantidad", valor: (f) => n(f.cantidad) }, { titulo: "Unidad", valor: (f) => t(f.unidad) },
      { titulo: "Precio unitario", valor: (f) => n(f.precio_unitario) }, { titulo: "Subtotal", valor: (f) => n(f.subtotal) },
    ];
    filas = data.length; csv = generarCsv(cols, data as Fila[]);
  } else if (tipo === "recepciones") {
    const { data, error } = await supabase
      .from("recepciones")
      .select("codigo, fecha_recepcion, conforme, observaciones, registrado_en, receptor:perfiles!recepciones_recibido_por_fkey(nombre_completo), oc:ordenes_compra(codigo, proveedor:proveedores(razon_social))")
      .gte("registrado_en", ini).lte("registrado_en", fin).order("registrado_en").limit(MAX);
    if (error) return new NextResponse("No se pudo generar el reporte", { status: 500 });
    const cols: Columna<Fila>[] = [
      { titulo: "Recepción", valor: (f) => t(f.codigo) }, { titulo: "OC", valor: (f) => rel(f, "oc", "codigo") },
      { titulo: "Proveedor", valor: (f) => t(((f.oc as Fila | null)?.proveedor as Fila | null)?.razon_social) },
      { titulo: "Fecha de recepción", valor: (f) => t(f.fecha_recepcion) }, { titulo: "Conforme", valor: (f) => Boolean(f.conforme) },
      { titulo: "Recibido por", valor: (f) => rel(f, "receptor", "nombre_completo") }, { titulo: "Observaciones", valor: (f) => t(f.observaciones) },
      { titulo: "Registrada", valor: (f) => fechaEc(f.registrado_en) },
    ];
    filas = data.length; csv = generarCsv(cols, data as Fila[]);
  } else if (tipo === "proveedores") {
    const { data, error } = await supabase
      .from("proveedores")
      .select("tipo_identificacion, identificacion, razon_social, nombre_comercial, contacto, email, telefono, ciudad, direccion, activo")
      .order("razon_social").limit(MAX);
    if (error) return new NextResponse("No se pudo generar el reporte", { status: 500 });
    const cols: Columna<Fila>[] = [
      { titulo: "Tipo de identificación", valor: (f) => TIPOS_IDENTIFICACION[f.tipo_identificacion as keyof typeof TIPOS_IDENTIFICACION] },
      { titulo: "Identificación", valor: (f) => t(f.identificacion) }, { titulo: "Razón social", valor: (f) => t(f.razon_social) },
      { titulo: "Nombre comercial", valor: (f) => t(f.nombre_comercial) }, { titulo: "Contacto", valor: (f) => t(f.contacto) },
      { titulo: "Correo", valor: (f) => t(f.email) }, { titulo: "Teléfono", valor: (f) => t(f.telefono) },
      { titulo: "Ciudad", valor: (f) => t(f.ciudad) }, { titulo: "Dirección", valor: (f) => t(f.direccion) }, { titulo: "Activo", valor: (f) => Boolean(f.activo) },
    ];
    filas = data.length; csv = generarCsv(cols, data as Fila[]);
  } else {
    return new NextResponse("Reporte no encontrado", { status: 404 });
  }

  await supabase.rpc("registrar_evento", { p_evento: "EXPORTACION", p_detalle: { reporte: tipo, desde, hasta, filas } });
  const nombre = tipo === "proveedores" ? `proveedores_${hasta}.csv` : `${tipo}_${desde}_a_${hasta}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
