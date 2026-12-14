/*
 * Base de conocimiento de Compras (sin IA).
 *
 * Para cada tema que el asistente reconoce (ver TEMAS en catalogo.ts) reúne lo
 * que un comprador preguntaría: atributos técnicos con opciones típicas,
 * unidades de compra, actividades frecuentes del alcance, criterios de
 * aceptación y documentos que conviene adjuntar.
 *
 * Son menús genéricos para guiar al solicitante: nunca incluyen marcas,
 * modelos, precios ni proveedores, y todo lo elige y confirma el solicitante.
 *
 * Cómo ampliarlo (Compras): agrega una entrada con el `id` de un tema de
 * TEMAS (o crea el tema allí con su patrón de palabras) y completa las listas.
 * Las pruebas de conocimiento.test.ts verifican que cada ficha tenga un tema y
 * que no haya opciones vacías ni repetidas.
 */

export type Atributo = {
  /** Nombre del atributo tal como quedará en las características (ej.: «Memoria RAM»). */
  nombre: string;
  /** Opciones típicas; el solicitante elige una. */
  opciones: string[];
  /** Explicación breve en lenguaje simple (opcional). */
  ayuda?: string;
};

export type FichaTema = {
  /** id del tema en TEMAS. */
  tema: string;
  atributos: Atributo[];
  unidades: string[];
  /** Cómo se mide la cantidad de un servicio (equipos, personas, m²…). */
  medidas?: string[];
  /** Actividades típicas para armar el alcance de un servicio. */
  alcance?: string[];
  criterios: string[];
  adjuntos: string[];
};

export const CONOCIMIENTO: FichaTema[] = [
  {
    tema: "computadoras",
    medidas: ["equipos", "usuarios"],
    atributos: [
      { nombre: "Uso principal", opciones: ["Ofimática y correo", "Diseño o ingeniería", "Análisis de datos", "Trabajo en campo"], ayuda: "Define la potencia necesaria." },
      { nombre: "Procesador", opciones: ["Gama media (suficiente para oficina)", "Gama alta (diseño, ingeniería o datos)"] },
      { nombre: "Memoria RAM", opciones: ["8 GB", "16 GB", "32 GB"], ayuda: "16 GB es lo habitual para trabajo de oficina con varios programas abiertos." },
      { nombre: "Almacenamiento", opciones: ["SSD de 256 GB", "SSD de 512 GB", "SSD de 1 TB"] },
      { nombre: "Pantalla", opciones: ["14 pulgadas", "15,6 pulgadas", "Monitor externo de 24 pulgadas"] },
      { nombre: "Sistema operativo", opciones: ["Windows 11 Pro", "El estándar definido por TI"] },
      { nombre: "Garantía", opciones: ["1 año", "3 años en sitio"] },
      { nombre: "Accesorios", opciones: ["Mouse y maletín", "Docking station", "Sin accesorios"] },
    ],
    unidades: ["UND", "JUEGO"],
    criterios: ["Equipos nuevos con la configuración solicitada", "Sistema operativo licenciado y activado", "Certificado de garantía a nombre de la empresa", "Revisión y conformidad del área de Sistemas / TI"],
    adjuntos: ["Especificación del área de Sistemas / TI", "Ficha técnica del modelo de referencia", "Inventario de los equipos a reemplazar"],
  },
  {
    tema: "mantenimiento",
    medidas: ["equipos", "visitas", "instalaciones"],
    atributos: [
      { nombre: "Tipo de mantenimiento", opciones: ["Preventivo", "Correctivo", "Integral (preventivo y correctivo)"] },
      { nombre: "Frecuencia", opciones: ["Una sola vez", "Mensual", "Trimestral", "Semestral"] },
      { nombre: "Repuestos", opciones: ["Incluidos en el precio", "Se cotizan aparte", "Los provee la empresa"] },
      { nombre: "Tiempo de respuesta ante fallas", opciones: ["4 horas", "24 horas", "48 horas"] },
      { nombre: "Horario de trabajo", opciones: ["Horario laboral", "Fuera del horario laboral", "Fines de semana"] },
      { nombre: "Personal técnico", opciones: ["Técnico certificado", "Con seguro y equipo de protección"] },
    ],
    unidades: ["SERV", "MES", "UND"],
    alcance: ["Diagnóstico inicial del equipo o instalación", "Limpieza y ajuste de componentes", "Reemplazo de piezas desgastadas", "Pruebas de funcionamiento al terminar", "Informe técnico de cada visita"],
    criterios: ["Equipo funcionando correctamente tras la intervención", "Informe técnico firmado por el técnico", "Garantía del trabajo realizado", "Conformidad del responsable del área"],
    adjuntos: ["Fotos del equipo o la instalación", "Placa o etiqueta con marca y serie", "Informe técnico anterior", "Contrato vigente, si existe"],
  },
  {
    tema: "impresion",
    medidas: ["impresoras", "equipos"],
    atributos: [
      { nombre: "Tipo", opciones: ["Tóner original", "Tóner compatible", "Cartucho de tinta"] },
      { nombre: "Color", opciones: ["Negro", "Juego de colores (CMYK)"] },
      { nombre: "Rendimiento", opciones: ["Estándar", "Alto rendimiento"] },
    ],
    unidades: ["UND", "CAJA", "JUEGO"],
    criterios: ["Compatible con el modelo de impresora indicado", "Empaque sellado y fecha de vencimiento vigente", "Garantía de reposición si falla"],
    adjuntos: ["Foto de la etiqueta de la impresora", "Código del tóner o cartucho actual"],
  },
  {
    tema: "mobiliario",
    medidas: ["puestos de trabajo", "ambientes"],
    atributos: [
      { nombre: "Tipo", opciones: ["Silla operativa", "Silla ejecutiva", "Escritorio", "Archivador", "Estantería"] },
      { nombre: "Material", opciones: ["Melamina", "Metal", "Madera", "Malla y tela"] },
      { nombre: "Ergonomía", opciones: ["Altura regulable", "Soporte lumbar", "Apoyabrazos regulables"] },
      { nombre: "Color", opciones: ["Negro", "Gris", "Según la imagen corporativa"] },
      { nombre: "Instalación", opciones: ["Incluye armado e instalación", "Solo entrega"] },
      { nombre: "Garantía", opciones: ["1 año", "3 años", "5 años"] },
    ],
    unidades: ["UND", "JUEGO"],
    criterios: ["Muebles nuevos, sin golpes ni rayones", "Medidas y color según lo solicitado", "Armados e instalados en el lugar indicado", "Certificado de garantía"],
    adjuntos: ["Medidas o plano del espacio", "Foto o imagen de referencia"],
  },
  {
    tema: "software",
    medidas: ["usuarios", "licencias"],
    atributos: [
      { nombre: "Modalidad", opciones: ["Suscripción anual", "Licencia perpetua", "Software como servicio (en la nube)"] },
      { nombre: "Tipo de licencia", opciones: ["Por usuario", "Por equipo", "Corporativa"] },
      { nombre: "Soporte", opciones: ["Soporte del fabricante incluido", "Soporte local en español"] },
      { nombre: "Implementación", opciones: ["Incluye instalación y configuración", "Incluye inducción a usuarios", "Solo licencias"] },
      { nombre: "Integración", opciones: ["Con los sistemas actuales", "No requiere integración"] },
    ],
    unidades: ["UND", "MES"],
    alcance: ["Entrega y activación de las licencias", "Instalación y configuración inicial", "Migración de datos", "Capacitación a usuarios", "Soporte durante la vigencia"],
    criterios: ["Licencias activas a nombre de la empresa", "Acceso verificado por el área de Sistemas / TI", "Certificado o factura de licenciamiento"],
    adjuntos: ["Lista de usuarios a licenciar", "Requisitos del área de Sistemas / TI", "Propuesta del fabricante o distribuidor, si existe"],
  },
  {
    tema: "limpieza",
    medidas: ["m²", "personas", "ambientes"],
    atributos: [
      { nombre: "Frecuencia", opciones: ["Diaria", "Tres veces por semana", "Semanal"] },
      { nombre: "Personal", opciones: ["1 persona", "2 personas", "Según la superficie"] },
      { nombre: "Insumos", opciones: ["Incluidos en el servicio", "Los provee la empresa"] },
      { nombre: "Áreas", opciones: ["Oficinas", "Baños", "Áreas comunes", "Vidrios y fachadas", "Bodega"] },
      { nombre: "Supervisión", opciones: ["Supervisor del proveedor", "Reporte mensual de actividades"] },
    ],
    unidades: ["MES", "SERV"],
    alcance: ["Limpieza diaria de oficinas y baños", "Recolección y retiro de basura", "Limpieza de vidrios", "Provisión de insumos de limpieza", "Desinfección de áreas comunes"],
    criterios: ["Áreas limpias según la lista de verificación", "Asistencia completa del personal", "Insumos con registro sanitario"],
    adjuntos: ["Plano o fotos de las áreas", "Superficie aproximada en m²"],
  },
  {
    tema: "seguridad",
    medidas: ["puestos de guardia", "cámaras", "personas"],
    atributos: [
      { nombre: "Tipo", opciones: ["Guardia de seguridad", "Cámaras de videovigilancia", "Equipo de protección personal", "Extintores"] },
      { nombre: "Cobertura", opciones: ["12 horas", "24 horas", "Solo días laborables"] },
      { nombre: "Talla o medida", opciones: ["Varias tallas (adjunto la lista)", "Talla única"] },
      { nombre: "Certificación", opciones: ["Con certificación de la norma aplicable", "Con registro de la autoridad competente"] },
    ],
    unidades: ["UND", "PAR", "JUEGO", "MES"],
    criterios: ["Cumple la norma o certificación indicada", "Tallas y cantidades según la lista", "Fecha de fabricación reciente", "Certificados del fabricante"],
    adjuntos: ["Lista de tallas por persona", "Ficha técnica del elemento actual", "Requisito de seguridad industrial"],
  },
  {
    tema: "capacitacion",
    medidas: ["participantes", "horas", "cursos"],
    atributos: [
      { nombre: "Modalidad", opciones: ["Presencial", "Virtual", "Mixta"] },
      { nombre: "Duración", opciones: ["4 horas", "8 horas", "16 horas", "40 horas"] },
      { nombre: "Certificado", opciones: ["Certificado de aprobación", "Certificado de asistencia"] },
      { nombre: "Material", opciones: ["Incluye material para cada participante", "Material digital"] },
      { nombre: "Lugar", opciones: ["En nuestras instalaciones", "En las instalaciones del proveedor"] },
    ],
    unidades: ["SERV", "UND"],
    alcance: ["Diagnóstico del nivel de los participantes", "Dictado del curso según el temario", "Evaluación final", "Entrega de certificados", "Informe de resultados"],
    criterios: ["Curso dictado con el temario y las horas acordadas", "Registro de asistencia firmado", "Certificados entregados", "Evaluación de satisfacción"],
    adjuntos: ["Temario deseado", "Lista de participantes"],
  },
  {
    tema: "obra",
    medidas: ["m²", "ambientes", "metros lineales"],
    atributos: [
      { nombre: "Tipo de trabajo", opciones: ["Remodelación", "Instalación eléctrica", "Pintura", "Divisiones de oficina", "Obra civil"] },
      { nombre: "Superficie", opciones: ["Menos de 50 m²", "50 a 200 m²", "Más de 200 m²"] },
      { nombre: "Materiales", opciones: ["Incluidos", "Los provee la empresa"] },
      { nombre: "Horario de trabajo", opciones: ["Horario laboral", "Fuera del horario laboral", "Fines de semana"] },
      { nombre: "Garantía", opciones: ["1 año", "2 años"] },
    ],
    unidades: ["SERV", "M2", "METRO"],
    alcance: ["Levantamiento y diseño", "Ejecución de la obra", "Suministro de materiales", "Retiro de escombros", "Entrega con acta y planos finales"],
    criterios: ["Obra terminada según planos y especificaciones", "Acta de entrega-recepción", "Garantía de la obra", "Área limpia y sin escombros"],
    adjuntos: ["Planos o croquis", "Fotos del sitio", "Términos de referencia", "Permisos, si existen"],
  },
  {
    tema: "vehiculos",
    medidas: ["vehículos", "viajes", "rutas"],
    atributos: [
      { nombre: "Modalidad", opciones: ["Compra", "Alquiler", "Servicio de transporte"] },
      { nombre: "Tipo", opciones: ["Automóvil", "Camioneta", "Furgoneta", "Camión", "Bus o buseta"] },
      { nombre: "Capacidad", opciones: ["5 pasajeros", "15 pasajeros", "1 tonelada de carga", "Más de 3 toneladas"] },
      { nombre: "Combustible", opciones: ["Gasolina", "Diésel", "Híbrido o eléctrico"] },
      { nombre: "Incluye", opciones: ["Conductor", "Combustible", "Revisiones técnicas y seguro"] },
    ],
    unidades: ["UND", "MES", "SERV"],
    alcance: ["Transporte en la ruta y horario indicados", "Vehículo con seguro y matrícula vigentes", "Conductor con licencia profesional", "Reemplazo del vehículo en caso de daño"],
    criterios: ["Documentos del vehículo vigentes", "Revisión técnica aprobada", "Conductor con licencia profesional vigente"],
    adjuntos: ["Ruta y horarios", "Ficha técnica del vehículo de referencia"],
  },
  {
    tema: "utiles",
    medidas: ["personas", "áreas"],
    atributos: [
      { nombre: "Tipo", opciones: ["Papel", "Esferos y lápices", "Carpetas y archivo", "Útiles de oficina varios"] },
      { nombre: "Formato", opciones: ["A4", "Oficio", "Carta"] },
      { nombre: "Presentación", opciones: ["Caja", "Paquete", "Unidad"] },
      { nombre: "Entrega", opciones: ["Una sola entrega", "Entregas mensuales"] },
    ],
    unidades: ["RESMA", "CAJA", "PAQUETE", "UND"],
    criterios: ["Productos nuevos y en empaque cerrado", "Cantidades completas según la lista", "Entrega en el lugar indicado"],
    adjuntos: ["Lista de productos y cantidades", "Consumo de los últimos meses"],
  },
  {
    tema: "eventos",
    medidas: ["asistentes", "eventos", "porciones"],
    atributos: [
      { nombre: "Tipo de evento", opciones: ["Reunión de trabajo", "Evento formativo", "Evento con clientes", "Celebración interna"] },
      { nombre: "Número de asistentes", opciones: ["Hasta 20", "20 a 50", "50 a 100", "Más de 100"] },
      { nombre: "Alimentación", opciones: ["Coffee break", "Almuerzo", "Cena", "Sin alimentación"] },
      { nombre: "Lugar", opciones: ["En nuestras instalaciones", "Salón externo"] },
      { nombre: "Equipos", opciones: ["Proyector y pantalla", "Sonido y micrófonos", "Sin equipos"] },
    ],
    unidades: ["SERV", "UND"],
    alcance: ["Alquiler del salón", "Servicio de alimentación", "Montaje y decoración", "Equipos audiovisuales", "Personal de apoyo durante el evento"],
    criterios: ["Servicio entregado en la fecha y hora acordadas", "Número de porciones según los asistentes", "Lista de asistencia o constancia del servicio"],
    adjuntos: ["Agenda del evento", "Lista de asistentes"],
  },
  {
    tema: "consultoria",
    medidas: ["meses", "horas", "entregables"],
    atributos: [
      { nombre: "Tipo", opciones: ["Diagnóstico", "Diseño de procesos", "Auditoría", "Acompañamiento en la implementación"] },
      { nombre: "Duración", opciones: ["1 mes", "3 meses", "6 meses"] },
      { nombre: "Perfil del consultor", opciones: ["Experiencia comprobada en el tema", "Título profesional relacionado"] },
      { nombre: "Modalidad", opciones: ["Presencial", "Remota", "Mixta"] },
    ],
    unidades: ["SERV", "MES"],
    alcance: ["Levantamiento de información", "Diagnóstico de la situación actual", "Propuesta de mejoras", "Plan de implementación", "Informe final y presentación de resultados"],
    criterios: ["Entregables según el cronograma acordado", "Informe final aprobado por el área", "Presentación de resultados"],
    adjuntos: ["Términos de referencia", "Información de la situación actual"],
  },
];

/** Medidas frecuentes de un servicio cuando no hay un tema reconocido. */
export const MEDIDAS_GENERALES = ["equipos", "personas", "visitas", "horas", "meses", "m²"];

const POR_TEMA = new Map(CONOCIMIENTO.map((f) => [f.tema, f]));

/** Fichas de conocimiento de los temas detectados (en el mismo orden). */
export function fichasDe(temas: { id: string }[]): FichaTema[] {
  return temas.map((t) => POR_TEMA.get(t.id)).filter((f): f is FichaTema => !!f);
}

const sinAcentos = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Partes de un texto de características separadas por «;», saltos de línea o viñetas. */
function partes(texto: string): string[] {
  return texto.split(/\n|;/).map((x) => x.replace(/^\s*[-•*]\s*/, "").trim().replace(/\.$/, "")).filter(Boolean);
}

/** Valor elegido para un atributo dentro de las características (o null). */
export function valorAtributo(texto: string, nombre: string): string | null {
  const n = sinAcentos(nombre);
  const p = partes(texto).find((x) => sinAcentos(x).startsWith(`${n}:`));
  return p ? p.slice(p.indexOf(":") + 1).trim() : null;
}

/** Escribe «Atributo: opción» en las características, reemplazando la opción anterior del mismo atributo. */
export function fijarAtributo(texto: string, nombre: string, opcion: string): string {
  const n = sinAcentos(nombre);
  const lista = partes(texto);
  const i = lista.findIndex((x) => sinAcentos(x).startsWith(`${n}:`));
  const linea = `${nombre}: ${opcion}`;
  if (i >= 0) {
    if (sinAcentos(lista[i]) === sinAcentos(linea)) lista.splice(i, 1); // segundo clic: la quita
    else lista[i] = linea;
  } else lista.push(linea);
  return lista.length ? `${lista.join("; ")}.` : "";
}
