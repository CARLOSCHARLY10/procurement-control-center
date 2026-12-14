/*
 * Ayudante especialista de Compras (sin IA).
 *
 * 1. Ayuda a explicar el motivo de la compra: el solicitante elige por qué lo
 *    necesita, qué está pasando y qué ocurre si no se compra; con eso se arma
 *    el texto del problema (editable).
 * 2. Arma los «requisitos mínimos» como lo haría un comprador: qué se requiere
 *    y cuánto, por qué, quién lo usa y dónde, requisitos técnicos, alcance,
 *    entrega, aceptación y documentos. Solo usa lo que respondió el
 *    solicitante; lo que falta queda como pendiente y se le indica qué
 *    definiría un especialista. Nunca inventa valores.
 */
import { fichasDe, valorAtributo, type FichaTema } from "./conocimiento";
import { CON_VOLUMEN, generarEspecificaciones, temasDetectados, textoCantidad, type EstadoAsistente } from "./motor";

export type Motivo = { k: string; etiqueta: string; frase: string; situaciones: string[] };

export const MOTIVOS: Motivo[] = [
  { k: "REPOSICION", etiqueta: "Reemplazar algo dañado u obsoleto", frase: "Se requiere reemplazar lo que se usa actualmente",
    situaciones: ["tiene más de 5 años de uso", "falla con frecuencia", "ya no tiene repuestos ni soporte", "está dañado y no se puede reparar"] },
  { k: "CRECIMIENTO", etiqueta: "Personal nuevo o más demanda", frase: "Se requiere por el crecimiento del área",
    situaciones: ["ingresó personal nuevo", "aumentó la carga de trabajo", "se abrió una nueva sede o sucursal"] },
  { k: "NORMATIVA", etiqueta: "Cumplir una norma o auditoría", frase: "Se requiere para cumplir una exigencia",
    situaciones: ["lo exige una norma vigente", "fue una observación de auditoría", "lo pidió una autoridad o un cliente"] },
  { k: "CONSUMO", etiqueta: "Reponer consumo o stock", frase: "Se requiere reponer el stock de uso habitual",
    situaciones: ["el stock se agotó", "se usa todos los días", "el stock alcanza para pocos días"] },
  { k: "CONTRATO", etiqueta: "Continuar un servicio o contrato", frase: "Se requiere dar continuidad a un servicio",
    situaciones: ["el contrato actual vence pronto", "el proveedor actual dejará de prestarlo", "el servicio actual no cumple lo esperado"] },
  { k: "MEJORA", etiqueta: "Mejorar un proceso o la productividad", frase: "Se requiere para mejorar el trabajo del área",
    situaciones: ["el proceso actual es lento o manual", "hay errores frecuentes", "se busca reducir costos"] },
  { k: "PROYECTO", etiqueta: "Un proyecto o iniciativa nueva", frase: "Se requiere para un proyecto del área",
    situaciones: ["el proyecto ya está aprobado", "es parte del plan anual del área", "es una iniciativa de la gerencia"] },
];

/** Qué pasa si no se compra. */
export const IMPACTOS = [
  "se retrasa la atención a clientes",
  "se detiene o retrasa la operación",
  "hay riesgo para la seguridad del personal",
  "aumentan los costos de reparación o reprocesos",
  "se incumple una obligación legal o contractual",
  "el personal no puede trabajar con normalidad",
];

const t = (v: string | undefined | null) => (v ?? "").trim();
const sinAcentos = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Situaciones elegidas (se guardan separadas por «|»). */
export const situacionesElegidas = (e: EstadoAsistente) => t(e.r.motivo_situacion).split("|").map((x) => x.trim()).filter(Boolean);

const unir = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`);

/** Situaciones que se ofrecen para el motivo: las generales más las propias del tipo de compra detectado. */
export function situacionesDisponibles(e: EstadoAsistente, motivo = e.r.motivo): string[] {
  const m = MOTIVOS.find((x) => x.k === motivo);
  if (!m) return [];
  const propias = fichasDe(temasDetectados(e)).flatMap((f) => f.situaciones?.[m.k as keyof NonNullable<FichaTema["situaciones"]>] ?? []);
  return [...new Set([...propias, ...m.situaciones])];
}

/** Ejemplo de una buena explicación: el del tipo de compra detectado, o null si no hay tema. */
export function ejemploDelTema(e: EstadoAsistente): { mal: string; bien: string } | null {
  return fichasDe(temasDetectados(e))[0]?.ejemplo ?? null;
}

/** Texto del problema armado con el motivo, lo que está pasando y el impacto. */
export function componerMotivo(e: EstadoAsistente): string {
  const m = MOTIVOS.find((x) => x.k === e.r.motivo);
  if (!m) return "";
  const objeto = t(e.titulo) ? ` (${t(e.titulo)})` : "";
  // Solo las situaciones que siguen correspondiendo al tipo de compra (si cambió el tema, las anteriores no se arrastran)
  const disponibles = new Set(situacionesDisponibles(e, m.k));
  const sit = situacionesElegidas(e).filter((x) => disponibles.has(x));
  const partes = [`${m.frase}${objeto}${sit.length ? `: ${unir(sit)}` : ""}.`];
  if (t(e.r.motivo_impacto)) partes.push(`Si no se atiende, ${t(e.r.motivo_impacto)}.`);
  return partes.join(" ");
}

export type Seccion = { titulo: string; valor: string | null; lista?: string[] };

const partesTexto = (x: string) => x.split(/\n|;/).map((p) => p.replace(/^\s*[-•*]\s*/, "").trim().replace(/\.$/, "")).filter(Boolean);

/** Atributos que un especialista definiría y que el solicitante aún no indicó. */
export function atributosPendientes(e: EstadoAsistente, fichas: FichaTema[] = fichasDe(temasDetectados(e))) {
  const texto = sinAcentos(`${e.caracteristicas} ${Object.values(e.r).join(" ")}`);
  return fichas.flatMap((f) => f.atributos
    .filter((a) => valorAtributo(e.caracteristicas, a.nombre) === null && !texto.includes(sinAcentos(a.nombre)))
    .map((a) => ({ tema: f.tema, ...a })));
}

/** Requisitos mínimos del requerimiento, como los ordenaría un comprador. */
export function requisitosMinimos(e: EstadoAsistente, documentos: string[] = []): { secciones: Seccion[]; recomendaciones: string[]; completos: number } {
  const fichas = fichasDe(temasDetectados(e));
  // Si los ítems no tienen nombre propio, no se repite el título («Laptops — 10 UND»)
  const sinNombre = e.items.every((i) => !t(i.descripcion) || t(i.descripcion) === t(e.titulo));
  const cantidad = sinNombre && ["PRODUCTO", "ESTUDIO_MERCADO", "OTRO"].includes(e.necesidad_tipo)
    ? e.items.filter((i) => Number(i.cantidad) > 0).map((i) => `${Number(i.cantidad)} ${t(i.unidad) || "UND"}`).join(" + ") || null
    : textoCantidad(e);
  const tecnicos = partesTexto(generarEspecificaciones(e));
  const pend = (k: string) => e.pendientes.includes(k);
  const docs = [...new Set([...fichas.flatMap((f) => f.adjuntos), ...documentos])];
  const quienDonde = [t(e.usuarios) && `Usuarios: ${t(e.usuarios)}`, t(e.uso) && `Uso: ${t(e.uso)}`].filter(Boolean).join(". ");
  const entrega = [!pend("LUGAR_ENTREGA") && t(e.ubicacion) && `Lugar: ${t(e.ubicacion)}`, e.fecha_requerida && `Para el ${e.fecha_requerida.split("-").reverse().join("/")}`].filter(Boolean).join(". ");
  const secciones: Seccion[] = [
    { titulo: "1. Qué se requiere", valor: t(e.titulo) ? `${t(e.titulo)}${cantidad ? ` — ${cantidad}` : ""}` : null },
    { titulo: "2. Por qué se necesita", valor: t(e.problema) || null },
    { titulo: "3. Para qué y quién lo usará", valor: quienDonde || null },
    { titulo: "4. Requisitos técnicos mínimos", valor: pend("ESPECIFICACIONES") || !tecnicos.length ? null : tecnicos.join("; "), lista: pend("ESPECIFICACIONES") ? undefined : tecnicos },
    ...(CON_VOLUMEN.has(e.necesidad_tipo) ? [{ titulo: "5. Alcance del servicio", valor: t(e.r.alcance) || null }] : []),
    { titulo: `${CON_VOLUMEN.has(e.necesidad_tipo) ? 6 : 5}. Entrega`, valor: entrega || null },
    { titulo: `${CON_VOLUMEN.has(e.necesidad_tipo) ? 7 : 6}. Cómo se recibirá conforme`, valor: pend("CRITERIOS_ACEPTACION") ? null : t(e.criterios_aceptacion) || null },
    { titulo: `${CON_VOLUMEN.has(e.necesidad_tipo) ? 8 : 7}. Documentos de respaldo`, valor: docs.length ? docs.join("; ") : null, lista: docs },
  ];
  const recomendaciones: string[] = [];
  if (!cantidad && e.necesidad_tipo !== "COMPARAR_OFERTAS") recomendaciones.push("Indica la cantidad: sin ella no se pueden pedir precios comparables.");
  if (!e.r.motivo && t(e.problema).split(/\s+/).length < 8) recomendaciones.push("Explica el motivo: qué está pasando hoy y qué ocurre si no se compra.");
  for (const a of atributosPendientes(e, fichas).slice(0, 4)) recomendaciones.push(`Define ${a.nombre.toLowerCase()} (opciones típicas: ${a.opciones.slice(0, 3).join(", ")}).`);
  if (e.necesidad_tipo === "PRODUCTO" && !/garant/i.test(`${e.caracteristicas} ${e.criterios_aceptacion}`) && !recomendaciones.some((r) => /garant/i.test(r)))
    recomendaciones.push("Indica la garantía mínima que se exige al proveedor.");
  if (!t(e.usuarios) && ["PRODUCTO", "SERVICIO"].includes(e.necesidad_tipo)) recomendaciones.push("Indica quién lo usará: ayuda a dimensionar la compra.");
  // Buenas prácticas para especificar (guías de compras públicas y corporativas)
  if (CON_VOLUMEN.has(e.necesidad_tipo) && !/(horario|hora|frecuen|respuesta|diari|seman|mensual|trimestral)/i.test(`${e.caracteristicas} ${e.r.alcance ?? ""} ${e.criterios_aceptacion}`))
    recomendaciones.push("Define el nivel de servicio: horario, frecuencia y tiempo de respuesta ante problemas; así se puede medir y exigir al proveedor.");
  if (e.necesidad_tipo === "SERVICIO" && !t(e.r.duracion)) recomendaciones.push("Indica por cuánto tiempo se necesita el servicio: cambia el precio y el tipo de contrato.");
  if (e.r.modelo_referencia && !e.acepta_equivalentes) recomendaciones.push("Si mencionas una marca o modelo, acepta equivalentes: más proveedores podrán ofertar y suele bajar el precio.");
  if (/(instal|armado|montaje)/i.test(e.caracteristicas) && !/(retiro|escombro|limpi)/i.test(`${e.caracteristicas} ${e.r.alcance ?? ""} ${e.criterios_aceptacion}`) && fichas.some((f) => f.alcance))
    recomendaciones.push("Indica si el proveedor debe retirar lo anterior y dejar el área limpia al terminar.");
  const completos = secciones.filter((x) => x.valor).length;
  return { secciones, recomendaciones, completos };
}
