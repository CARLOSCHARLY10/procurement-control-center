"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { mensajeError } from "@/lib/formulario";
import { hoyEcuador } from "@/lib/solicitudes";
import { cabeceraDesde, evaluarLicitacion, lineasDesde, montoTotal, resumenRespuestas, revisar, type EstadoAsistente } from "@/lib/asistente/motor";
import { correoValido, dominioPermitido, dominiosConfigurados, informeSolicitud, MAX_CORREOS } from "@/lib/asistente/correo";
import { EMPRESA } from "@/lib/asistente/catalogo";
import { enviarCorreo } from "@/lib/correo-salida";

const txt = (max: number) => z.string().max(max).default("");
const esquema = z.object({
  id: z.guid().optional(),
  paso: z.number().int().min(1).max(7),
  necesidad_tipo: z.enum(["", "PRODUCTO", "SERVICIO", "RENOVACION", "ESTUDIO_MERCADO", "COMPARAR_OFERTAS", "PROYECTO", "OTRO"]),
  orientacion: z.record(z.string().max(40), z.string().max(40)).default({}),
  titulo: txt(150), problema: txt(2000), uso: txt(500), usuarios: txt(300), caracteristicas: txt(3000), ubicacion: txt(300),
  proveedor_conocido: txt(300), acepta_equivalentes: z.boolean(), criterios_aceptacion: txt(2000), justificacion: txt(2000),
  r: z.record(z.string().max(60), z.string().max(3000)).refine((o) => Object.keys(o).length <= 60, "Demasiadas respuestas"),
  items: z.array(z.object({ descripcion: txt(500), cantidad: txt(20), unidad: txt(20), precio: txt(20) })).min(1).max(50),
  categoria_id: z.union([z.literal(""), z.guid()]), centro_costo_id: z.union([z.literal(""), z.guid()]),
  tipo_compra: z.enum(["", "RECURRENTE", "NO_RECURRENTE", "PROYECTO_INVERSION"]), tipo_confirmado: z.boolean(),
  urgente: z.boolean(), criterio_prioridad_id: z.union([z.literal(""), z.guid()]),
  justificacion_urgencia: txt(2000), impacto_no_compra: txt(1000),
  fecha_requerida: z.union([z.literal(""), z.iso.date()]),
  planificacion_anual: z.enum(["", "SI", "NO", "NO_SEGURO"]),
  conocimiento_valor: z.enum(["", "CONOCIDO", "REFERENCIAL", "DESCONOCIDO", "EVALUACION"]),
  disponibilidad_presupuesto: z.enum(["", "CONFIRMADA", "NO", "PENDIENTE", "NO_EVALUADA"]),
  modalidad_valor: z.enum(["TOTAL", "MENSUAL"]), monto: txt(20), meses: txt(5),
  partida_presupuestaria: txt(120), referencia_monto: txt(500), parte_de_mayor: z.enum(["", "SI", "NO"]), valor_total_necesidad: txt(20),
  apoyo_compras: z.array(z.string().max(40)).max(9), apoyo_confirmado: z.boolean(),
  estudio_mercado: z.boolean(), sin_intencion_compra: z.boolean(),
  pendientes: z.array(z.string().max(40)).max(10), descripcion_editada: z.string().max(4000).nullable(),
  correos_informar: z.array(z.string().max(254).transform((c) => c.trim().toLowerCase()).pipe(z.email("Hay un correo no válido en «Personas a informar».")))
    .max(MAX_CORREOS, `Puedes informar hasta ${MAX_CORREOS} personas.`).default([]),
});

type Resultado = { id?: string; codigo?: string; error?: string };

async function guardar(estado: EstadoAsistente): Promise<Resultado> {
  const v = esquema.safeParse(estado);
  if (!v.success) return { error: "Algunos datos no son válidos: " + v.error.issues[0].message };
  const e = v.data as EstadoAsistente;
  if (e.titulo.trim().length < 3) return { error: "Indica en pocas palabras qué necesitas (mínimo 3 caracteres) para guardar el borrador." };
  const { id, ...guardable } = e;
  const cabecera = { ...cabeceraDesde(e), respuestas_asistente: { version: 1, estado: guardable, resumen: resumenRespuestas(e) } };
  const supabase = await crearClienteServidor();

  let solicitudId = id;
  if (solicitudId) {
    const cambios: Partial<typeof cabecera> = { ...cabecera };
    delete cambios.origen; // el origen se fija al crear
    const { data, error } = await supabase.from("solicitudes").update(cambios).eq("id", solicitudId).select("id");
    if (error) return { error: mensajeError(error) };
    if (!data?.length) return { error: "Solo se pueden editar sus solicitudes en borrador." };
    const { error: errorBorrado } = await supabase.from("solicitud_lineas").delete().eq("solicitud_id", solicitudId);
    if (errorBorrado) return { error: mensajeError(errorBorrado) };
  } else {
    const { data, error } = await supabase.from("solicitudes").insert(cabecera).select("id").single();
    if (error) return { error: mensajeError(error) };
    solicitudId = data.id as string;
  }
  const { error: errorLineas } = await supabase
    .from("solicitud_lineas")
    .insert(lineasDesde(e).map((l, i) => ({ ...l, solicitud_id: solicitudId, orden: i + 1 })));
  if (errorLineas) return { id: solicitudId, error: mensajeError(errorLineas) };
  return { id: solicitudId };
}

/** Guarda el borrador del asistente (se llama en cada cambio de etapa). */
export async function guardarAsistente(estado: EstadoAsistente): Promise<Resultado> {
  await exigirSesion();
  // Sin revalidar: refrescar la página reiniciaría el asistente mientras se usa
  return guardar(estado);
}

/** Guarda y envía a aprobación. Si la base de datos rechaza el envío, el borrador queda guardado. */
export async function enviarAsistente(estado: EstadoAsistente): Promise<Resultado> {
  const sesion = await exigirSesion();
  const r = await guardar({ ...estado, paso: 7 });
  if (r.error || !r.id) return r;
  // Misma revisión que ve el solicitante: no se envía con datos obligatorios incompletos o poco claros
  // (los marcados como «No lo sé todavía» y el presupuesto desconocido sí se aceptan)
  const supabase = await crearClienteServidor();
  const { data: docs } = await supabase.from("adjuntos").select("tipo_documento").eq("entidad", "SOLICITUD").eq("registro_id", r.id).eq("activo", true).eq("cargado", true);
  const tipos = (docs ?? []).map((d) => String(d.tipo_documento ?? "OTRO"));
  const faltas = revisar(estado, hoyEcuador(), undefined, tipos.length, tipos).filter((h) => h.tipo === "falta");
  if (faltas.length) return { id: r.id, error: `Completa antes de enviar: ${faltas.map((h) => h.texto).join(" · ")}` };
  // Compra urgente: el resumen se envía obligatoriamente, así que debe haber al menos un correo corporativo
  if (estado.urgente) {
    const { permitidos, rechazados } = await destinatariosCorporativos(estado.correos_informar ?? []);
    if (!permitidos.length)
      return { id: r.id, error: `En una compra urgente el resumen se envía obligatoriamente: agrega al menos un correo corporativo (Gerencia General o Financiera, o tu jefatura).${rechazados.length ? ` No son corporativos: ${rechazados.join(", ")}.` : ""}` };
  }
  const { data, error } = await supabase.rpc("solicitud_enviar", { p_id: r.id });
  // Sin revalidar ante un error: la pantalla del asistente debe conservar lo escrito y mostrar el motivo
  if (error) return { id: r.id, error: mensajeError(error) };
  revalidatePath("/solicitudes");
  // La solicitud ya quedó enviada: el aviso por correo nunca la revierte
  try { await informarPorCorreo(r.id, data as string, esquema.parse(estado) as EstadoAsistente, sesion); } catch { /* queda sin registro de envío */ }
  return { id: r.id, codigo: data as string };
}

/**
 * Envía el resumen a las personas a informar. Solo a correos corporativos: usuarios activos de la plataforma o
 * dominios listados en CORREO_DOMINIOS_PERMITIDOS. Cada intento queda registrado en correos_resumen.
 */
/** Separa los correos corporativos (usuarios activos o dominios configurados) de los demás. */
async function destinatariosCorporativos(lista: string[]) {
  const correos = [...new Set(lista.map((c) => correoValido(c)).filter((c): c is string => !!c))];
  if (!correos.length) return { correos, permitidos: [] as string[], rechazados: [] as string[] };
  const supabase = await crearClienteServidor();
  const { data: usuarios } = await supabase.from("perfiles").select("email").eq("activo", true).in("email", correos);
  const internos = new Set((usuarios ?? []).map((u) => String(u.email).toLowerCase()));
  const dominios = dominiosConfigurados(process.env.CORREO_DOMINIOS_PERMITIDOS);
  const permitidos = correos.filter((c) => internos.has(c) || dominioPermitido(c, dominios));
  return { correos, permitidos, rechazados: correos.filter((c) => !permitidos.includes(c)) };
}

async function informarPorCorreo(id: string, codigo: string, e: EstadoAsistente, sesion: Awaited<ReturnType<typeof exigirSesion>>) {
  const { correos, permitidos, rechazados } = await destinatariosCorporativos(e.correos_informar ?? []);
  if (!correos.length) return;
  const supabase = await crearClienteServidor();

  const [{ data: cat }, { data: crit }, { data: area }, { count }] = await Promise.all([
    e.categoria_id ? supabase.from("categorias_compra").select("nombre").eq("id", e.categoria_id).maybeSingle() : Promise.resolve({ data: null }),
    e.criterio_prioridad_id ? supabase.from("criterios_prioridad").select("nombre").eq("id", e.criterio_prioridad_id).maybeSingle() : Promise.resolve({ data: null }),
    sesion.perfil.area_id ? supabase.from("areas").select("nombre").eq("id", sesion.perfil.area_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("adjuntos").select("id", { count: "exact", head: true }).eq("entidad", "SOLICITUD").eq("registro_id", id).eq("activo", true),
  ]);
  const sitio = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  const informe = informeSolicitud(e, {
    codigo, empresa: EMPRESA, solicitante: sesion.perfil.nombre_completo, area: (area?.nombre as string | undefined) ?? null,
    categoria: (cat?.nombre as string | undefined) ?? null, criterioUrgencia: (crit?.nombre as string | undefined) ?? null,
    licitacion: evaluarLicitacion(e).motivo, total: montoTotal(e), adjuntos: count ?? 0,
    url: sitio ? `${sitio}/solicitudes/${id}` : null, fechaEnvio: hoyEcuador().split("-").reverse().join("/"),
  });
  const resultado = permitidos.length
    ? await enviarCorreo({ para: permitidos, asunto: informe.asunto, texto: informe.texto, html: informe.html })
    : { estado: "SIN_DESTINATARIOS" as const };
  await supabase.from("correos_resumen").insert({
    solicitud_id: id, destinatarios: permitidos, rechazados, asunto: informe.asunto.slice(0, 200), estado: resultado.estado,
    detalle: "detalle" in resultado ? resultado.detalle : rechazados.length ? "Correos no corporativos omitidos." : null,
  });
}

export type AdjuntoAsistente = { id: string; nombre_archivo: string; tipo_mime: string; tamano_bytes: number; descripcion: string | null; tipo_documento: string | null; subido_en: string };

/** Adjuntos cargados del borrador. */
export async function adjuntosDelBorrador(id: string): Promise<AdjuntoAsistente[]> {
  await exigirSesion();
  if (!z.guid().safeParse(id).success) return [];
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("adjuntos")
    .select("id, nombre_archivo, tipo_mime, tamano_bytes, descripcion, tipo_documento, subido_en")
    .eq("entidad", "SOLICITUD").eq("registro_id", id).eq("activo", true).order("subido_en");
  return (data ?? []) as AdjuntoAsistente[];
}
