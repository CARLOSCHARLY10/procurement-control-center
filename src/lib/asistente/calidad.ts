/**
 * Calidad de los textos libres que escribe el solicitante.
 *
 * Reglas deterministas (sin IA): detectan texto escrito al azar, respuestas evasivas ("nada", "x", "lo de siempre"),
 * plantillas sin completar y textos demasiado generales; indican qué elementos clave faltan según el campo y el tipo
 * de necesidad, y proponen una redacción más ordenada que el solicitante debe aceptar. Nunca agregan datos nuevos.
 */
import type { NecesidadTipo } from "./catalogo";

export type CampoTexto =
  | "titulo" | "problema" | "uso" | "usuarios" | "caracteristicas" | "ubicacion" | "criterios_aceptacion"
  | "justificacion_urgencia" | "impacto_no_compra" | "alcance" | "referencia_monto" | "descripcion" | "parrafo" | "texto";

export type NivelTexto = "vacio" | "ilegible" | "evasivo" | "plantilla" | "general" | "aceptable" | "clara";

export type Calidad = {
  nivel: NivelTexto;
  /** 0 a 100, solo orientativo para la barra. */
  puntaje: number;
  /** El texto no puede enviarse así (ilegible, evasivo o plantilla sin completar). */
  bloquea: boolean;
  /** Mensaje principal para el solicitante. */
  mensaje: string;
  /** Qué falta para que el texto sea claro (máximo 3). */
  consejos: string[];
  /** Redacción ordenada sugerida, solo si difiere del texto (el solicitante decide si la aplica). */
  sugerencia: string | null;
};

export const NOMBRE_NIVEL: Record<NivelTexto, string> = {
  vacio: "Sin completar",
  ilegible: "No se entiende",
  evasivo: "Respuesta sin información",
  plantilla: "Guía sin completar",
  general: "Muy general",
  aceptable: "Aceptable",
  clara: "Clara",
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Respuestas que no dicen nada a Compras. */
const EVASIVAS = new Set([
  "x", "xx", "xxx", "xxxx", "na", "n/a", "n a", "nada", "ninguno", "ninguna", "no", "si", "ok", "no se", "nose", "no sé", "ns",
  "test", "prueba", "pruebas", "probando", "asd", "abc", "xyz", "lo mismo", "igual", "lo de siempre", "lo normal", "lo usual",
  "varios", "varias", "cosas", "algo", "otro", "otros", "otra", "etc", "lo necesario", "lo que sea", "cualquiera", "cualquier cosa",
  "urgente", "compra", "comprar", "servicio", "pendiente", "por definir", "ver adjunto", "ver anexo", "segun adjunto", "el que sea",
  "lo que haga falta", "lo indicado", "normal", "bueno", "de calidad", "buena calidad", "todo", "si aplica", "no aplica", "-", ".",
  "no lo se", "no se todavia", "no lo se todavia", "no lo se aun", "no se aun", "ni idea", "no tengo idea", "desconozco", "no sabemos",
  "no sabria", "por confirmar", "a definir", "no estoy seguro", "no estoy segura", "luego", "despues",
]);

/**
 * Campos de texto que admiten «No lo sé todavía» (quedan como pendientes que Compras ayuda a completar).
 * Los demás son esenciales: título, problema, cantidad, alcance, urgencia… necesitan una respuesta real.
 */
export const CAMPOS_CON_NO_SE = new Set<string>(["caracteristicas", "ubicacion", "criterios_aceptacion", "r.fecha_vencimiento"]);

/** Expresiones demasiado generales: no bloquean, pero se pide precisarlas. */
const VAGAS: [RegExp, string][] = [
  [/\bcosas\b/, "«cosas»"], [/\bvari[oa]s\b/, "«varios»"], [/\betc\b/, "«etc.»"], [/\blo necesario\b/, "«lo necesario»"],
  [/\balgun[oa]s\b/, "«algunos»"], [/\blo de siempre\b/, "«lo de siempre»"], [/\bbuena calidad\b/, "«buena calidad»"],
  [/\blo que haga falta\b/, "«lo que haga falta»"], [/\bsuficientes?\b/, "«suficiente»"], [/\bmaterial(es)? varios\b/, "«materiales varios»"],
];

const TECLADO = ["qwe", "wert", "asd", "sdf", "dfg", "fgh", "ghj", "hjk", "jkl", "zxc", "xcv", "cvb", "vbn", "bnm", "yuiop", "poiu", "lkjh", "mnbv", "qaz", "wsx", "ñlkj"];
const CONSONANTES = /[bcdfghjklmnñpqrstvwxz]{5,}/;
const VOCAL = /[aeiouy]/;

/** Palabras sueltas que no indican qué se necesita. */
const GENERICAS = new Set([
  "compra", "comprar", "compras", "necesito", "necesitamos", "necesita", "requiero", "requerimos", "requerimiento", "solicitud", "solicito",
  "adquirir", "adquisicion", "contratar", "contratacion", "servicio", "servicios", "producto", "productos", "urgente", "pedido", "de", "del",
  "para", "el", "la", "los", "las", "un", "una", "unos", "unas", "y", "o", "con", "en", "por", "a", "al", "nuevo", "nueva", "nuevos", "nuevas",
  "material", "materiales", "insumo", "insumos", "equipo", "equipos", "varios", "varias", "cosas", "area", "oficina",
]);

type Elemento = { patron: RegExp; consejo: string };

const SITUACION = /\b(actual|actualmente|hoy|ahora|no (tenemos|hay|contamos|funciona|alcanza|sirve)|dañad|danad|averiad|fall|obsolet|\d+ anos|anos de uso|vence|vencid|insuficiente|faltan?|crec|aument|ingres|nuev[oa]s? (personal|colaborador|sucursal|oficina|sede)|exige|norma|auditor|se acab|agot|rot[oa]s?|se romp|desgast|lent[oa]s?|bloque)/;
const FINALIDAD = /\b(para|porque|debido|afecta|impide|retras|riesgo|permit|mejor|evitar|cumplir|necesari|garantizar|atender|reducir|asegurar)/;

/** Conectores fijos de las guías («Actualmente…», «Esto provoca…»): no cuentan como contenido. */
const CONECTORES = /^(actualmente|hoy en dia|hoy|esto provoca|esto causa|esto genera|lo necesitamos para|lo necesitamos|necesitamos el servicio para|necesitamos|si no se contrata|si no se compra|si no se atiende|el beneficio esperado es|el proyecto busca|queremos conocer|se requiere)\b[\s,:]*/;

/** Oraciones del texto sin los conectores de la guía. */
function contenidoDeOraciones(s: string): { oracion: string; contenido: string }[] {
  return s.split(/(?<=[.!?;])\s+|\n+/).map((o) => o.trim()).filter(Boolean)
    .map((o) => ({ oracion: o.replace(/[.!?;]+$/, ""), contenido: norm(o).replace(/[.!?¡¿,;:]+/g, " ").replace(/\s+/g, " ").trim().replace(CONECTORES, "").trim() }));
}

/** Palabras repetidas seguidas («para para»), salvo números. */
function repetidas(s: string): string | null {
  const m = norm(s).match(/\b([a-zñ]{2,})\s+\1\b/);
  return m ? m[1] : null;
}

function elementos(campo: CampoTexto, necesidad: NecesidadTipo | ""): Elemento[] {
  switch (campo) {
    case "problema":
      return [
        { patron: SITUACION, consejo: "Cuenta qué pasa hoy (la situación actual o el problema)." },
        { patron: FINALIDAD, consejo: "Explica para qué se necesita o qué se afecta si no se atiende." },
      ];
    case "caracteristicas":
      return necesidad === "SERVICIO" || necesidad === "RENOVACION"
        ? [
            { patron: /\b(diari|seman|mensual|anual|horario|frecuencia|veces|cada|turno|lunes|24\/7|\d+ ?h)/, consejo: "Indica frecuencia u horario del servicio." },
            { patron: /\b(inform|entreg|reporte|acta|certific|incluye|insumos|personal|tecnic)/, consejo: "Indica qué incluye o qué debe entregar el proveedor." },
          ]
        : [
            { patron: /\d/, consejo: "Agrega medidas, capacidades o cantidades (por ejemplo: 16 GB, 2 m, 500 hojas)." },
            { patron: /\b(garant|soporte|servicio tecnico|repuesto|mantenimiento)/, consejo: "Indica la garantía o el soporte que esperas." },
          ];
    case "criterios_aceptacion":
      return [
        { patron: /\b(factura|acta|guia|prueba|funcion|instal|entreg|garant|certific|inform|cumpl|sellad|nuev|serie|revis|inspecc|conform|muestra|verific)/, consejo: "Di qué se revisará al recibir (prueba, acta, certificado, factura…)." },
        { patron: /(\d|\btod[oa]s\b|complet|sin dan|sin fall|segun lo solicitado|configurad)/, consejo: "Haz el criterio medible (todos los ítems, sin daños, funcionando…)." },
      ];
    case "justificacion_urgencia":
      return [
        { patron: /(\d|\b(lunes|martes|miercoles|jueves|viernes|sabado|domingo|ayer|hoy|anoche|semana|dia|dias|hora|horas|fecha)\b)/, consejo: "Indica cuándo ocurrió (fecha, día u hora)." },
        { patron: /\b(fall|dan|rompi|par[oó]|detuv|deten|notific|sancion|riesgo|accident|emergencia|fuga|incendi|inund|rob|clausur|colaps|averi|sin servicio|corte|agot|desabastec|siniestr|imprevist)/, consejo: "Describe el hecho concreto (qué falló o qué pasó)." },
      ];
    case "impacto_no_compra":
      return [
        { patron: /\b(paraliz|deten|perd|multa|sancion|riesgo|retras|afect|incumpl|no podr|cierre|clientes|usd|dolares|ventas|produccion|seguridad|salud|dano)|\$|\d/, consejo: "Indica la consecuencia concreta (qué se detiene, a quién afecta o cuánto cuesta)." },
      ];
    case "alcance":
      return [
        { patron: /\b(incluye|instal|mantenim|revis|limpi|capacit|suministr|reemplaz|disen|implement|entreg|soporte|actividad|realizar|ejecut)/, consejo: "Enumera las actividades que debe realizar el proveedor." },
        { patron: /(\d|\b(sede|oficina|piso|planta|bodega|sucursal|equipos|unidades|metros|m2|horas|meses)\b)/, consejo: "Indica dónde, cuántos equipos o qué duración." },
      ];
    case "titulo":
      return [];
    default:
      return [];
  }
}

/** Longitudes mínimas por campo para considerar el texto suficiente. */
const MINIMO: Partial<Record<CampoTexto, { caracteres: number; palabras: number }>> = {
  titulo: { caracteres: 8, palabras: 2 },
  problema: { caracteres: 60, palabras: 10 },
  caracteristicas: { caracteres: 30, palabras: 5 },
  criterios_aceptacion: { caracteres: 25, palabras: 5 },
  justificacion_urgencia: { caracteres: 30, palabras: 6 },
  impacto_no_compra: { caracteres: 20, palabras: 4 },
  alcance: { caracteres: 40, palabras: 7 },
  descripcion: { caracteres: 60, palabras: 10 },
  parrafo: { caracteres: 20, palabras: 4 },
};

/** Palabras del texto, con su forma original (para reconocer siglas como SSD o RJ45). */
function palabras(texto: string) {
  return (texto.match(/[\p{L}\p{N}]+/gu) ?? []).map((o) => ({ o, n: norm(o) }));
}

/** ¿La palabra parece escrita al azar? */
function palabraRara(o: string, n: string) {
  if (/\d/.test(n)) return false; // modelos y códigos: RTX4090, A4, 2x2
  if (o.length <= 6 && o === o.toUpperCase() && /\p{Lu}/u.test(o)) return false; // siglas: SSD, HDMI, UPS
  if (/([a-zñ])\1{2,}/.test(n)) return true; // aaaa, jjjj
  if (TECLADO.some((s) => n.includes(s))) return true;
  if (/^(.{3,})\1+$/.test(n)) return true; // asdasd, lololo
  if (n.length >= 4 && !VOCAL.test(n)) return true;
  if (CONSONANTES.test(n)) return true;
  if (n.length >= 6) {
    const vocales = (n.match(/[aeiou]/g) ?? []).length;
    if (vocales / n.length < 0.2) return true;
  }
  return false;
}

/** Diagnóstico de legibilidad: null si el texto se entiende. */
export function diagnosticoLegibilidad(texto: string): string | null {
  const limpio = texto.trim();
  if (!/\p{L}/u.test(limpio)) return "Solo tiene números o símbolos.";
  const ps = palabras(limpio).filter((p) => p.n.length >= 3);
  if (!ps.length) return palabras(limpio).length ? null : "No tiene palabras.";
  const raras = ps.filter((p) => palabraRara(p.o, p.n)).length;
  if (raras / ps.length >= 0.4 || (ps.length <= 2 && raras >= 1)) return "Parece escrito al azar.";
  const todas = palabras(limpio);
  if (todas.length >= 4 && new Set(todas.map((p) => p.n)).size / todas.length < 0.4) return "Repite la misma palabra.";
  return null;
}

const ABREVIATURAS: [RegExp, string][] = [
  [/\bq\b/gi, "que"], [/\b(xq|pq|porq)\b/gi, "porque"], [/\b(tb|tmb|tambn)\b/gi, "también"], [/\bdsps\b/gi, "después"],
  [/\baprox\b\.?/gi, "aproximadamente"], [/\bx\s+(favor|ciento)\b/gi, "por $1"], [/\bpls\b|\bporfa\b/gi, "por favor"],
];

/** Ordena la redacción sin agregar información: espacios, puntuación, mayúsculas y abreviaturas de chat. */
export function ordenarRedaccion(texto: string, campo: CampoTexto = "parrafo"): string {
  let s = texto.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!s) return s;
  for (const [re, v] of ABREVIATURAS) s = s.replace(re, v);
  s = s.replace(/(^|[^\p{L}])(\p{L}{2,})(\s+\2)+(?=[^\p{L}]|$)/giu, "$1$2"); // «para para» → «para»
  s = s.replace(/([!?¡¿])\1+/g, "$1").replace(/\.{4,}/g, "...").replace(/,{2,}/g, ",").replace(/\s+([,.;:!?])/g, "$1").replace(/([,;:])(?=\p{L})/gu, "$1 ");
  const letras = s.replace(/[^\p{L}]/gu, "");
  const mayus = letras.replace(/[^\p{Lu}]/gu, "").length;
  if (letras.length > 12 && mayus / letras.length > 0.8) {
    // Todo en mayúsculas: se pasa a tipo oración, conservando siglas cortas
    s = s.split(/(\s+)/).map((w) => (/^[\p{Lu}\d]{2,5}$/u.test(w) && /\d/.test(w) ? w : w.toLowerCase())).join("");
  }
  s = s.replace(/(^|[.!?]\s+|\n\s*[-•]?\s*)(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());
  const lineas = s.split("\n");
  const esLista = lineas.length > 1 && lineas.every((l) => !l.trim() || /^\s*[-•*]/.test(l));
  if (campo !== "titulo" && campo !== "usuarios" && campo !== "ubicacion" && campo !== "texto" && !esLista && /[\p{L}\d)]$/u.test(s) && palabras(s).length >= 4) s += ".";
  if (campo === "titulo") s = s.replace(/[.]+$/, "");
  return s;
}

/** Evalúa un texto libre. `obligatorio` indica si el campo es necesario para enviar. */
export function evaluarTexto(texto: string, campo: CampoTexto, necesidad: NecesidadTipo | "" = "", obligatorio = true): Calidad {
  const s = (texto ?? "").trim();
  const base = { consejos: [] as string[], sugerencia: null as string | null };
  if (!s) return { ...base, nivel: "vacio", puntaje: 0, bloquea: false, mensaje: obligatorio ? "Completa este dato." : "Opcional." };

  if (/\[[^\]\n]{2,}\]/.test(s))
    return { ...base, nivel: "plantilla", puntaje: 10, bloquea: true, mensaje: "Reemplaza los textos entre corchetes [ ] con tu información." };
  const restos = restosDeGuia(s);
  if (restos.length >= 2 || (restos.length >= 1 && /[[\]]/.test(s)))
    return { ...base, nivel: "plantilla", puntaje: 10, bloquea: true,
      mensaje: `Parece el texto de ejemplo de la guía sin completar (${restos.slice(0, 2).map((r) => `«${r}»`).join(", ")}). Escríbelo con tu información.` };

  const n = norm(s).replace(/[.!?¡¿,;:]+/g, " ").replace(/\s+/g, " ").trim();
  if (EVASIVAS.has(n))
    return { ...base, nivel: "evasivo", puntaje: 5, bloquea: true,
      mensaje: !obligatorio ? `«${s}» no le dice nada a Compras. Escríbelo con tus palabras o déjalo vacío.`
        : CAMPOS_CON_NO_SE.has(campo) ? `«${s}» no le dice a Compras lo que necesitas. Escríbelo con tus palabras, elige una sugerencia o marca «No lo sé todavía».`
        : `«${s}» no le dice a Compras lo que necesitas. Este dato es esencial y no puede quedar como «No lo sé»: elige una de las sugerencias de un clic (+ …) o escríbelo con tus palabras.` };

  // Una parte del texto que no dice nada («Esto provoca ninguno», «Lo necesitamos para nada»)
  if (campo !== "titulo") {
    const vacia = contenidoDeOraciones(s).find((x) => !x.contenido || EVASIVAS.has(x.contenido) || /^(a |para |con |de |por )?(nada|nadie|ninguno|ninguna|nada en especial)$/.test(x.contenido));
    if (vacia)
      return { ...base, nivel: "evasivo", puntaje: 10, bloquea: true,
        mensaje: `«${vacia.oracion}» no explica nada. ${CAMPOS_CON_NO_SE.has(campo) || !obligatorio ? "Complétalo con información real." : "Este dato es esencial: complétalo con información real o usa las opciones de un clic."}` };
  }

  const ilegible = diagnosticoLegibilidad(s);
  if (ilegible)
    return { ...base, nivel: "ilegible", puntaje: 5, bloquea: true, mensaje: `No se entiende el texto: ${ilegible.toLowerCase()} Escríbelo con tus palabras o usa la guía.` };

  const lista = palabras(s);
  const min = MINIMO[campo];
  const consejos: string[] = [];
  let puntaje = 40;

  if (min) {
    const corto = s.length < min.caracteres || lista.length < min.palabras;
    if (corto) consejos.push(campo === "titulo" ? "Usa al menos dos palabras que digan qué es (por ejemplo: «Laptops para asesores»)." : `Desarrolla un poco más (al menos ${min.palabras} palabras).`);
    puntaje += corto ? Math.round(25 * Math.min(1, s.length / min.caracteres)) : 25;
  } else puntaje += 25;

  if (campo === "titulo") {
    const utiles = lista.filter((p) => !GENERICAS.has(p.n));
    if (!utiles.length) consejos.unshift("Di qué producto o servicio es: «compra» o «servicio» solos no lo identifican.");
    else puntaje += 15;
  }

  const els = elementos(campo, necesidad);
  if (els.length) {
    // Los conectores de la guía («Actualmente», «Esto provoca», «Lo necesitamos para») no cuentan como contenido
    const contenido = contenidoDeOraciones(s).map((x) => x.contenido).join(". ");
    const faltan = els.filter((x) => !x.patron.test(contenido));
    consejos.push(...faltan.map((x) => x.consejo));
    puntaje += Math.round(25 * (1 - faltan.length / els.length));
  } else if (campo !== "titulo") puntaje += 15;

  const rep = repetidas(s);
  if (rep) { consejos.unshift(`Revisa la redacción: «${rep} ${rep}» está repetido.`); puntaje -= 30; }

  const vagas = VAGAS.filter(([re]) => re.test(norm(s))).map(([, v]) => v);
  if (vagas.length) consejos.push(`Evita términos generales como ${vagas.slice(0, 2).join(" o ")}: di cuáles y cuántos.`);
  else puntaje += 10;

  const letras = s.replace(/[^\p{L}]/gu, "");
  if (letras.length > 12 && letras.replace(/[^\p{Lu}]/gu, "").length / letras.length > 0.8) consejos.push("Evita escribir todo en mayúsculas.");

  puntaje = Math.max(15, Math.min(100, puntaje - (vagas.length ? 5 : 0)));
  const nivel: NivelTexto = consejos.length === 0 ? "clara" : puntaje >= 65 ? "aceptable" : "general";
  const ordenado = ordenarRedaccion(s, campo);
  return {
    nivel, puntaje: nivel === "clara" ? Math.max(puntaje, 85) : Math.min(puntaje, nivel === "aceptable" ? 80 : 60), bloquea: false,
    mensaje: nivel === "clara" ? "Se entiende bien." : nivel === "aceptable" ? "Se entiende; puedes precisarlo un poco más." : "Es muy general: Compras tendría que volver a preguntarte.",
    consejos: consejos.slice(0, 3),
    sugerencia: ordenado !== s ? ordenado : null,
  };
}

/**
 * Guías para escribir: frases con espacios [entre corchetes]. Nunca se insertan tal cual en el campo: la pantalla
 * pide cada espacio en una casilla corta y arma el texto (ver `partesPlantilla` y `componerPlantilla`).
 */
export function plantillaPara(campo: CampoTexto, necesidad: NecesidadTipo | ""): string | null {
  // La urgencia se responde con opciones de un clic (ver el asistente), no con una guía de texto
  if (campo === "justificacion_urgencia" || campo === "impacto_no_compra") return null;
  return plantillaBase(campo, necesidad);
}

function plantillaBase(campo: CampoTexto, necesidad: NecesidadTipo | ""): string | null {
  switch (campo) {
    case "problema":
      return {
        PRODUCTO: "Actualmente [qué pasa hoy, por ejemplo: los equipos tienen 6 años y se bloquean]. Esto provoca [efecto en el trabajo]. Lo necesitamos para [para qué se usará].",
        SERVICIO: "Actualmente [qué pasa hoy con el equipo, instalación o servicio]. Necesitamos el servicio para [resultado esperado]. Si no se contrata, [qué pasaría].",
        RENOVACION: "El contrato con [proveedor] vence el [fecha]. Necesitamos [mantener / cambiar] el servicio porque [motivo].",
        ESTUDIO_MERCADO: "Queremos conocer [precios / proveedores / alternativas] de [producto o servicio] para [presupuestar / evaluar una compra futura].",
        COMPARAR_OFERTAS: "Recibimos [número] ofertas de [qué se cotizó] y necesitamos compararlas para [decidir / validar precios].",
        PROYECTO: "El proyecto busca [objetivo]. Hoy [situación actual]. El beneficio esperado es [beneficio].",
        OTRO: "Actualmente [situación]. Necesitamos [qué] para [para qué].",
        "": "Actualmente [situación]. Necesitamos [qué] para [para qué].",
      }[necesidad];
    case "caracteristicas":
      return necesidad === "SERVICIO" || necesidad === "RENOVACION"
        ? "- Frecuencia: [diaria / semanal / mensual]\n- Horario: [horario]\n- Incluye: [actividades, insumos, personal]\n- Entregables: [informe, acta, certificado]"
        : "- [Característica 1 con medida, por ejemplo: 16 GB de RAM]\n- [Característica 2]\n- Garantía: [tiempo]";
    case "criterios_aceptacion":
      return "Se recibirá cuando [condición verificable, por ejemplo: todos los equipos estén instalados y funcionando], con [factura / acta de entrega / informe].";
    case "justificacion_urgencia":
      return "El [fecha o día] ocurrió [hecho concreto]. Lo detectó [persona o área] y está respaldado por [informe, foto, notificación].";
    case "impacto_no_compra":
      return "Si no llega antes del [fecha], [qué se detiene o qué riesgo existe], afectando a [quién o cuánto].";
    case "alcance":
      return "Incluye: [actividades]. Lugar: [sede, piso o equipos]. Duración: [tiempo]. No incluye: [lo que queda fuera].";
    default:
      return null;
  }
}

export type ParteGuia = { texto: string } | { etiqueta: string; ejemplo: string | null };

/** Divide una guía en texto fijo y espacios para completar. */
export function partesPlantilla(plantilla: string): ParteGuia[] {
  const partes: ParteGuia[] = [];
  let ultimo = 0;
  for (const m of plantilla.matchAll(/\[([^\]]+)\]/g)) {
    if (m.index! > ultimo) partes.push({ texto: plantilla.slice(ultimo, m.index) });
    const [etiqueta, ejemplo] = m[1].split(/,?\s*por ejemplo:\s*/);
    partes.push({ etiqueta: etiqueta.trim(), ejemplo: ejemplo?.trim() ?? null });
    ultimo = m.index! + m[0].length;
  }
  if (ultimo < plantilla.length) partes.push({ texto: plantilla.slice(ultimo) });
  return partes;
}

/** Arma el texto con lo que escribió el solicitante en cada espacio (null si falta alguno). */
export function componerPlantilla(partes: ParteGuia[], valores: string[]): string | null {
  let i = 0;
  let out = "";
  for (const p of partes) {
    if ("texto" in p) { out += p.texto; continue; }
    const v = (valores[i++] ?? "").trim().replace(/[.\s]+$/, "");
    if (!v) return null;
    out += v;
  }
  return out.replace(/\.\./g, ".").trim();
}

const NECESIDADES_GUIA: (NecesidadTipo | "")[] = ["PRODUCTO", "SERVICIO", "RENOVACION", "ESTUDIO_MERCADO", "COMPARAR_OFERTAS", "PROYECTO", "OTRO"];
const CAMPOS_GUIA: CampoTexto[] = ["problema", "caracteristicas", "criterios_aceptacion", "justificacion_urgencia", "impacto_no_compra", "alcance"];
let frasesGuia: string[] | null = null;

/** Frases de ejemplo de las guías (dos palabras o más), para reconocer una guía copiada sin completar. */
function frasesDeGuia(): string[] {
  if (frasesGuia) return frasesGuia;
  const set = new Set<string>();
  for (const c of CAMPOS_GUIA) for (const n of NECESIDADES_GUIA) {
    const pl = plantillaBase(c, n);
    if (!pl) continue;
    for (const m of pl.matchAll(/\[([^\]]+)\]/g))
      for (const trozo of m[1].split(/por ejemplo:|[,/]/)) {
        const f = norm(trozo).replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
        if (f.split(" ").length >= 2) set.add(f);
      }
  }
  frasesGuia = [...set];
  return frasesGuia;
}

/** Frases de la guía que quedaron en el texto sin reemplazar. */
export function restosDeGuia(texto: string): string[] {
  const n = ` ${norm(texto).replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim()} `;
  return frasesDeGuia().filter((f) => n.includes(` ${f} `));
}

/** Textos libres del asistente que se revisan antes de enviar. */
export type TextoRevisado = { campo: CampoTexto; clave: string; nombre: string; valor: string; obligatorio: boolean; paso: number };

/** Campos que no pueden enviarse ilegibles, evasivos o con la guía sin completar. */
export function textosBloqueantes(textos: TextoRevisado[], necesidad: NecesidadTipo | ""): { clave: string; nombre: string; paso: number; mensaje: string }[] {
  return textos
    .map((x) => ({ x, c: evaluarTexto(x.valor, x.campo, necesidad, x.obligatorio) }))
    .filter(({ c }) => c.bloquea)
    .map(({ x, c }) => ({ clave: x.clave, nombre: x.nombre, paso: x.paso, mensaje: c.mensaje }));
}

/** Campos de texto del formulario clásico (mismos nombres que la tabla solicitudes). */
export type TextosFormulario = {
  titulo?: string | null; descripcion?: string | null; especificaciones?: string | null; alcance?: string | null;
  criterios_aceptacion?: string | null; justificacion_urgencia?: string | null; impacto_no_compra?: string | null;
};

export function textosFormulario(d: TextosFormulario): TextoRevisado[] {
  const x = (campo: CampoTexto, clave: keyof TextosFormulario, nombre: string, obligatorio: boolean): TextoRevisado =>
    ({ campo, clave, nombre, valor: d[clave] ?? "", obligatorio, paso: 0 });
  return [
    x("titulo", "titulo", "Título", true), x("problema", "descripcion", "Necesidad", true),
    x("caracteristicas", "especificaciones", "Especificaciones técnicas", true), x("alcance", "alcance", "Alcance", false),
    x("criterios_aceptacion", "criterios_aceptacion", "Criterios de aceptación", true),
    x("justificacion_urgencia", "justificacion_urgencia", "Justificación de la urgencia", false),
    x("impacto_no_compra", "impacto_no_compra", "Impacto de no comprar", false),
  ];
}

/** Mensaje para rechazar el envío, o null si los textos se entienden. */
export function errorDeTextos(textos: TextoRevisado[], necesidad: NecesidadTipo | "" = ""): string | null {
  const b = textosBloqueantes(textos, necesidad);
  return b.length ? `Corrige antes de enviar: ${b.map((x) => `${x.nombre} (${x.mensaje})`).join(" ")}` : null;
}
