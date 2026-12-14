/*
 * Motor del asistente: analiza las respuestas y devuelve recomendaciones,
 * información faltante, contradicciones y la descripción estructurada.
 * Funciones puras y determinísticas (se prueban con Vitest). Nunca inventa
 * datos: lo que falta se marca como "Pendiente de confirmar".
 */
import { EJEMPLOS, NOMBRE_APOYO, NOMBRE_NECESIDAD, PREGUNTAS_POR_NECESIDAD, TEMAS, UMBRAL_LICITACION, type NecesidadTipo, type Pregunta, type Tema } from "./catalogo";
import { APROBACION_URGENCIA, EFECTOS_URGENCIA, HECHOS_URGENCIA } from "./catalogo";
import { evaluarTexto, textosBloqueantes, type TextoRevisado } from "./calidad";

export type Item = { descripcion: string; cantidad: string; unidad: string; precio: string };

export type EstadoAsistente = {
  id?: string;
  paso: number;
  necesidad_tipo: NecesidadTipo | "";
  orientacion: Record<string, string>;
  titulo: string;
  problema: string;
  uso: string;
  usuarios: string;
  caracteristicas: string;
  ubicacion: string;
  proveedor_conocido: string;
  acepta_equivalentes: boolean;
  criterios_aceptacion: string;
  justificacion: string;
  /** Respuestas a preguntas condicionales y de temas (id → respuesta). */
  r: Record<string, string>;
  items: Item[];
  categoria_id: string;
  centro_costo_id: string;
  tipo_compra: "" | "RECURRENTE" | "NO_RECURRENTE" | "PROYECTO_INVERSION";
  tipo_confirmado: boolean;
  urgente: boolean;
  criterio_prioridad_id: string;
  justificacion_urgencia: string;
  impacto_no_compra: string;
  fecha_requerida: string;
  planificacion_anual: "" | "SI" | "NO" | "NO_SEGURO";
  conocimiento_valor: "" | "CONOCIDO" | "REFERENCIAL" | "DESCONOCIDO" | "EVALUACION";
  disponibilidad_presupuesto: "" | "CONFIRMADA" | "NO" | "PENDIENTE" | "NO_EVALUADA";
  modalidad_valor: "TOTAL" | "MENSUAL";
  monto: string;
  meses: string;
  partida_presupuestaria: string;
  referencia_monto: string;
  parte_de_mayor: "" | "SI" | "NO";
  valor_total_necesidad: string;
  apoyo_compras: string[];
  apoyo_confirmado: boolean;
  estudio_mercado: boolean;
  sin_intencion_compra: boolean;
  pendientes: string[];
  descripcion_editada: string | null;
  /** Correos de las personas que deben recibir el resumen al enviar la solicitud. */
  correos_informar: string[];
};

export const estadoInicial = (): EstadoAsistente => ({
  paso: 1, necesidad_tipo: "", orientacion: {}, titulo: "", problema: "", uso: "", usuarios: "", caracteristicas: "", ubicacion: "",
  proveedor_conocido: "", acepta_equivalentes: true, criterios_aceptacion: "", justificacion: "", r: {},
  items: [{ descripcion: "", cantidad: "", unidad: "UND", precio: "" }],
  categoria_id: "", centro_costo_id: "", tipo_compra: "", tipo_confirmado: false, urgente: false, criterio_prioridad_id: "",
  justificacion_urgencia: "", impacto_no_compra: "", fecha_requerida: "", planificacion_anual: "", conocimiento_valor: "",
  disponibilidad_presupuesto: "", modalidad_valor: "TOTAL", monto: "", meses: "", partida_presupuestaria: "", referencia_monto: "",
  parte_de_mayor: "", valor_total_necesidad: "", apoyo_compras: [], apoyo_confirmado: false, estudio_mercado: false,
  sin_intencion_compra: false, pendientes: [], descripcion_editada: null, correos_informar: [],
});

const t = (v: string | undefined | null) => (v ?? "").trim();
const num = (v: string | undefined | null) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
export const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Temas detectados en lo que escribió el solicitante. */
export function temasDetectados(e: Pick<EstadoAsistente, "titulo" | "problema" | "uso" | "caracteristicas">): Tema[] {
  const texto = [e.titulo, e.problema, e.uso, e.caracteristicas].join(" ");
  return TEMAS.filter((x) => x.patron.test(texto));
}

/** Preguntas condicionales que corresponden a la necesidad y a los temas detectados. */
export function preguntasCondicionales(e: EstadoAsistente): { grupo: string; preguntas: Pregunta[] }[] {
  const grupos: { grupo: string; preguntas: Pregunta[] }[] = [];
  if (e.necesidad_tipo && PREGUNTAS_POR_NECESIDAD[e.necesidad_tipo].length) {
    grupos.push({ grupo: NOMBRE_NECESIDAD[e.necesidad_tipo], preguntas: PREGUNTAS_POR_NECESIDAD[e.necesidad_tipo] });
  }
  const vistos = new Set(grupos.flatMap((g) => g.preguntas.map((p) => p.id)));
  for (const tema of temasDetectados(e)) {
    const nuevas = tema.preguntas.filter((p) => !vistos.has(p.id));
    nuevas.forEach((p) => vistos.add(p.id));
    if (nuevas.length) grupos.push({ grupo: tema.nombre, preguntas: nuevas });
  }
  return grupos;
}

/** Orientación: tipo de necesidad sugerido a partir de las preguntas sencillas. */
export function necesidadSugerida(o: Record<string, string>): { tipo: NecesidadTipo; motivo: string } | null {
  if (!o.naturaleza && !o.existente && !o.grande) return null;
  if (o.existente === "SI") return { tipo: "RENOVACION", motivo: "ya lo tienen con un proveedor y está por vencer" };
  if (o.grande === "SI") return { tipo: "PROYECTO", motivo: "es parte de una iniciativa con objetivo propio o inversión" };
  if (o.naturaleza === "INFO") return { tipo: "ESTUDIO_MERCADO", motivo: "solo quieres conocer precios u opciones" };
  if (o.naturaleza === "TRABAJO") return { tipo: "SERVICIO", motivo: "es un trabajo que hará un proveedor" };
  if (o.naturaleza === "FISICO") return { tipo: "PRODUCTO", motivo: "es algo físico" };
  if (o.naturaleza === "AMBOS") return { tipo: "PRODUCTO", motivo: "incluye un bien; describe también el servicio (instalación, mantenimiento) en el alcance" };
  return null;
}

/** Necesidades que se piden como lista de ítems con cantidad (producto, cotización de precios, otro). */
export const CON_ITEMS = new Set<string>(["PRODUCTO", "ESTUDIO_MERCADO", "OTRO"]);
/** Necesidades de servicio: se pide la cantidad o volumen (equipos, personas, m²…). */
export const CON_VOLUMEN = new Set<string>(["SERVICIO", "RENOVACION", "PROYECTO"]);
/** Donde el volumen es obligatorio (en un proyecto puede definirse en el alcance). */
export const VOLUMEN_OBLIGATORIO = new Set<string>(["SERVICIO", "RENOVACION"]);

const itemsConCantidad = (e: EstadoAsistente) => e.items.filter((i) => t(i.descripcion) || num(i.cantidad) > 0);
const totalItems = (e: EstadoAsistente) => round(e.items.reduce((s, i) => s + num(i.cantidad) * num(i.precio), 0));

/** Cantidad legible («10 UND de laptops; 2 UND de monitores» o «4 equipos»); null si no se indicó. */
export function textoCantidad(e: EstadoAsistente): string | null {
  if (CON_ITEMS.has(e.necesidad_tipo)) {
    if (e.pendientes.includes("CANTIDAD")) return null;
    const l = itemsConCantidad(e).filter((i) => num(i.cantidad) > 0).map((i) => `${num(i.cantidad)} ${t(i.unidad) || "UND"} de ${t(i.descripcion) || t(e.titulo)}`);
    return l.length ? l.join("; ") : null;
  }
  if (CON_VOLUMEN.has(e.necesidad_tipo) && num(e.r.volumen_cantidad) > 0) return `${num(e.r.volumen_cantidad)} ${t(e.r.volumen_unidad) || "unidades"}`.trim();
  return null;
}

/** Monto total estimado según las respuestas (0 si no se conoce). */
export function montoTotal(e: EstadoAsistente) {
  if (e.conocimiento_valor === "DESCONOCIDO" || e.conocimiento_valor === "EVALUACION" || !e.conocimiento_valor) return 0;
  if (e.necesidad_tipo === "PRODUCTO") return totalItems(e);
  // Cotización de precios u otro: por ítems; si un borrador anterior tenía un monto global, se respeta
  if (CON_ITEMS.has(e.necesidad_tipo) && (totalItems(e) > 0 || num(e.monto) <= 0)) return totalItems(e);
  if (e.modalidad_valor === "MENSUAL") return round(num(e.monto) * Math.max(1, Math.round(num(e.meses))));
  return round(num(e.monto));
}
const round = (n: number) => Math.round(n * 100) / 100;

/** Valor que cuenta para el umbral (el mismo cálculo que la base de datos). */
export function evaluarLicitacion(e: EstadoAsistente): { estado: "REQUIERE" | "NO_REQUIERE" | "POR_DETERMINAR"; motivo: string; valor: number } {
  const valor = Math.max(montoTotal(e), e.parte_de_mayor === "SI" ? num(e.valor_total_necesidad) : 0);
  if (valor >= UMBRAL_LICITACION) return { estado: "REQUIERE", valor, motivo: "Valor total estimado igual o mayor a USD 50.000: el requerimiento queda marcado para licitación." };
  if (e.conocimiento_valor === "DESCONOCIDO" || e.conocimiento_valor === "EVALUACION" || !e.conocimiento_valor)
    return { estado: "POR_DETERMINAR", valor, motivo: "Valor desconocido: Compras determinará el procedimiento (no se asume que está bajo el umbral)." };
  if (valor <= 0) return { estado: "POR_DETERMINAR", valor, motivo: "Sin valor estimado: Compras determinará el procedimiento." };
  return { estado: "NO_REQUIERE", valor, motivo: "Valor total estimado menor a USD 50.000: no requiere licitación por valor." };
}

/** Tipo de compra recomendado, con el motivo. */
export function tipoRecomendado(e: EstadoAsistente, categoriaDefecto?: string | null): { tipo: "RECURRENTE" | "NO_RECURRENTE" | "PROYECTO_INVERSION"; motivo: string } {
  const temas = temasDetectados(e);
  if (e.necesidad_tipo === "PROYECTO" || e.orientacion.grande === "SI" || temas.some((x) => x.proyecto) || e.conocimiento_valor === "EVALUACION")
    return { tipo: "PROYECTO_INVERSION", motivo: "es una iniciativa con objetivo propio, obra o inversión que requiere evaluación." };
  if (e.necesidad_tipo === "RENOVACION") return { tipo: "RECURRENTE", motivo: "renueva un servicio que ya tienen con un proveedor conocido." };
  if (e.r.frecuencia === "Contrato periódico") return { tipo: "RECURRENTE", motivo: "es un servicio periódico." };
  if (temas.some((x) => x.recurrente)) return { tipo: "RECURRENTE", motivo: "es un bien o servicio que se compra con frecuencia." };
  if (categoriaDefecto === "RECURRENTE" || categoriaDefecto === "NO_RECURRENTE" || categoriaDefecto === "PROYECTO_INVERSION")
    return { tipo: categoriaDefecto, motivo: "es el tipo habitual de la categoría elegida." };
  return { tipo: "NO_RECURRENTE", motivo: "es una compra puntual: hay que buscar proveedores, cotizar y comparar." };
}

const fechaCorta = (f: string) => f.split("-").reverse().join("/");

/** Justificación de la urgencia armada con las opciones que eligió (sin agregar datos). */
export function componerJustificacion(e: EstadoAsistente): string {
  const hecho = HECHOS_URGENCIA.find(([k]) => k === e.r.urg_hecho);
  if (!hecho) return "";
  const detalle = t(e.r.urg_detalle).replace(/[.\s]+$/, "");
  const fecha = t(e.r.urg_fecha);
  let s = `${fecha ? `El ${fechaCorta(fecha)}` : "Recientemente"} ${hecho[2]}${detalle ? ` (${detalle})` : ""}.`;
  if (t(e.r.urg_detecto)) s += ` Lo reportó ${t(e.r.urg_detecto).replace(/[.\s]+$/, "")}.`;
  if (t(e.r.urg_respaldo)) s += ` Respaldo: ${t(e.r.urg_respaldo).toLowerCase()}.`;
  return s;
}

/** Impacto de no comprar a tiempo, armado con las opciones que eligió. */
export function componerImpacto(e: EstadoAsistente): string {
  const efecto = EFECTOS_URGENCIA.find(([k]) => k === e.r.urg_efecto);
  if (!efecto) return "";
  const afecta = t(e.r.urg_afecta).replace(/[.\s]+$/, "");
  const limite = t(e.r.urg_limite);
  return `Si no llega ${limite ? `antes del ${fechaCorta(limite)}` : "a tiempo"}, ${efecto[2]}${afecta ? `, afectando a ${afecta}` : ""}.`;
}

export const nombreAprobacionUrgencia = (k?: string) => APROBACION_URGENCIA.find(([x]) => x === k)?.[1] ?? null;

/** ¿Conviene un estudio de mercado? */
export function recomendarEstudio(e: EstadoAsistente): string | null {
  if (e.necesidad_tipo === "ESTUDIO_MERCADO") return "Pediste conocer precios de mercado.";
  if (e.conocimiento_valor === "DESCONOCIDO") return "No conoces el costo: un estudio de mercado dará referencias económicas.";
  if (e.conocimiento_valor === "EVALUACION") return "El proyecto requiere evaluación económica.";
  if (e.necesidad_tipo === "RENOVACION" && e.r.satisfaccion === "Insatisfactorio") return "El servicio actual no es satisfactorio: conviene comparar con otros proveedores antes de renovar.";
  if (!t(e.proveedor_conocido) && (e.tipo_compra === "NO_RECURRENTE" || e.tipo_compra === "PROYECTO_INVERSION") && e.necesidad_tipo !== "COMPARAR_OFERTAS")
    return "No conoces proveedores y es una compra no habitual: conviene identificar alternativas.";
  return null;
}

/** Apoyo de Compras sugerido según las respuestas. */
export function apoyoRecomendado(e: EstadoAsistente): string[] {
  const s = new Set<string>();
  switch (e.necesidad_tipo) {
    case "PRODUCTO": case "SERVICIO": s.add("COTIZACIONES"); break;
    case "RENOVACION": s.add("RENOVACION"); s.add("NEGOCIAR"); break;
    case "ESTUDIO_MERCADO": s.add("ESTUDIO_MERCADO"); break;
    case "COMPARAR_OFERTAS": s.add("COMPARAR_PROPUESTAS"); s.add("NEGOCIAR"); break;
    case "PROYECTO": s.add("ESTUDIO_MERCADO"); s.add("ASESORIA"); break;
    case "OTRO": s.add("ASESORIA"); break;
  }
  if (!t(e.proveedor_conocido) && ["PRODUCTO", "SERVICIO", "PROYECTO"].includes(e.necesidad_tipo)) s.add("PROVEEDORES");
  if (recomendarEstudio(e)) s.add("ESTUDIO_MERCADO");
  if (evaluarLicitacion(e).estado === "REQUIERE") s.add("LICITACION");
  return [...s];
}

/** Preguntas condicionales que el asistente exige (las demás son recomendadas u opcionales). */
export const OBLIGATORIAS = new Set(["alcance", "proveedor_actual", "fecha_vencimiento"]);

/** Textos libres del asistente que se revisan (legibilidad y elementos clave). */
export function textosDelAsistente(e: EstadoAsistente): TextoRevisado[] {
  const p = e.necesidad_tipo;
  const out: TextoRevisado[] = [
    { campo: "titulo", clave: "titulo", nombre: "Qué necesitas", valor: e.titulo, obligatorio: true, paso: 2 },
    { campo: "problema", clave: "problema", nombre: "Problema o necesidad", valor: e.problema, obligatorio: true, paso: 2 },
    { campo: "uso", clave: "uso", nombre: "Para qué se utilizará", valor: e.uso, obligatorio: false, paso: 2 },
    { campo: "usuarios", clave: "usuarios", nombre: "Quién lo utilizará", valor: e.usuarios, obligatorio: false, paso: 2 },
    { campo: "ubicacion", clave: "ubicacion", nombre: "Ubicación", valor: e.pendientes.includes("LUGAR_ENTREGA") ? "" : e.ubicacion, obligatorio: true, paso: 2 },
    { campo: "texto", clave: "proveedor_conocido", nombre: "Proveedor conocido", valor: e.proveedor_conocido, obligatorio: false, paso: 2 },
    { campo: "referencia_monto", clave: "referencia_monto", nombre: "Referencia del monto", valor: e.referencia_monto, obligatorio: false, paso: 4 },
  ];
  if (p !== "COMPARAR_OFERTAS" && !e.pendientes.includes("ESPECIFICACIONES"))
    out.push({ campo: "caracteristicas", clave: "caracteristicas", nombre: "Características indispensables", valor: e.caracteristicas, obligatorio: !t(e.r.especificacion_equipo), paso: 2 });
  if (!e.pendientes.includes("CRITERIOS_ACEPTACION"))
    out.push({ campo: "criterios_aceptacion", clave: "criterios_aceptacion", nombre: "Criterios de aceptación", valor: e.criterios_aceptacion, obligatorio: true, paso: 2 });
  if (e.urgente) {
    out.push({ campo: "justificacion_urgencia", clave: "justificacion_urgencia", nombre: "Justificación de la urgencia", valor: e.justificacion_urgencia, obligatorio: true, paso: 3 });
    out.push({ campo: "impacto_no_compra", clave: "impacto_no_compra", nombre: "Impacto de no comprar", valor: e.impacto_no_compra, obligatorio: true, paso: 3 });
  }
  for (const g of preguntasCondicionales(e)) for (const q of g.preguntas) {
    if (q.tipo !== "texto" && q.tipo !== "parrafo") continue;
    out.push({ campo: q.id === "alcance" ? "alcance" : q.tipo, clave: `r.${q.id}`, nombre: q.texto.replace(/^¿|\?$/g, ""), valor: e.r[q.id] ?? "", obligatorio: OBLIGATORIAS.has(q.id), paso: 2 });
  }
  if (e.descripcion_editada !== null)
    out.push({ campo: "descripcion", clave: "descripcion_editada", nombre: "Descripción estructurada", valor: e.descripcion_editada, obligatorio: true, paso: 7 });
  return out;
}

/** Textos que impiden enviar: ilegibles, evasivos o con la guía sin completar. */
export const bloqueosDeTexto = (e: EstadoAsistente) => textosBloqueantes(textosDelAsistente(e), e.necesidad_tipo);

export type Hallazgo = { tipo: "falta" | "contradiccion" | "sugerencia" | "adjunto"; texto: string; paso: number; /** Campo al que se lleva al solicitante. */ campo?: string };

/** Lo que impide pasar de la etapa `paso` (o enviar, si es la última). */
export const bloqueosDelPaso = (e: EstadoAsistente, hoy: string, paso: number, fechaMinima?: string, adjuntos?: number, tiposAdjuntos?: string[]) =>
  revisar(e, hoy, fechaMinima, adjuntos, tiposAdjuntos).filter((x) => x.tipo === "falta" && (paso >= 7 ? true : x.paso === paso));

/** Primera etapa, anterior a `hasta`, que tiene datos obligatorios incompletos o poco claros. */
export function primeraEtapaIncompleta(e: EstadoAsistente, hoy: string, hasta: number, fechaMinima?: string, adjuntos?: number, tiposAdjuntos?: string[]): number | null {
  const faltas = revisar(e, hoy, fechaMinima, adjuntos, tiposAdjuntos).filter((x) => x.tipo === "falta" && x.paso < hasta);
  return faltas.length ? Math.min(...faltas.map((x) => x.paso)) : null;
}

/** Revisión completa: qué falta, qué no cuadra y qué conviene agregar. */
/** La urgencia declara que ya tiene la aprobación de la Gerencia General o Financiera. */
export const declaraAprobacion = (e: EstadoAsistente) => e.urgente && (e.r.urg_aprobacion === "GERENCIA_GENERAL" || e.r.urg_aprobacion === "GERENCIA_FINANCIERA");

/**
 * Revisión completa: qué falta, qué no cuadra y qué conviene agregar.
 * `tiposAdjuntos`: tipos de documento de los adjuntos cargados (si se conocen).
 */
export function revisar(e: EstadoAsistente, hoy: string, fechaMinima?: string, adjuntos?: number, tiposAdjuntos?: string[]): Hallazgo[] {
  const h: Hallazgo[] = [];
  const p = e.necesidad_tipo;
  const falta = (cond: boolean, texto: string, paso: number, campo?: string) => cond && h.push({ tipo: "falta", texto, paso, campo });
  // Textos que no se entienden (bloquean) o que, siendo obligatorios, son demasiado generales para cotizar
  const bloqueado = new Set<string>();
  for (const x of textosDelAsistente(e)) {
    const c = evaluarTexto(x.valor, x.campo, p, x.obligatorio);
    if (c.bloquea) falta(true, `${x.nombre}: ${c.mensaje}`, x.paso, x.clave);
    else if (x.obligatorio && c.nivel === "general")
      falta(true, `${x.nombre}: ${c.consejos.slice(0, 2).join(" ") || "desarrolla un poco más."}`, x.paso, x.clave);
    else continue;
    bloqueado.add(x.clave);
  }

  falta(!p, "Elige qué necesitas gestionar.", 1, "necesidad");
  falta(t(e.titulo).length < 3 && !bloqueado.has("titulo"), "Indica en pocas palabras qué necesitas.", 2, "titulo");
  falta(t(e.problema).length < 10 && !bloqueado.has("problema"), "Cuéntanos qué problema o necesidad buscas resolver.", 2, "problema");
  if (CON_ITEMS.has(p)) {
    falta(e.items.every((i) => num(i.cantidad) <= 0), p === "ESTUDIO_MERCADO" ? "Indica cuántas unidades quieres cotizar (es obligatorio)." : "Indica la cantidad que necesitas (es obligatoria).", 2, "cantidad");
    falta(e.items.some((i) => num(i.cantidad) > 0) && e.items.some((i) => t(i.descripcion) && num(i.cantidad) <= 0), "Indica la cantidad de cada producto de la lista.", 2, "cantidad");
  }
  if (VOLUMEN_OBLIGATORIO.has(p)) falta(num(e.r.volumen_cantidad) <= 0 || !t(e.r.volumen_unidad),
    "Indica la cantidad o volumen del servicio (por ejemplo: 4 equipos, 2 guardias, 800 m²).", 2, "volumen");
  if (p === "SERVICIO" || p === "PROYECTO") falta(!t(e.r.alcance), "Describe el alcance: qué debe hacer el proveedor, dónde y cuánto (es obligatorio).", 2, "r.alcance");
  if (p === "RENOVACION") {
    falta(!t(e.r.proveedor_actual), "Indica el proveedor actual.", 2, "r.proveedor_actual");
    falta(!t(e.r.fecha_vencimiento) && !e.pendientes.includes("FECHA_VENCIMIENTO"), "Indica cuándo vence el contrato actual.", 2, "r.fecha_vencimiento");
  }
  falta(t(e.caracteristicas).length < 20 && !bloqueado.has("caracteristicas") && !t(e.r.especificacion_equipo) && !e.pendientes.includes("ESPECIFICACIONES") && p !== "COMPARAR_OFERTAS",
    "Describe las características indispensables o márcalas como \"No lo sé\".", 2, "caracteristicas");
  falta(!t(e.ubicacion) && !e.pendientes.includes("LUGAR_ENTREGA") && !bloqueado.has("ubicacion"), "Indica la ubicación donde se requiere o márcala como pendiente.", 2, "ubicacion");
  falta(!t(e.criterios_aceptacion) && !e.pendientes.includes("CRITERIOS_ACEPTACION"), "Indica cómo sabrás que lo recibido es correcto o márcalo como pendiente.", 2, "criterios_aceptacion");
  falta(!e.categoria_id, "Elige la categoría de compra.", 2, "categoria");
  falta(!e.tipo_compra && !e.urgente, "Confirma el tipo de compra.", 3, "tipo");
  falta(!e.fecha_requerida, "Indica para cuándo lo necesitas.", 3, "fecha");
  falta(!!e.fecha_requerida && !!fechaMinima && e.fecha_requerida < fechaMinima, "La fecha requerida no es alcanzable: elige una fecha desde la más temprana posible.", 3, "fecha");
  if (e.urgente) {
    falta(!e.criterio_prioridad_id, "Elige el criterio que justifica la urgencia.", 3, "criterio_urgencia");
    falta(!e.r.urg_aprobacion, "Indica si ya tienes la aprobación de la Gerencia General o Financiera (o que la estás gestionando).", 3, "urg_aprobacion");
    falta(t(e.justificacion_urgencia).length < 30 && !bloqueado.has("justificacion_urgencia"), "Justifica la urgencia con hechos concretos (mínimo 30 caracteres).", 3, "justificacion_urgencia");
    falta(t(e.impacto_no_compra).length < 10 && !bloqueado.has("impacto_no_compra"), "Explica qué pasa si no llega a tiempo.", 3, "impacto_no_compra");
  }
  falta(!e.planificacion_anual, "Responde si fue considerada en la planificación anual (puedes elegir «No estoy seguro»).", 4, "planificacion");
  falta(!e.conocimiento_valor, "Indica si conoces el valor estimado (puedes elegir que no lo conoces).", 4, "conocimiento");
  falta((e.conocimiento_valor === "CONOCIDO" || e.conocimiento_valor === "REFERENCIAL") && montoTotal(e) <= 0,
    "Dices que conoces el valor: registra el monto, o elige «No conozco el costo de mercado».", 4, "monto");
  falta(!e.disponibilidad_presupuesto, "Indica si hay disponibilidad presupuestaria (puedes elegir «Todavía no se ha evaluado»).", 4, "disponibilidad");
  falta(!e.centro_costo_id, "Elige el centro de costo o área responsable.", 4, "centro");
  falta(!e.parte_de_mayor, "Indica si es la necesidad completa o una parte de una necesidad mayor.", 4, "parte_de_mayor");
  falta(!e.apoyo_compras.length, "Indica qué esperas del área de Compras.", 5, "apoyo");
  falta(e.urgente && (e.correos_informar ?? []).length === 0,
    "Agrega al menos un correo de la Gerencia General o Financiera o de tu jefatura: en una compra urgente el resumen se envía obligatoriamente.", 3, "correos_informar");
  falta(declaraAprobacion(e) && tiposAdjuntos !== undefined && !tiposAdjuntos.includes("APROBACION_GERENCIA"),
    "Adjunta la aprobación de la gerencia (correo o documento firmado) y elige el tipo «Aprobación de la gerencia» en la lista.", 6, "adjuntos");
  falta(e.urgente && adjuntos !== undefined && adjuntos === 0, "Una compra urgente necesita al menos un documento de respaldo: informe, foto, notificación o la aprobación de la gerencia.", 6, "adjuntos");

  // Contradicciones
  const c = (cond: boolean, texto: string, paso: number) => cond && h.push({ tipo: "contradiccion", texto, paso });
  const monto = montoTotal(e);
  c(e.planificacion_anual === "NO" && e.disponibilidad_presupuesto === "CONFIRMADA", "Indicas que no estaba planificada pero que tiene presupuesto confirmado: verifica con tu jefatura de dónde sale ese presupuesto.", 4);
  c(e.urgente && !!e.fecha_requerida && diasEntre(hoy, e.fecha_requerida) > 30, "Marcaste urgente, pero la fecha requerida es en más de 30 días. Si puede esperar, no es urgente.", 3);
  c(p === "PROYECTO" && e.tipo_compra === "RECURRENTE", "Un proyecto normalmente no es una compra recurrente.", 3);
  c(p === "RENOVACION" && e.tipo_compra === "PROYECTO_INVERSION", "Una renovación de contrato normalmente es recurrente, no un proyecto.", 3);
  c(e.sin_intencion_compra && e.urgente, "Un estudio sin intención de compra inmediata no debería ser urgente.", 3);
  if (p === "RENOVACION" && t(e.r.fecha_vencimiento)) {
    c(e.r.fecha_vencimiento < hoy, "La fecha de vencimiento del contrato ya pasó: el servicio podría estar sin contrato vigente.", 2);
    if (e.r.fecha_vencimiento >= hoy && diasEntre(hoy, e.r.fecha_vencimiento) < 21)
      h.push({ tipo: "sugerencia", texto: "El contrato vence en menos de 3 semanas: envía la solicitud cuanto antes.", paso: 2 });
  }
  if (e.parte_de_mayor === "SI" && num(e.valor_total_necesidad) > 0 && num(e.valor_total_necesidad) < monto)
    c(true, "El valor de la necesidad completa no puede ser menor que el de esta solicitud.", 4);

  // Sugerencias
  const s = (cond: boolean, texto: string, paso: number, tipo: Hallazgo["tipo"] = "sugerencia") => cond && h.push({ tipo, texto, paso });
  s(!t(e.usuarios) && ["PRODUCTO", "SERVICIO"].includes(p), "Indica quién utilizará el producto o servicio.", 2);
  const lic = evaluarLicitacion(e);
  s(lic.valor >= UMBRAL_LICITACION * 0.9 && lic.valor < UMBRAL_LICITACION,
    "El valor está cerca del umbral de licitación (USD 50.000). Registra la necesidad completa: dividirla en varias solicitudes no está permitido.", 4);
  s(e.planificacion_anual === "SI" && e.disponibilidad_presupuesto !== "CONFIRMADA", "Estar en la planificación anual no confirma el presupuesto: valida la disponibilidad con tu área financiera.", 4);
  for (const tema of temasDetectados(e)) s(true, tema.adjuntos, 6, "adjunto");
  s(p === "RENOVACION", "Adjunta el contrato anterior para que Compras conozca las condiciones actuales.", 6, "adjunto");
  s(p === "COMPARAR_OFERTAS", "Adjunta las ofertas que recibiste para poder compararlas.", 6, "adjunto");
  s(p === "PROYECTO", "Adjunta el perfil del proyecto o los términos de referencia si los tienes.", 6, "adjunto");
  s(e.conocimiento_valor === "REFERENCIAL" || e.conocimiento_valor === "CONOCIDO", "Si tienes una cotización o documento que respalde el monto, adjúntalo.", 6, "adjunto");
  if (e.urgente) s(true, "Una compra urgente necesita un documento de respaldo (foto, informe técnico, notificación).", 6, "adjunto");
  if (declaraAprobacion(e)) s(true, "Adjunta el correo o documento con la aprobación de la gerencia y clasifícalo como «Aprobación de la gerencia».", 6, "adjunto");
  return h;
}

const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** Datos que el solicitante no conoce, en lenguaje claro. */
export function pendientesDeConfirmar(e: EstadoAsistente, adjuntos: number): string[] {
  const l: string[] = [];
  const add = (cond: boolean, texto: string) => cond && l.push(texto);
  add(e.pendientes.includes("ESPECIFICACIONES") || (!t(e.caracteristicas) && !t(e.r.especificacion_equipo)), "Especificaciones técnicas");
  add(e.pendientes.includes("CRITERIOS_ACEPTACION") || !t(e.criterios_aceptacion), "Criterios de aceptación");
  add(e.pendientes.includes("LUGAR_ENTREGA") || !t(e.ubicacion), "Lugar de entrega o ubicación");
  add(e.pendientes.includes("CANTIDAD"), "Cantidad");
  add(e.pendientes.includes("ALCANCE"), "Alcance");
  add(e.pendientes.includes("FECHA_VENCIMIENTO"), "Fecha de vencimiento del contrato");
  add(e.conocimiento_valor === "DESCONOCIDO" || e.conocimiento_valor === "EVALUACION" || !e.conocimiento_valor, "Valor estimado (Compras obtendrá referencias)");
  add(e.disponibilidad_presupuesto !== "CONFIRMADA", "Disponibilidad presupuestaria");
  add(e.planificacion_anual === "NO_SEGURO" || !e.planificacion_anual, "Si estaba en la planificación anual");
  add(!t(e.proveedor_conocido) && e.necesidad_tipo !== "RENOVACION", "Proveedores (Compras los identificará)");
  add(!e.fecha_requerida, "Fecha requerida");
  add(adjuntos === 0, "Documentos de apoyo (opcional)");
  return l;
}

/** Descripción estructurada de la necesidad, construida solo con lo que respondió. */
export function generarDescripcion(e: EstadoAsistente): string {
  const partes: string[] = [];
  const cant = textoCantidad(e) ?? "";
  partes.push(`${NOMBRE_NECESIDAD[e.necesidad_tipo || "OTRO"]}: ${t(e.titulo) || "Pendiente de confirmar"}${cant ? ` (${cant})` : ""}.`);
  if (t(e.problema)) partes.push(`Necesidad: ${t(e.problema)}`);
  if (t(e.uso) || t(e.r.aplicacion)) partes.push(`Uso: ${t(e.uso) || t(e.r.aplicacion)}`);
  if (t(e.usuarios)) partes.push(`Usuarios: ${t(e.usuarios)}`);
  if (e.urgente && nombreAprobacionUrgencia(e.r.urg_aprobacion))
    partes.push(`Aprobación de la urgencia por la alta gerencia: ${nombreAprobacionUrgencia(e.r.urg_aprobacion)}`);
  if (t(e.r.objetivo)) partes.push(`Objetivo del proyecto: ${t(e.r.objetivo)}`);
  if (t(e.r.beneficios)) partes.push(`Beneficios esperados: ${t(e.r.beneficios)}`);
  if (e.necesidad_tipo === "RENOVACION") {
    partes.push(`Proveedor actual: ${t(e.r.proveedor_actual) || "Pendiente de confirmar"}. Vence: ${t(e.r.fecha_vencimiento) || "Pendiente de confirmar"}.`);
    if (t(e.r.cambios)) partes.push(`Condiciones: ${e.r.cambios}`);
  }
  if (e.necesidad_tipo === "ESTUDIO_MERCADO" && t(e.r.objetivo_estudio)) partes.push(`Objetivo del estudio: ${e.r.objetivo_estudio}`);
  if (t(e.justificacion)) partes.push(`Justificación: ${t(e.justificacion)}`);
  return partes.join("\n").slice(0, 4000);
}

/** Respuestas de contexto (van al resumen para Compras, no a las especificaciones). */
const NO_TECNICAS = new Set(["aplicacion", "objetivo", "beneficios", "responsables", "duracion", "vigencia", "cambios", "satisfaccion", "proveedor_actual",
  "contrato_relacionado", "fecha_vencimiento", "intencion", "objetivo_estudio", "que_conocer", "documentacion", "ofertas_recibidas", "criterios_comparacion", "entregables"]);

/** Especificaciones = características + respuestas técnicas. */
export function generarEspecificaciones(e: EstadoAsistente): string {
  const l: string[] = [];
  if (t(e.caracteristicas)) l.push(t(e.caracteristicas));
  for (const g of preguntasCondicionales(e)) for (const q of g.preguntas) {
    if (q.campo === "alcance" || q.campo === "marca_referencia" || NO_TECNICAS.has(q.id)) continue;
    if (t(e.r[q.id])) l.push(`${q.texto.replace(/^Para que Compras pueda identificar las alternativas adecuadas, /, "").replace(/^¿|\?$/g, "")}: ${t(e.r[q.id])}`);
  }
  return l.join("\n").slice(0, 4000);
}

/** Preguntas y respuestas legibles para Compras. */
export function resumenRespuestas(e: EstadoAsistente) {
  const l: { pregunta: string; respuesta: string }[] = [];
  for (const g of preguntasCondicionales(e)) for (const q of g.preguntas) if (t(e.r[q.id])) l.push({ pregunta: q.texto, respuesta: t(e.r[q.id]) });
  if (t(e.proveedor_conocido)) l.push({ pregunta: "Proveedor conocido o utilizado antes (referencial)", respuesta: t(e.proveedor_conocido) });
  return l;
}

/** Líneas de la solicitud (mismas tablas que el formulario completo). */
export function lineasDesde(e: EstadoAsistente) {
  const conocido = e.conocimiento_valor === "CONOCIDO" || e.conocimiento_valor === "REFERENCIAL";
  const porItems = e.necesidad_tipo === "PRODUCTO" || (CON_ITEMS.has(e.necesidad_tipo) && (totalItems(e) > 0 || !conocido || num(e.monto) <= 0));
  if (porItems) {
    const items = itemsConCantidad(e);
    return (items.length ? items : [{ descripcion: e.titulo, cantidad: "1", unidad: "UND", precio: "" }]).map((i) => ({
      descripcion: (t(i.descripcion) || t(e.titulo)).slice(0, 500),
      cantidad: num(i.cantidad) > 0 ? num(i.cantidad) : 1,
      unidad: (t(i.unidad) || "UND").slice(0, 20),
      precio_estimado: conocido ? Math.max(0, round(num(i.precio))) : 0,
    }));
  }
  if (conocido && e.modalidad_valor === "MENSUAL") {
    return [{ descripcion: t(e.titulo).slice(0, 500), cantidad: Math.max(1, Math.round(num(e.meses))), unidad: "MES", precio_estimado: Math.max(0, round(num(e.monto))) }];
  }
  const volumen = CON_VOLUMEN.has(e.necesidad_tipo) ? textoCantidad(e) : null;
  return [{ descripcion: `${t(e.titulo)}${volumen ? ` (${volumen})` : ""}`.slice(0, 500), cantidad: 1, unidad: "SERV", precio_estimado: conocido ? Math.max(0, round(num(e.monto))) : 0 }];
}

/** Datos de la cabecera tal como se guardan en la base de datos. */
export function cabeceraDesde(e: EstadoAsistente) {
  const nulo = (v: string) => (t(v) ? t(v) : null);
  const tipo = e.tipo_compra || null;
  return {
    origen: "ASISTENTE" as const,
    asistente_paso: Math.min(7, Math.max(1, e.paso)),
    necesidad_tipo: e.necesidad_tipo || null,
    titulo: (t(e.titulo) || "Borrador sin título").slice(0, 150).padEnd(3, "."),
    descripcion: ((e.descripcion_editada ?? generarDescripcion(e)) || t(e.titulo)).slice(0, 4000).padEnd(3, "."),
    justificacion: nulo(e.justificacion),
    especificaciones: nulo(generarEspecificaciones(e)),
    alcance: nulo(e.r.alcance ?? ""),
    lugar_entrega: nulo(e.ubicacion),
    marca_referencia: nulo(e.r.modelo_referencia ?? ""),
    acepta_equivalentes: e.acepta_equivalentes,
    criterios_aceptacion: nulo(e.criterios_aceptacion),
    contacto_tecnico: nulo(e.r.responsables ?? ""),
    centro_costo_id: e.centro_costo_id || null,
    categoria_id: e.categoria_id || null,
    fecha_requerida: e.fecha_requerida || null,
    prioridad: e.urgente ? "URGENTE" : "NORMAL",
    tipo_compra: e.urgente ? tipo : tipo,
    criterio_prioridad_id: e.urgente ? e.criterio_prioridad_id || null : null,
    justificacion_urgencia: e.urgente ? nulo(e.justificacion_urgencia) : null,
    impacto_no_compra: e.urgente ? nulo(e.impacto_no_compra) : null,
    planificacion_anual: e.planificacion_anual || null,
    conocimiento_valor: e.conocimiento_valor || null,
    disponibilidad_presupuesto: e.disponibilidad_presupuesto || null,
    partida_presupuestaria: nulo(e.partida_presupuestaria),
    referencia_monto: nulo(e.referencia_monto),
    valor_total_necesidad: e.parte_de_mayor === "SI" && num(e.valor_total_necesidad) > 0 ? round(num(e.valor_total_necesidad)) : null,
    apoyo_compras: e.apoyo_compras,
    correos_informar: e.correos_informar ?? [],
    estudio_mercado: e.estudio_mercado,
    sin_intencion_compra: e.sin_intencion_compra,
    pendientes_confirmar: [...new Set([
      ...e.pendientes,
      ...(e.conocimiento_valor === "DESCONOCIDO" || e.conocimiento_valor === "EVALUACION" ? ["VALOR"] : []),
    ])],
  };
}

export const ejemploPara = (p: NecesidadTipo | "") => EJEMPLOS[p || "OTRO"];
export const nombreApoyo = (k: string) => NOMBRE_APOYO[k] ?? k;
