/*
 * Autocompletado del ayudante de compras (sin IA).
 * Arma sugerencias de un clic para cada campo con lo que el solicitante ya
 * respondió (tipo de necesidad, temas detectados, respuestas anteriores y su
 * historial). Nunca inventa precios, proveedores, especificaciones técnicas ni
 * aprobaciones: solo reutiliza datos del solicitante y frases genéricas que él
 * elige y puede editar.
 */
import { ideasConPalabra, opcionesParaTitulo } from "./productos";
import { MULETILLAS, UNIDADES } from "./catalogo";
import { temasDetectados, type EstadoAsistente } from "./motor";
import { fichasDe, MEDIDAS_GENERALES } from "./conocimiento";

/** Lo que el asistente sabe del solicitante además de sus respuestas actuales. */
export type ContextoAutocompletar = {
  nombre?: string;
  areaNombre?: string | null;
  /** Respuestas que usó en solicitudes anteriores. */
  historial?: { ubicaciones?: string[]; usos?: string[]; usuarios?: string[]; proveedores?: string[] };
};

const t = (v: string | undefined | null) => (v ?? "").trim();
const sinAcentos = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Lista sin repetidos (ignorando mayúsculas y acentos), sin vacíos y con un máximo. */
export function unicas(lista: (string | undefined | null)[], max = 8): string[] {
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const v of lista) {
    const x = t(v).replace(/\s+/g, " ");
    if (x.length < 1) continue;
    const k = sinAcentos(x);
    if (vistos.has(k)) continue;
    vistos.add(k);
    salida.push(x);
    if (salida.length >= max) break;
  }
  return salida;
}

/** Números enteros que el solicitante ya mencionó (ej.: «10 asesores» → «10»). */
export function numerosMencionados(...textos: (string | undefined)[]): string[] {
  const salida: string[] = [];
  for (const tx of textos) {
    for (const m of t(tx).matchAll(/(?<![\d.,/])(\d{1,5})(?![\d/]|[.,]\d|\s*(?:%|gb|tb|mb|ghz|años?|a[nñ]os|horas?|h\b|d[ií]as?|meses?|m2|m²|btu|pulg))/gi)) {
      const n = Number(m[1]);
      if (n > 0 && n <= 10000) salida.push(String(n));
    }
  }
  return salida;
}

const temas = (e: EstadoAsistente) => new Set(temasDetectados(e).map((x) => x.id));

/** Título: ejemplos según la necesidad y lo que ya contó en el problema. */
export function sugerirTitulo(e: EstadoAsistente): string[] {
  // Reconoce la palabra que está escribiendo («mesas», «mes», «toner») y propone opciones más precisas
  const reconocidas = opcionesParaTitulo(e.titulo);
  if (reconocidas.length) return reconocidas;
  const n = e.necesidad_tipo || "OTRO";
  const deTemas = temasDetectados({ ...e, titulo: "" }).map((x) => x.nombre);
  // Palabra fuera del catálogo: ideas armadas con lo que escribió, antes de las genéricas
  const ideas = ideasConPalabra(e.titulo, e.necesidad_tipo);
  if (ideas.length) return unicas([...ideas, ...deTemas, ...MULETILLAS.titulo[n]], 8);
  return unicas([...deTemas, ...MULETILLAS.titulo[n]], 8);
}

/** Para qué se usará: según lo que contó del problema y su historial. */
export function sugerirUso(e: EstadoAsistente, ctx: ContextoAutocompletar = {}): string[] {
  const p = sinAcentos(`${e.problema} ${e.titulo}`);
  const derivadas = [
    /client/.test(p) ? "Atención a clientes" : "",
    /planta|produccion|operacion|linea/.test(p) ? "Operación de planta o bodega" : "",
    /bodega|inventario|despacho/.test(p) ? "Operación de planta o bodega" : "",
    /norma|auditor|autoridad/.test(p) ? "Cumplir una norma o auditoría" : "",
    /personal nuevo|ingres/.test(p) ? "Equipar al personal nuevo" : "",
  ];
  return unicas([...derivadas, ...(ctx.historial?.usos ?? []), ...MULETILLAS.uso], 8);
}

/** Quién lo usará: su área, lo que ya contó y su historial. */
export function sugerirUsuarios(e: EstadoAsistente, ctx: ContextoAutocompletar = {}): string[] {
  const cantidad = t(e.items[0]?.cantidad);
  const area = t(ctx.areaNombre);
  return unicas([
    area ? `Personal del área ${area}` : "",
    cantidad && Number(cantidad) > 1 && area ? `${cantidad} personas del área ${area}` : "",
    ...(ctx.historial?.usuarios ?? []),
    ...MULETILLAS.usuarios,
  ], 8);
}

/** Cantidad: números que ya mencionó (usuarios, licencias, participantes, problema) y valores frecuentes. */
export function sugerirCantidad(e: EstadoAsistente): string[] {
  const mencionados = numerosMencionados(e.usuarios, e.r.usuarios_licencia, e.r.participantes, e.titulo, e.problema, e.uso);
  return unicas([...mencionados, ...MULETILLAS.cantidades], 8);
}

/** Cómo se mide el servicio: según el tema detectado. */
export function sugerirMedida(e: EstadoAsistente): string[] {
  return unicas([...fichasDe(temasDetectados(e)).flatMap((f) => f.medidas ?? []), ...MEDIDAS_GENERALES], 7);
}

/** Unidad: según lo que está comprando. */
export function sugerirUnidad(e: EstadoAsistente, descripcion = ""): string[] {
  const x = sinAcentos(`${descripcion} ${e.titulo}`);
  const tm = temas(e);
  const propias = [
    /papel|hoja/.test(x) ? "RESMA" : "",
    /toner|tinta|cartucho|guante|mascarilla|esfero|lapiz|clip/.test(x) ? "CAJA" : "",
    /pintura|aceite|desinfect|cloro|detergente|liquido/.test(x) ? "GALÓN" : "",
    /cable|tuberia|manguera/.test(x) ? "METRO" : "",
    /licencia|suscrip/.test(x) || tm.has("software") ? "UND" : "",
    /kit|botiquin/.test(x) ? "KIT" : "",
    /juego|set /.test(x) ? "JUEGO" : "",
  ];
  const deTema = fichasDe(temasDetectados(e)).flatMap((f) => f.unidades);
  return unicas([...propias, ...deTema, "UND", "CAJA", "PAQUETE", "JUEGO", ...UNIDADES], 6);
}

/** Descripción de un producto de la lista: el título y la referencia que ya dio. */
export function sugerirDescripcionItem(e: EstadoAsistente): string[] {
  return unicas([e.titulo, e.r.modelo_referencia ? `${t(e.titulo)} (referencia: ${t(e.r.modelo_referencia)})` : "", ...temasDetectados(e).map((x) => x.nombre)], 4);
}

/** Proveedor conocido: solo lo que el solicitante ya mencionó o usó antes (no se inventan proveedores). */
export function sugerirProveedor(e: EstadoAsistente, ctx: ContextoAutocompletar = {}): string[] {
  return unicas([e.r.proveedor_actual, ...(ctx.historial?.proveedores ?? []), "No conozco ninguno"], 5);
}

/** Ubicación: la usada antes, la de su área y las frecuentes. */
export function sugerirUbicacion(ctx: ContextoAutocompletar = {}): string[] {
  const area = t(ctx.areaNombre);
  return unicas([...(ctx.historial?.ubicaciones ?? []), ...MULETILLAS.ubicacion, area ? `Oficinas del área ${area}` : ""], 7);
}

/** Meses del contrato o servicio. */
export const MESES_FRECUENTES = ["1", "3", "6", "12", "24", "36"];

/** Respaldo del monto (sin inventar valores). */
export const REFERENCIAS_MONTO = ["Cotización que adjunto en la etapa 6", "Precio de una compra anterior", "Precio de catálogo o de internet", "Presupuesto del área"];

export const PARTIDAS = ["No la conozco, la confirmará Finanzas"];

/** Urgencia: quién reportó el hecho y a quién afecta. */
export function sugerirReporto(ctx: ContextoAutocompletar = {}): string[] {
  return unicas(["Yo mismo", ctx.areaNombre ? `Jefatura del área ${t(ctx.areaNombre)}` : "Jefatura del área", "Mantenimiento", "Seguridad industrial", "Sistemas / TI"], 5);
}
export function sugerirAfectados(e: EstadoAsistente, ctx: ContextoAutocompletar = {}): string[] {
  return unicas([e.usuarios, ctx.areaNombre ? `Toda el área ${t(ctx.areaNombre)}` : "", "Clientes", "Toda la operación", "Personal de planta"], 5);
}
export function sugerirDetalleUrgencia(e: EstadoAsistente): string[] {
  return unicas([e.titulo, e.r.objeto_mantenimiento, e.ubicacion ? `en ${t(e.ubicacion)}` : ""], 3);
}

/** Fecha más fechas cercanas útiles (en formato aaaa-mm-dd). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export function finDeMes(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12)).toISOString().slice(0, 10);
}

/** Opciones de fecha [etiqueta, aaaa-mm-dd] desde una fecha mínima. */
export function fechasRapidas(minima: string): [string, string][] {
  const opciones: [string, string][] = [["Lo antes posible", minima], ["2 semanas después", sumarDias(minima, 14)], ["En 1 mes", sumarDias(minima, 30)], ["En 2 meses", sumarDias(minima, 60)]];
  return opciones;
}

/**
 * Sugerencias para las preguntas condicionales y de temas.
 * modo «agregar» suma frases al texto; «reemplazar» lo sustituye.
 */
export function sugerirPregunta(id: string, e: EstadoAsistente, ctx: ContextoAutocompletar = {}, hoy = new Date().toISOString().slice(0, 10)): { opciones: string[]; modo: "agregar" | "reemplazar" } | { fechas: [string, string][] } | null {
  const ubic = t(e.ubicacion);
  const servicio = e.necesidad_tipo === "PROYECTO"
    ? ["Diseño y planificación", "Ejecución por etapas", "Suministro de materiales", "Capacitación al personal al finalizar", "Garantía de la obra o implementación"]
    : ["Mano de obra y materiales incluidos", "Frecuencia mensual", "Horario de lunes a viernes", "Informe al terminar cada visita", "Retiro de residuos al finalizar"];
  switch (id) {
    case "alcance":
      return { modo: "agregar", opciones: unicas([e.titulo ? `${t(e.titulo)}${ubic ? ` en ${ubic}` : ""}` : "", e.r.objeto_mantenimiento ? `Equipos: ${t(e.r.objeto_mantenimiento)}` : "", e.r.horario ? `Horario: ${t(e.r.horario)}` : "",
        ...fichasDe(temasDetectados(e)).flatMap((f) => f.alcance ?? []), ...servicio], 10) };
    case "entregables_consultoria":
      return { modo: "agregar", opciones: ["Diagnóstico de la situación actual", "Propuesta de mejoras", "Plan de implementación", "Informe final", "Presentación de resultados"] };
    case "fecha_evento":
      return { fechas: [["En 2 semanas", sumarDias(hoy, 14)], ["En 1 mes", sumarDias(hoy, 30)], ["Fin de este mes", finDeMes(hoy)]] };
    case "asistentes_evento":
      return { modo: "reemplazar", opciones: unicas([...numerosMencionados(e.usuarios, e.problema, e.titulo), "10", "20", "50", "100"], 6) };
    case "entregables":
      return { modo: "agregar", opciones: ["Informe técnico", "Informe mensual de actividades", "Certificado de mantenimiento", "Acta de entrega-recepción", "Registro fotográfico"] };
    case "proveedor_actual":
      return { modo: "reemplazar", opciones: unicas([e.proveedor_conocido, ...(ctx.historial?.proveedores ?? []), "Figura en el contrato que adjunto en la etapa 6"], 4) };
    case "contrato_relacionado":
      return { modo: "reemplazar", opciones: ["Lo adjunto en la etapa 6", "No lo tengo a mano"] };
    case "fecha_vencimiento":
      return { fechas: [["Fin de este mes", finDeMes(hoy)], ["En 30 días", sumarDias(hoy, 30)], ["En 60 días", sumarDias(hoy, 60)], ["En 90 días", sumarDias(hoy, 90)]] };
    case "objetivo":
      return { modo: "agregar", opciones: unicas([e.problema ? `Resolver: ${t(e.problema).split(/[.;\n]/)[0]}` : "", "Reducir costos", "Reducir tiempos de atención", "Cumplir una norma o requisito", "Mejorar la seguridad"], 6) };
    case "responsables":
      return { modo: "reemplazar", opciones: unicas([ctx.nombre ? `${t(ctx.nombre)}${ctx.areaNombre ? `, área ${t(ctx.areaNombre)}` : ""}` : "", ctx.areaNombre ? `Jefatura del área ${t(ctx.areaNombre)}` : ""], 3) };
    case "beneficios":
      return { modo: "agregar", opciones: ["Reducir tiempos", "Reducir costos", "Mejorar la atención a clientes", "Cumplir la normativa", "Mejorar la seguridad del personal"] };
    case "especificacion_equipo":
      return { modo: "reemplazar", opciones: unicas([e.caracteristicas ? "Las mismas características indicadas arriba" : "", "La definirá el área de Sistemas / TI", "No tengo una especificación"], 3) };
    case "modelo_referencia":
      return { modo: "reemplazar", opciones: ["El mismo modelo que usamos actualmente", "No tengo un modelo de referencia"] };
    case "objeto_mantenimiento":
      return { modo: "reemplazar", opciones: unicas([e.titulo, "Aires acondicionados", "Generador eléctrico", "Instalaciones eléctricas", "Bombas de agua", "Ascensores"], 6) };
    case "modelo_impresora":
      return { modo: "reemplazar", opciones: ["Adjunto foto de la etiqueta de la impresora", "Varios modelos: adjunto la lista"] };
    case "medidas":
      return { modo: "reemplazar", opciones: ["Medidas estándar", "Adjunto plano o fotos del espacio"] };
    case "usuarios_licencia":
    case "participantes":
      return { modo: "reemplazar", opciones: unicas([...numerosMencionados(e.usuarios, e.items[0]?.cantidad, e.problema), "5", "10", "20", "30"], 6) };
    case "superficie":
      return { modo: "reemplazar", opciones: unicas([ubic ? `Todo ${ubic}` : "", "1 piso de oficinas", "Oficina completa", "Bodega", "Áreas comunes"], 5) };
    case "horario":
      return { modo: "reemplazar", opciones: ["Lunes a viernes de 8:00 a 17:00", "Lunes a sábado", "24 horas, todos los días", "Fines de semana", "Fuera del horario laboral"] };
    case "norma":
      return { modo: "reemplazar", opciones: ["No requiere una norma específica", "Norma INEN aplicable", "Certificación ISO del proveedor"] };
    case "ambiente_clima":
      return { modo: "reemplazar", opciones: unicas([ubic ? `${ubic}` : "", "Sala de reuniones de 30 m²", "Oficina abierta de 80 m²", "Cuarto de servidores", "Bodega"], 5) };
    case "lineas_telefonia":
    case "puntos_red":
    case "personas_cafeteria":
    case "viajeros":
    case "comensales":
    case "vacantes":
      return { modo: "reemplazar", opciones: unicas([...numerosMencionados(e.usuarios, e.items[0]?.cantidad, e.problema, e.titulo), "1", "5", "10", "20", "50"], 6) };
    case "personas_uniforme":
      return { modo: "reemplazar", opciones: unicas([...numerosMencionados(e.usuarios, e.problema).map((n) => `${n} personas, 3 mudas cada una`), "Según la lista de tallas que adjunto", "10 personas, 2 mudas cada una"], 4) };
    case "ruta_viaje":
      return { modo: "reemplazar", opciones: unicas([ubic ? `Desde ${ubic}` : "", "Ida y vuelta, fechas en la agenda que adjunto", "Solo ida"], 3) };
    case "origen_destino":
      return { modo: "reemplazar", opciones: unicas([ubic ? `Desde ${ubic}` : "", "Entre la oficina matriz y las sucursales", "Dentro de la ciudad", "A nivel nacional"], 4) };
    case "uso_herramienta":
      return { modo: "reemplazar", opciones: ["Trabajos diarios del equipo de mantenimiento", "Trabajos ocasionales", "Trabajos en altura", "Uso en bodega"] };
    case "potencia":
      return { modo: "reemplazar", opciones: ["La debe calcular el proveedor en la visita técnica", "Igual a la del equipo actual (adjunto foto de la placa)"] };
    case "bienes_asegurados":
      return { modo: "reemplazar", opciones: ["Los mismos de la póliza vigente (la adjunto)", "Lista de bienes que adjunto en la etapa 6", "Todos los colaboradores"] };
    case "personas_salud":
      return { modo: "reemplazar", opciones: unicas([...numerosMencionados(e.usuarios, e.problema).map((n) => `${n} colaboradores`), "Todos los colaboradores de la sede", "Según la lista que adjunto"], 4) };
    case "superficie_plagas":
      return { modo: "reemplazar", opciones: unicas([ubic ? `Todo ${ubic}` : "", "Bodega y oficinas", "Cocina y comedor", "Áreas externas"], 4) };
    case "sala_audiovisual":
      return { modo: "reemplazar", opciones: unicas([ubic ? `${ubic}` : "", "Sala de reuniones para 8 personas", "Sala de directorio para 14 personas", "Auditorio"], 4) };
    case "zona_inmueble":
      return { modo: "reemplazar", opciones: unicas([ubic ? `Cerca de ${ubic}` : "", "Norte de la ciudad", "Centro de la ciudad", "Zona industrial"], 4) };
    case "uso_maquinaria":
      return { modo: "reemplazar", opciones: unicas([e.problema ? t(e.problema).split(/[.;\n]/)[0] : "", "Mover mercadería en la bodega", "Línea de producción", "Trabajos de mantenimiento"], 4) };
    case "uso_cocina":
      return { modo: "reemplazar", opciones: unicas([ubic ? `${ubic}` : "", ...numerosMencionados(e.usuarios, e.problema).map((n) => `Comedor del personal, ${n} personas`), "Comedor del personal", "Cocina de la oficina"], 4) };
    case "norma_certificacion":
      return { modo: "reemplazar", opciones: ["ISO 9001", "ISO 14001", "ISO 45001", "Requisito del cliente", "Requisito de la autoridad", "No lo sé"] };
    default:
      return null;
  }
}
