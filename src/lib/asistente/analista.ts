/*
 * Ayuda de Compras para el Analista (sin IA).
 *
 * Guía al Analista de Compras para revisar la solicitud que le asignaron y
 * resolver de forma clara y completa lo que busca el solicitante:
 *   1. Lista de verificación con los requisitos mínimos del requerimiento.
 *   2. Lo que falta, está pendiente de confirmar o es contradictorio.
 *   3. Próximos pasos sugeridos (estudio de mercado, cotizaciones, licitación…).
 *   4. Preguntas listas para devolver al solicitante.
 *
 * Solo usa lo que el solicitante registró y las reglas de la plataforma
 * (umbral de licitación, tiempos de compra). No inventa especificaciones,
 * proveedores, precios ni aprobaciones: la decisión es siempre del analista.
 */
import { UMBRAL_LICITACION } from "./catalogo";
import { atributosPendientes, requisitosMinimos } from "./especialista";
import { evaluarTexto } from "./calidad";
import { CON_ITEMS, CON_VOLUMEN, estadoInicial, evaluarLicitacion, montoTotal, revisar, textoCantidad, textosDelAsistente, type EstadoAsistente } from "./motor";

export type ItemRevision = { texto: string; ok: boolean; detalle: string | null; critico: boolean };
export type GrupoRevision = { titulo: string; items: ItemRevision[] };

export type ContextoRevision = {
  hoy: string;
  /** Fecha más temprana posible según el tiempo de compra. */
  fechaMinima?: string | null;
  adjuntos: number;
  tiposAdjuntos?: string[];
  /** Marca de licitación guardada en la base de datos. */
  licitacion?: string | null;
  alertaFragmentacion?: boolean;
  /** Compra urgente: null si no requiere verificar la aprobación de la gerencia. */
  aprobacionVerificada?: boolean | null;
  /** Solicitud registrada con el formulario clásico (sin respuestas del asistente). */
  formularioClasico?: boolean;
};

export type RevisionAnalista = {
  grupos: GrupoRevision[];
  pendientes: string[];
  pasos: string[];
  preguntas: string[];
  recomendacion: { accion: "APROBAR" | "DEVOLVER"; motivo: string };
  completos: number;
  total: number;
};

const t = (v: string | undefined | null) => (v ?? "").trim();
const num = (v: string | undefined | null) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
/** Primera letra en minúscula, sin tocar siglas (RAM, SSD). */
const minuscula = (v: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(v) ? v[0].toLowerCase() + v.slice(1) : v);
const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const dinero = (n: number) => `USD ${n.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Datos guardados de la solicitud con los que se reconstruye el requerimiento. */
export type SolicitudParaRevision = {
  titulo: string; descripcion: string | null; especificaciones: string | null; criterios_aceptacion: string | null; lugar_entrega: string | null;
  fecha_requerida: string | null; prioridad: string; tipo_compra: string | null; categoria_id: string | null; centro_costo_id: string | null;
  necesidad_tipo: string | null; conocimiento_valor: string | null; disponibilidad_presupuesto: string | null; planificacion_anual: string | null;
  estudio_mercado: boolean; sin_intencion_compra: boolean; pendientes_confirmar: string[]; apoyo_compras: string[];
  respuestas_asistente: unknown;
};
export type LineaParaRevision = { descripcion: string; cantidad: number | string; unidad: string; precio_estimado: number | string };

/** Estado del asistente a partir de lo guardado (respuestas del asistente, o columnas si vino del formulario clásico). */
export function estadoDesdeSolicitud(s: SolicitudParaRevision, lineas: LineaParaRevision[]): EstadoAsistente {
  const guardado = ((s.respuestas_asistente as { estado?: Partial<EstadoAsistente> } | null)?.estado ?? {}) as Partial<EstadoAsistente>;
  const base = { ...estadoInicial(), ...guardado, r: { ...(guardado.r ?? {}) } } as EstadoAsistente;
  const items = lineas.length
    ? lineas.map((l) => ({ descripcion: l.descripcion, cantidad: String(l.cantidad), unidad: l.unidad, precio: String(l.precio_estimado) }))
    : base.items;
  // Lo que quedó en la solicitud enviada manda sobre el borrador del asistente
  return {
    ...base,
    titulo: t(s.titulo) || base.titulo,
    problema: t(base.problema) || t(s.descripcion),
    caracteristicas: t(base.caracteristicas) || t(s.especificaciones),
    criterios_aceptacion: t(s.criterios_aceptacion) || base.criterios_aceptacion,
    ubicacion: t(s.lugar_entrega) || base.ubicacion,
    fecha_requerida: s.fecha_requerida ?? base.fecha_requerida,
    urgente: s.prioridad === "URGENTE",
    tipo_compra: (s.tipo_compra ?? base.tipo_compra ?? "") as EstadoAsistente["tipo_compra"],
    categoria_id: s.categoria_id ?? base.categoria_id,
    centro_costo_id: s.centro_costo_id ?? base.centro_costo_id,
    necesidad_tipo: (s.necesidad_tipo ?? base.necesidad_tipo ?? "") as EstadoAsistente["necesidad_tipo"],
    conocimiento_valor: (s.conocimiento_valor ?? base.conocimiento_valor ?? "") as EstadoAsistente["conocimiento_valor"],
    disponibilidad_presupuesto: (s.disponibilidad_presupuesto ?? base.disponibilidad_presupuesto ?? "") as EstadoAsistente["disponibilidad_presupuesto"],
    planificacion_anual: (s.planificacion_anual ?? base.planificacion_anual ?? "") as EstadoAsistente["planificacion_anual"],
    estudio_mercado: s.estudio_mercado || base.estudio_mercado,
    sin_intencion_compra: s.sin_intencion_compra || base.sin_intencion_compra,
    pendientes: [...new Set([...(base.pendientes ?? []), ...(s.pendientes_confirmar ?? [])])],
    apoyo_compras: s.apoyo_compras?.length ? s.apoyo_compras : base.apoyo_compras,
    items,
  };
}

/** Revisión completa del requerimiento para el Analista de Compras. */
export function revisionAnalista(e: EstadoAsistente, ctx: ContextoRevision): RevisionAnalista {
  const p = e.necesidad_tipo;
  const pend = (k: string) => e.pendientes.includes(k);
  const req = requisitosMinimos(e);
  const sec = (prefijo: string) => req.secciones.find((x) => x.titulo.replace(/^\d+\.\s*/, "").startsWith(prefijo));
  const cantidad = CON_ITEMS.has(p) || !p
    ? e.items.filter((i) => num(i.cantidad) > 0).map((i) => `${num(i.cantidad)} ${t(i.unidad) || "UND"}`).join(" + ") || null
    : textoCantidad(e);
  const monto = montoTotal(e);
  const lic = evaluarLicitacion(e);
  const licitacion = ctx.licitacion ?? lic.estado;
  const todosAtributos = atributosPendientes(e);
  const atributos = todosAtributos.slice(0, 4);
  const sinTecnicos = !sec("Requisitos técnicos")?.valor;
  const exigeTecnicos = !pend("ESPECIFICACIONES") && !["COMPARAR_OFERTAS", "ESTUDIO_MERCADO"].includes(p);
  const tecnicosCriticos = sinTecnicos && exigeTecnicos;
  // Hay texto técnico, pero le faltan casi todas las características que definiría un especialista
  const tecnicosGenerales = !sinTecnicos && exigeTecnicos && todosAtributos.length >= 3;
  const alcance = sec("Alcance del servicio");
  const fechaInalcanzable = !!e.fecha_requerida && !!ctx.fechaMinima && e.fecha_requerida < ctx.fechaMinima;

  const item = (texto: string, valor: string | null | undefined, critico = false, detalleFalta: string | null = null): ItemRevision =>
    ({ texto, ok: !!valor, detalle: valor || detalleFalta, critico: !valor && critico });

  // 1. Lista de verificación
  const requerimiento: ItemRevision[] = [
    item("Qué se requiere", t(e.titulo) || null, true),
    item("Cantidad o volumen", cantidad, p !== "COMPARAR_OFERTAS" && !pend("CANTIDAD"), pend("CANTIDAD") ? "Pendiente de confirmar por el solicitante" : null),
    item("Por qué se necesita (problema o motivo)", sec("Por qué")?.valor, true),
    item("Quién lo usará y para qué", sec("Para qué")?.valor),
    tecnicosGenerales
      ? { texto: "Requisitos técnicos mínimos", ok: false, critico: true,
          detalle: `Muy generales para cotizar: falta definir ${atributos.map((a) => minuscula(a.nombre)).join(", ")}` }
      : item("Requisitos técnicos mínimos", sec("Requisitos técnicos")?.valor, tecnicosCriticos, pend("ESPECIFICACIONES") ? "El solicitante no los conoce: Compras debe ayudar a definirlos" : null),
    ...(alcance ? [item("Alcance del servicio", alcance.valor, p === "SERVICIO" || p === "PROYECTO", pend("ALCANCE") ? "Pendiente de confirmar" : null)] : []),
    item("Lugar de entrega", pend("LUGAR_ENTREGA") ? null : t(e.ubicacion) || null, false, pend("LUGAR_ENTREGA") ? "Pendiente de confirmar" : null),
    item("Cómo se recibirá conforme", pend("CRITERIOS_ACEPTACION") ? null : t(e.criterios_aceptacion) || null, false, pend("CRITERIOS_ACEPTACION") ? "Pendiente de confirmar" : null),
  ];
  if (p === "RENOVACION") {
    requerimiento.push(item("Proveedor actual", t(e.r.proveedor_actual) || null, true));
    requerimiento.push(item("Vencimiento del contrato actual", t(e.r.fecha_vencimiento) ? fechaCorta(t(e.r.fecha_vencimiento)) : null, false, pend("FECHA_VENCIMIENTO") ? "Pendiente de confirmar" : null));
  }
  const compra: ItemRevision[] = [
    item("Categoría y centro de costo", e.categoria_id && e.centro_costo_id ? "Registrados" : null, true),
    item("Fecha requerida alcanzable", e.fecha_requerida && !fechaInalcanzable ? fechaCorta(e.fecha_requerida) : null, false,
      fechaInalcanzable ? `La fecha ${fechaCorta(e.fecha_requerida)} es anterior a la más temprana posible (${fechaCorta(ctx.fechaMinima!)})` : null),
    item("Valor estimado", monto > 0 ? `${dinero(monto)}${e.conocimiento_valor === "REFERENCIAL" ? " (referencial)" : ""}` : null, false,
      e.conocimiento_valor === "DESCONOCIDO" || e.conocimiento_valor === "EVALUACION" ? "El solicitante no conoce el costo: Compras obtendrá referencias" : null),
    item("Disponibilidad presupuestaria confirmada", e.disponibilidad_presupuesto === "CONFIRMADA" ? "Confirmada por el solicitante" : null, false,
      e.disponibilidad_presupuesto === "NO" ? "El solicitante indica que no hay presupuesto" : "Pendiente de validar"),
    item("Documentos de respaldo", ctx.adjuntos > 0 ? `${ctx.adjuntos} adjunto${ctx.adjuntos === 1 ? "" : "s"}` : null, false, "Sin adjuntos"),
  ];
  if (ctx.aprobacionVerificada !== undefined && ctx.aprobacionVerificada !== null)
    compra.push(item("Aprobación de la gerencia verificada por la Jefatura", ctx.aprobacionVerificada ? "Verificada" : null, false, "Pendiente de verificar por la Jefatura de Compras"));
  const grupos: GrupoRevision[] = [
    { titulo: "Requerimiento", items: requerimiento },
    { titulo: "Datos de la compra", items: compra },
  ];

  // 2. Lo que falta, lo pendiente y lo contradictorio
  const pendientes: string[] = [];
  for (const g of grupos) for (const i of g.items) if (!i.ok) pendientes.push(`${i.texto}: ${i.detalle ?? "no se indicó"}${i.critico ? " (esencial para cotizar)" : ""}.`);
  const hallazgos = revisar(e, ctx.hoy, ctx.fechaMinima ?? undefined, ctx.adjuntos, ctx.tiposAdjuntos);
  const contradicciones = hallazgos.filter((h) => h.tipo === "contradiccion").map((h) => `Contradicción: ${h.texto}`);
  // Textos con valor que no se entienden o son demasiado generales (los mismos criterios que vio el solicitante)
  const textos = textosDelAsistente(e).filter((x) => t(x.valor)).flatMap((x) => {
    const c = evaluarTexto(x.valor, x.campo, p, x.obligatorio);
    if (c.bloquea) return [`Redacción poco clara — ${x.nombre}: ${c.mensaje}`];
    if (x.obligatorio && c.nivel === "general") return [`Redacción muy general — ${x.nombre}: ${c.consejos.slice(0, 1).join(" ") || "conviene precisarla."}`];
    return [];
  });
  const textosCriticos = textos.filter((x) => x.startsWith("Redacción poco clara"));
  pendientes.push(...textos, ...contradicciones);
  if (!sinTecnicos && !tecnicosGenerales) for (const a of atributos) pendientes.push(`Sin definir: ${a.nombre}.`);

  // 3. Próximos pasos sugeridos
  const pasos: string[] = [];
  const paso = (cond: unknown, texto: string) => { if (cond && !pasos.includes(texto)) pasos.push(texto); };
  paso(ctx.aprobacionVerificada === false, "Compra urgente: la Jefatura de Compras debe verificar la aprobación de la gerencia. Si aprueba antes, la solicitud pasará a gestión en cuanto se verifique.");
  paso(e.urgente, `Compra urgente: priorizar la gestión${e.fecha_requerida ? ` (requerida para el ${fechaCorta(e.fecha_requerida)})` : ""}.`);
  paso(fechaInalcanzable, "Acordar con el solicitante una fecha alcanzable: la requerida es anterior al tiempo de compra.");
  paso(ctx.alertaFragmentacion, "Revisar con la Jefatura un posible fraccionamiento: hay solicitudes parecidas recientes del área y la categoría.");
  paso(licitacion === "REQUIERE", `Preparar el proceso de licitación: el valor estimado es igual o mayor a ${dinero(UMBRAL_LICITACION)}.`);
  paso(licitacion !== "REQUIERE" && monto >= UMBRAL_LICITACION * 0.9 && monto < UMBRAL_LICITACION,
    "El valor está cerca del umbral de licitación: confirmar que es la necesidad completa antes de cotizar.");
  paso(licitacion === "POR_DETERMINAR", `Obtener referencias de precio para determinar el procedimiento (licitación desde ${dinero(UMBRAL_LICITACION)}).`);
  const motivoEstudio = p === "ESTUDIO_MERCADO" || e.estudio_mercado ? "el solicitante pidió conocer precios de mercado"
    : e.conocimiento_valor === "DESCONOCIDO" ? "el solicitante no conoce el costo"
    : e.conocimiento_valor === "EVALUACION" ? "el proyecto requiere evaluación económica"
    : p === "RENOVACION" && e.r.satisfaccion === "Insatisfactorio" ? "el servicio actual no es satisfactorio"
    : !t(e.proveedor_conocido) && (e.tipo_compra === "NO_RECURRENTE" || e.tipo_compra === "PROYECTO_INVERSION") && p !== "COMPARAR_OFERTAS" ? "no hay proveedores conocidos y es una compra no habitual"
    : null;
  paso(motivoEstudio, `Hacer un estudio de mercado: ${motivoEstudio}.${e.sin_intencion_compra ? " Es solo referencial, sin intención de compra inmediata." : ""}`);
  paso(pend("ESPECIFICACIONES") || (sinTecnicos && !tecnicosCriticos && p !== "COMPARAR_OFERTAS"),
    "Ayudar a definir la especificación técnica con el solicitante antes de pedir precios (o pedir a los proveedores una propuesta técnica).");
  if (p === "COMPARAR_OFERTAS") paso(true, "Comparar las ofertas adjuntas con el cuadro comparativo y verificar que cumplan los requisitos mínimos.");
  else if (!e.sin_intencion_compra) paso(true, "Pedir cotizaciones con la misma especificación a varios proveedores para que sean comparables (buena práctica: al menos 3).");
  paso(t(e.proveedor_conocido), `El solicitante sugiere a «${t(e.proveedor_conocido)}»: invitarlo junto con otros proveedores.`);
  paso(t(e.r.modelo_referencia) && !e.acepta_equivalentes, `Se pidió la marca o modelo «${t(e.r.modelo_referencia)}» sin equivalentes: validar la justificación; si no la hay, aceptar equivalentes.`);
  if (p === "RENOVACION") paso(true, `Revisar el contrato actual${t(e.r.fecha_vencimiento) ? ` (vence el ${fechaCorta(t(e.r.fecha_vencimiento))})` : ""} y negociar las condiciones antes del vencimiento.`);
  paso(e.disponibilidad_presupuesto !== "CONFIRMADA", "Confirmar la disponibilidad presupuestaria con Finanzas antes de emitir la orden de compra.");
  for (const a of e.apoyo_compras) {
    if (a === "NEGOCIAR") paso(true, "Negociar condiciones comerciales (precio, plazo, garantía y forma de pago), como pidió el solicitante.");
    if (a === "ASESORIA") paso(true, "El solicitante pidió asesoría para estructurar el requerimiento: acordar una breve reunión.");
    if (a === "SEGUIMIENTO") paso(true, "El solicitante pidió seguimiento de una compra existente: ubicar la orden relacionada.");
  }

  // 4. Preguntas para el solicitante
  const preguntas: string[] = [];
  const pregunta = (cond: unknown, texto: string) => { if (cond && !preguntas.includes(texto)) preguntas.push(texto); };
  const falta = (texto: string) => requerimiento.find((i) => i.texto === texto && !i.ok);
  pregunta(falta("Cantidad o volumen"), CON_VOLUMEN.has(p)
    ? "¿Cuál es el volumen exacto del servicio (por ejemplo: número de equipos, personas, m² o visitas)?"
    : "¿Cuántas unidades necesitan exactamente?");
  pregunta(falta("Por qué se necesita (problema o motivo)"), "¿Qué problema resuelve esta compra y qué pasa si no se realiza?");
  pregunta(falta("Quién lo usará y para qué") && ["PRODUCTO", "SERVICIO", ""].includes(p), "¿Quién lo usará y para qué actividad?");
  pregunta(falta("Requisitos técnicos mínimos") && !tecnicosGenerales && p !== "COMPARAR_OFERTAS",
    atributos.length ? `¿Qué características mínimas debe cumplir? Por ejemplo: ${atributos.map((a) => minuscula(a.nombre)).join(", ")}.` : "¿Qué características mínimas debe cumplir para que sirva?");
  for (const a of atributos) pregunta(!falta("Requisitos técnicos mínimos") || tecnicosGenerales, `¿Qué ${minuscula(a.nombre)} necesitan? Opciones típicas: ${a.opciones.slice(0, 3).join(", ")}.`);
  pregunta(falta("Alcance del servicio"), "¿Qué debe hacer exactamente el proveedor, dónde y con qué frecuencia?");
  pregunta(falta("Lugar de entrega"), "¿Dónde se debe entregar o prestar?");
  pregunta(falta("Cómo se recibirá conforme"), "¿Cómo se comprobará que lo recibido es correcto (pruebas, entregables, garantía)?");
  pregunta(falta("Proveedor actual"), "¿Quién es el proveedor actual del servicio?");
  pregunta(falta("Vencimiento del contrato actual"), "¿Cuándo vence el contrato actual?");
  pregunta(p === "PRODUCTO" && !/garant/i.test(`${e.caracteristicas} ${e.criterios_aceptacion}`), "¿Qué garantía mínima se debe exigir al proveedor?");
  pregunta(CON_VOLUMEN.has(p) && !/(horario|hora|frecuen|respuesta|diari|seman|mensual|trimestral)/i.test(`${e.caracteristicas} ${e.r.alcance ?? ""} ${e.criterios_aceptacion}`),
    "¿Qué horario, frecuencia y tiempo de respuesta se espera del proveedor?");
  pregunta(p === "SERVICIO" && !t(e.r.duracion), "¿Por cuánto tiempo se necesita el servicio?");
  pregunta(t(e.r.modelo_referencia) && !e.acepta_equivalentes, `¿Por qué se requiere específicamente «${t(e.r.modelo_referencia)}»? ¿Se aceptarían equivalentes?`);
  if (fechaInalcanzable) pregunta(true, `La fecha requerida no alcanza el tiempo de compra: ¿pueden recibirlo desde el ${fechaCorta(ctx.fechaMinima!)}?`);
  pregunta(e.disponibilidad_presupuesto !== "CONFIRMADA" && e.disponibilidad_presupuesto !== "NO", "¿El área ya confirmó la disponibilidad presupuestaria con Finanzas?");
  pregunta(e.disponibilidad_presupuesto === "NO", "Indicaron que no hay presupuesto: ¿con qué presupuesto se cubrirá la compra?");
  pregunta(e.parte_de_mayor === "SI" && !num(e.valor_total_necesidad), "Indicaron que es parte de una necesidad mayor: ¿cuál es el valor total de esa necesidad?");
  pregunta(ctx.adjuntos === 0 && ["PRODUCTO", "SERVICIO", "RENOVACION", "PROYECTO"].includes(p), "¿Tienen una foto, ficha técnica, contrato o cotización de referencia que puedan adjuntar?");

  // Recomendación (orientativa: decide el analista)
  const criticos = grupos.flatMap((g) => g.items.filter((i) => i.critico).map((i) => i.texto.toLowerCase()));
  const recomendacion: RevisionAnalista["recomendacion"] = criticos.length || textosCriticos.length
    ? { accion: "DEVOLVER", motivo: `Faltan datos esenciales para cotizar${criticos.length ? `: ${criticos.join(", ")}` : " o hay textos poco claros"}. Conviene devolverla con las preguntas sugeridas.` }
    : contradicciones.length
      ? { accion: "DEVOLVER", motivo: "Hay respuestas contradictorias: aclárelas con el solicitante antes de aprobar." }
      : { accion: "APROBAR", motivo: pendientes.length ? "Tiene lo esencial para cotizar. Lo pendiente se puede resolver durante la gestión." : "El requerimiento está completo y claro para cotizar." };

  const items = grupos.flatMap((g) => g.items);
  return { grupos, pendientes, pasos, preguntas, recomendacion, completos: items.filter((i) => i.ok).length, total: items.length };
}

/** Texto para devolver la solicitud con las preguntas elegidas. */
export function textoDevolucion(preguntas: string[]): string {
  if (!preguntas.length) return "";
  return `Para continuar con la compra necesito que completes lo siguiente:\n${preguntas.map((p, i) => `${i + 1}. ${p}`).join("\n")}`;
}

