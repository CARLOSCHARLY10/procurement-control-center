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
  /** Ejemplo de una necesidad mal y bien explicada para este tema. */
  ejemplo: { mal: string; bien: string };
  /** Situaciones propias del tema para cada motivo de compra (se suman a las generales). */
  situaciones?: Partial<Record<"REPOSICION" | "CRECIMIENTO" | "NORMATIVA" | "CONSUMO" | "CONTRATO" | "MEJORA" | "PROYECTO", string[]>>;
};

export const CONOCIMIENTO: FichaTema[] = [
  {
    tema: "computadoras",
    ejemplo: { mal: "Necesitamos computadoras.", bien: "Necesitamos 10 laptops para los asesores comerciales que trabajan en campo: los equipos actuales tienen más de 6 años y se bloquean con el sistema de pedidos." },
    situaciones: { REPOSICION: ["los equipos se bloquean con el sistema", "la batería ya no dura la jornada"], CRECIMIENTO: ["el personal nuevo no tiene equipo asignado"] },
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
    ejemplo: { mal: "Contratar mantenimiento.", bien: "Mantenimiento preventivo trimestral de 4 equipos de aire acondicionado de la oficina matriz durante 12 meses, con informe técnico por visita." },
    situaciones: { REPOSICION: ["el equipo falló y está fuera de servicio"], CONTRATO: ["el plan de mantenimiento anual lo exige"] },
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
    ejemplo: { mal: "Tóner.", bien: "Reponer 6 tóner negros de alto rendimiento para las 3 impresoras del área de facturación; el stock actual alcanza para 1 semana." },
    situaciones: { CONSUMO: ["las impresoras están sin tóner", "se imprime facturación todos los días"] },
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
    ejemplo: { mal: "Necesitamos sillas.", bien: "Necesitamos 12 sillas operativas ergonómicas para el call center: las actuales están rotas y el personal reporta dolor de espalda." },
    situaciones: { REPOSICION: ["los muebles están rotos o inestables", "el personal reporta molestias por falta de ergonomía"], CRECIMIENTO: ["se habilitaron nuevos puestos de trabajo"], NORMATIVA: ["lo pidió el área de Seguridad y Salud Ocupacional"] },
    medidas: ["puestos de trabajo", "ambientes"],
    atributos: [
      { nombre: "Tipo", opciones: ["Silla operativa", "Silla ejecutiva", "Escritorio", "Mesa de reunión", "Mesa de trabajo", "Archivador", "Estantería"] },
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
    ejemplo: { mal: "Licencias.", bien: "Renovar 25 licencias de la herramienta de diseño para el área de Marketing por 12 meses; vencen el 31/03 y sin ellas no se pueden editar los archivos." },
    situaciones: { CONTRATO: ["las licencias vencen pronto"], MEJORA: ["el proceso se hace a mano en hojas de cálculo"] },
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
    ejemplo: { mal: "Servicio de limpieza.", bien: "Servicio de limpieza diaria de 3 pisos de oficinas (800 m²) de lunes a viernes, con insumos incluidos, durante 12 meses." },
    situaciones: { CONTRATO: ["el contrato de limpieza vence pronto"], NORMATIVA: ["lo exige el control sanitario"] },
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
    ejemplo: { mal: "Guantes.", bien: "Necesitamos 200 pares de guantes de nitrilo talla M y L para el personal de bodega, con certificado de la norma aplicable; el stock se agota esta semana." },
    situaciones: { NORMATIVA: ["lo exige el reglamento de seguridad y salud", "fue una observación de la inspección de seguridad"], CONSUMO: ["el equipo de protección se reemplaza cada mes"] },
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
    ejemplo: { mal: "Curso para el personal.", bien: "Capacitación presencial de 16 horas en atención al cliente para 25 asesores, con evaluación y certificado de aprobación, en marzo." },
    situaciones: { MEJORA: ["hay quejas de clientes por la atención", "el personal no domina la herramienta"], NORMATIVA: ["la capacitación es obligatoria por norma"], CRECIMIENTO: ["ingresó personal que requiere inducción"] },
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
    ejemplo: { mal: "Arreglar la oficina.", bien: "Adecuación de 60 m² de la planta baja con divisiones de oficina para 8 puestos de trabajo, con materiales incluidos y entrega con acta." },
    situaciones: { CRECIMIENTO: ["el espacio actual no alcanza para el personal"], NORMATIVA: ["lo exige la inspección municipal o de bomberos"] },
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
    ejemplo: { mal: "Un carro.", bien: "Alquiler de 1 camioneta doble cabina con conductor por 6 meses para la ruta Guayaquil–Machala, 5 días a la semana." },
    situaciones: { REPOSICION: ["el vehículo actual tiene muchas fallas"], CRECIMIENTO: ["se abrió una nueva ruta de distribución"] },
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
    ejemplo: { mal: "Útiles.", bien: "Reponer 40 resmas de papel A4 y 2 cajas de esferos azules para el trimestre, según el consumo de los últimos 3 meses." },
    situaciones: { CONSUMO: ["se acabaron los útiles del trimestre"] },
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
    ejemplo: { mal: "Evento.", bien: "Coffee break para 60 asistentes al evento de lanzamiento del 15/04, de 9:00 a 12:00 en nuestras instalaciones." },
    situaciones: { PROYECTO: ["es parte del plan de eventos del año"] },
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
    ejemplo: { mal: "Una consultoría.", bien: "Consultoría de 3 meses para levantar y rediseñar el proceso de despacho, con diagnóstico, propuesta de mejora e informe final." },
    situaciones: { MEJORA: ["no hay conocimiento interno para resolverlo"], NORMATIVA: ["se requiere una opinión independiente"] },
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
  {
    tema: "climatizacion",
    ejemplo: { mal: "Aire acondicionado.", bien: "Suministro e instalación de 2 equipos de aire acondicionado tipo split inverter para la sala de reuniones de 30 m² (12 personas), con garantía y mantenimiento del primer año." },
    situaciones: { REPOSICION: ["el equipo actual no enfría", "el equipo usa un refrigerante que ya no se fabrica"], MEJORA: ["el ambiente es muy caluroso y afecta el trabajo"] },
    medidas: ["equipos", "ambientes", "m²"],
    atributos: [
      { nombre: "Tipo de equipo", opciones: ["Split de pared", "Piso techo", "Cassette", "Ventilación o extracción"] },
      { nombre: "Capacidad", opciones: ["12.000 BTU", "18.000 BTU", "24.000 BTU", "36.000 BTU o más"], ayuda: "Como referencia, unos 600 BTU por m² en clima cálido; el proveedor debe confirmarlo." },
      { nombre: "Tecnología", opciones: ["Inverter (ahorro de energía)", "Convencional"] },
      { nombre: "Voltaje", opciones: ["110 V", "220 V"] },
      { nombre: "Instalación", opciones: ["Incluye instalación y materiales", "Solo suministro"] },
      { nombre: "Garantía", opciones: ["1 año", "3 años en el compresor", "5 años en el compresor"] },
    ],
    unidades: ["UND", "SERV"],
    alcance: ["Visita técnica para confirmar la capacidad", "Suministro e instalación del equipo", "Retiro del equipo anterior", "Pruebas de funcionamiento", "Capacitación básica de uso"],
    criterios: ["Equipo nuevo con la capacidad solicitada", "Instalación probada y funcionando", "Certificado de garantía", "Área limpia al terminar"],
    adjuntos: ["Fotos y medidas del ambiente", "Foto de la placa del equipo actual", "Plano del lugar"],
  },
  {
    tema: "telefonia",
    ejemplo: { mal: "Celulares.", bien: "Plan corporativo de 30 líneas móviles con datos ilimitados y 15 equipos de gama media para el equipo de ventas, por 24 meses." },
    situaciones: { CRECIMIENTO: ["el personal nuevo no tiene línea"], CONTRATO: ["el plan actual vence pronto"], REPOSICION: ["los equipos ya no reciben actualizaciones"] },
    medidas: ["líneas", "equipos", "usuarios"],
    atributos: [
      { nombre: "Necesidad", opciones: ["Solo equipos", "Solo plan de servicio", "Equipos y plan"] },
      { nombre: "Gama del equipo", opciones: ["Gama básica", "Gama media", "Gama alta"] },
      { nombre: "Datos móviles", opciones: ["5 GB", "15 GB", "Ilimitados"] },
      { nombre: "Plazo del plan", opciones: ["12 meses", "24 meses", "Sin plazo forzoso"] },
      { nombre: "Cobertura", opciones: ["Nacional", "Con roaming internacional"] },
    ],
    unidades: ["UND", "MES"],
    alcance: ["Activación de las líneas", "Portabilidad de los números actuales", "Entrega de los equipos configurados", "Soporte técnico durante el plan"],
    criterios: ["Líneas activas a nombre de la empresa", "Equipos nuevos y liberados", "Factura detallada por línea"],
    adjuntos: ["Lista de usuarios y números actuales", "Factura del consumo actual"],
  },
  {
    tema: "redes",
    ejemplo: { mal: "Internet.", bien: "Enlace de internet dedicado de 100 Mbps simétricos para la sucursal Norte, con disponibilidad del 99,5 % y atención de fallas en 4 horas, por 12 meses." },
    situaciones: { REPOSICION: ["la conexión se cae con frecuencia", "los equipos de red ya no tienen soporte"], CRECIMIENTO: ["se abrió una nueva oficina", "aumentaron los usuarios conectados"] },
    medidas: ["puntos de red", "usuarios", "sedes"],
    atributos: [
      { nombre: "Tipo", opciones: ["Enlace dedicado", "Red inalámbrica", "Cableado estructurado", "Equipos de red"] },
      { nombre: "Velocidad", opciones: ["50 Mbps", "100 Mbps", "300 Mbps", "1 Gbps"] },
      { nombre: "Disponibilidad garantizada", opciones: ["99 %", "99,5 %", "99,9 %"], ayuda: "Es el nivel de servicio (SLA): el tiempo mínimo que el servicio debe estar funcionando." },
      { nombre: "Atención de fallas", opciones: ["4 horas", "8 horas", "24 horas"] },
      { nombre: "Categoría del cableado", opciones: ["Categoría 6", "Categoría 6A", "Fibra óptica"] },
    ],
    unidades: ["SERV", "MES", "UND", "METRO"],
    alcance: ["Levantamiento del sitio", "Instalación y configuración", "Certificación de los puntos instalados", "Documentación de la red", "Soporte durante la vigencia"],
    criterios: ["Velocidad medida igual o mayor a la contratada", "Puntos certificados con su reporte", "Configuración revisada por el área de Sistemas / TI"],
    adjuntos: ["Plano del sitio", "Requisitos del área de Sistemas / TI", "Factura del servicio actual"],
  },
  {
    tema: "uniformes",
    ejemplo: { mal: "Uniformes.", bien: "Dotación de 3 mudas de uniforme (camisa y pantalón) con logotipo bordado para 40 operarios, según la lista de tallas adjunta." },
    situaciones: { REPOSICION: ["las prendas están desgastadas"], CRECIMIENTO: ["ingresó personal nuevo"], NORMATIVA: ["la dotación es obligatoria por ley o contrato"] },
    medidas: ["personas", "prendas", "mudas"],
    atributos: [
      { nombre: "Prendas", opciones: ["Camisa y pantalón", "Camiseta tipo polo", "Overol", "Chaleco reflectivo", "Calzado de trabajo"] },
      { nombre: "Tela", opciones: ["Algodón", "Mezcla algodón y poliéster", "Tela antifluido"] },
      { nombre: "Personalización", opciones: ["Logotipo bordado", "Logotipo estampado", "Sin logotipo"] },
      { nombre: "Tallas", opciones: ["Según la lista adjunta", "Toma de medidas por el proveedor"] },
      { nombre: "Mudas por persona", opciones: ["2", "3", "4"] },
    ],
    unidades: ["UND", "JUEGO", "PAR"],
    criterios: ["Prendas según la muestra aprobada", "Tallas y cantidades según la lista", "Logotipo según el manual de marca", "Costuras y acabados sin defectos"],
    adjuntos: ["Lista de tallas por persona", "Logotipo en alta calidad", "Foto de la prenda actual"],
  },
  {
    tema: "cafeteria",
    ejemplo: { mal: "Café.", bien: "Reponer café, azúcar y vasos para 80 personas durante el mes, según el consumo de los últimos 3 meses, con entrega en la oficina matriz." },
    situaciones: { CONSUMO: ["se acabaron los insumos de cafetería", "el consumo aumentó"] },
    medidas: ["personas", "meses"],
    atributos: [
      { nombre: "Producto", opciones: ["Café", "Agua en botellón", "Azúcar y endulzantes", "Vasos y descartables", "Té e infusiones"] },
      { nombre: "Presentación", opciones: ["Funda", "Caja", "Botellón de 20 litros", "Sobres individuales"] },
      { nombre: "Frecuencia de entrega", opciones: ["Semanal", "Quincenal", "Mensual"] },
      { nombre: "Dispensador", opciones: ["Incluye dispensador en comodato", "No requiere dispensador"] },
    ],
    unidades: ["CAJA", "PAQUETE", "UND", "KG"],
    criterios: ["Productos con registro sanitario vigente", "Fecha de caducidad de al menos 6 meses", "Cantidades completas según el pedido"],
    adjuntos: ["Consumo de los últimos meses", "Número de personas por sede"],
  },
  {
    tema: "viajes",
    ejemplo: { mal: "Pasajes.", bien: "Pasajes aéreos Guayaquil–Quito ida y vuelta para 3 personas (10/03 al 12/03) y hospedaje de 2 noches cerca del cliente, para la reunión de cierre del proyecto." },
    situaciones: { PROYECTO: ["la visita al cliente ya está agendada"], NORMATIVA: ["lo exige la auditoría o la autoridad en sitio"] },
    medidas: ["personas", "noches", "tramos"],
    atributos: [
      { nombre: "Servicio", opciones: ["Pasaje aéreo", "Hospedaje", "Pasaje y hospedaje", "Bus interprovincial"] },
      { nombre: "Clase", opciones: ["Económica", "Económica con equipaje", "Según la política de viajes"] },
      { nombre: "Flexibilidad", opciones: ["Tarifa con cambios", "Tarifa sin cambios"] },
      { nombre: "Hospedaje", opciones: ["Con desayuno", "Cerca del lugar de la reunión", "Según la política de viajes"] },
    ],
    unidades: ["UND", "SERV"],
    criterios: ["Reserva confirmada a nombre de los viajeros", "Fechas y horarios según lo solicitado", "Factura a nombre de la empresa"],
    adjuntos: ["Agenda o invitación", "Datos de los viajeros"],
  },
  {
    tema: "mensajeria",
    ejemplo: { mal: "Mudanza.", bien: "Mudanza de 25 puestos de trabajo y el archivo de la oficina centro a la nueva sede norte, un sábado, con embalaje, seguro de carga y armado." },
    situaciones: { PROYECTO: ["la oficina se cambia de sede"], CONSUMO: ["los envíos son diarios"] },
    medidas: ["envíos", "viajes", "m³"],
    atributos: [
      { nombre: "Servicio", opciones: ["Envío de documentos", "Envío de paquetes", "Mudanza de oficina"] },
      { nombre: "Cobertura", opciones: ["Local", "Nacional", "Internacional"] },
      { nombre: "Tiempo de entrega", opciones: ["Mismo día", "24 horas", "48 a 72 horas"] },
      { nombre: "Seguro de la carga", opciones: ["Incluido", "No requerido"] },
      { nombre: "Embalaje", opciones: ["Incluido", "Lo hace la empresa"] },
    ],
    unidades: ["SERV", "UND", "MES"],
    alcance: ["Retiro en el origen", "Embalaje y etiquetado", "Transporte y entrega con constancia", "Seguimiento de cada envío", "Armado en el destino (mudanzas)"],
    criterios: ["Entregas con constancia firmada o guía", "Sin daños ni faltantes", "Tiempo de entrega cumplido"],
    adjuntos: ["Lista de envíos o inventario a trasladar", "Direcciones de origen y destino"],
  },
  {
    tema: "publicidad",
    ejemplo: { mal: "Material publicitario.", bien: "Impresión de 2.000 volantes A5 a color y 2 roll ups de 80 x 200 cm para la campaña de abril, con el arte adjunto y prueba de color antes de imprimir." },
    situaciones: { PROYECTO: ["es parte de una campaña aprobada"], CONSUMO: ["el material actual se terminó"] },
    medidas: ["unidades", "piezas"],
    atributos: [
      { nombre: "Pieza", opciones: ["Volantes", "Roll up o banner", "Tarjetas de presentación", "Artículos promocionales", "Señalética"] },
      { nombre: "Formato", opciones: ["A4", "A5", "80 x 200 cm", "Según el arte"] },
      { nombre: "Acabado", opciones: ["Full color", "Laminado mate", "Laminado brillante"] },
      { nombre: "Diseño", opciones: ["El arte lo entrega la empresa", "Diseño a cargo del proveedor"] },
      { nombre: "Prueba previa", opciones: ["Muestra física antes de producir", "Prueba digital"] },
    ],
    unidades: ["UND", "PAQUETE", "SERV"],
    criterios: ["Muestra aprobada por el área de Marketing", "Colores y logotipo según el manual de marca", "Cantidades completas y sin defectos"],
    adjuntos: ["Arte final", "Manual de marca", "Foto de referencia"],
  },
  {
    tema: "herramientas",
    ejemplo: { mal: "Herramientas.", bien: "Taladro percutor de 1/2\" de uso profesional y un juego de llaves mixtas de 8 a 22 mm para el equipo de mantenimiento de planta, que trabaja a diario." },
    situaciones: { REPOSICION: ["la herramienta actual se dañó", "se perdió o fue robada"], CRECIMIENTO: ["se sumó un nuevo técnico"] },
    medidas: ["unidades", "juegos"],
    atributos: [
      { nombre: "Tipo", opciones: ["Herramienta eléctrica", "Herramienta manual", "Juego o kit", "Equipo de acceso en altura"] },
      { nombre: "Uso", opciones: ["Uso profesional o industrial", "Uso liviano"] },
      { nombre: "Alimentación", opciones: ["Inalámbrica con batería", "Con cable 110 V", "Con cable 220 V", "No aplica"] },
      { nombre: "Garantía", opciones: ["6 meses", "1 año", "2 años"] },
    ],
    unidades: ["UND", "JUEGO", "KIT"],
    criterios: ["Herramientas nuevas y completas", "Manual y garantía del fabricante", "Repuestos disponibles en el país"],
    adjuntos: ["Foto de la herramienta actual", "Lista de piezas del juego"],
  },
  {
    tema: "electricidad",
    ejemplo: { mal: "Focos.", bien: "Reemplazar 40 luminarias de la bodega por paneles LED de 18 W luz fría, con instalación, para mejorar la iluminación y reducir el consumo de energía." },
    situaciones: { REPOSICION: ["las luminarias están quemadas", "hay cortes de energía frecuentes"], MEJORA: ["se busca reducir el consumo de energía"], NORMATIVA: ["la iluminación no cumple el nivel exigido"] },
    medidas: ["puntos de luz", "equipos", "m²"],
    atributos: [
      { nombre: "Equipo", opciones: ["Luminaria LED", "Panel LED", "UPS", "Generador", "Regulador de voltaje"] },
      { nombre: "Tono de luz", opciones: ["Luz fría", "Luz neutra", "Luz cálida"] },
      { nombre: "Capacidad", opciones: ["Según el cálculo del proveedor", "1 kVA", "3 kVA", "10 kVA o más"] },
      { nombre: "Autonomía", opciones: ["10 minutos", "30 minutos", "1 hora"], ayuda: "Tiempo que el UPS sostiene los equipos sin energía." },
      { nombre: "Instalación", opciones: ["Incluida", "Solo suministro"] },
    ],
    unidades: ["UND", "SERV"],
    alcance: ["Visita técnica y cálculo de carga", "Suministro e instalación", "Pruebas de funcionamiento", "Retiro de los equipos reemplazados"],
    criterios: ["Equipos nuevos con la capacidad indicada", "Instalación probada y funcionando", "Certificado de garantía"],
    adjuntos: ["Fotos del lugar", "Plano eléctrico, si existe", "Lista de equipos a respaldar (UPS o generador)"],
  },
  {
    tema: "seguros",
    ejemplo: { mal: "Seguro.", bien: "Renovar la póliza de vehículos para los 12 vehículos de la flota por 12 meses desde el 01/05, con cobertura total, deducible definido y asistencia en carretera." },
    situaciones: { CONTRATO: ["la póliza vigente vence pronto"], NORMATIVA: ["lo exige un contrato o una norma"], CRECIMIENTO: ["se incorporaron nuevos bienes o personas"] },
    medidas: ["bienes", "personas", "vehículos"],
    atributos: [
      { nombre: "Ramo", opciones: ["Automotores", "Vida y asistencia médica", "Incendio y robo", "Responsabilidad civil", "Equipo electrónico"] },
      { nombre: "Vigencia", opciones: ["12 meses", "24 meses"] },
      { nombre: "Deducible", opciones: ["Según la póliza vigente", "Propuesta del corredor"] },
      { nombre: "Servicios adicionales", opciones: ["Asistencia en carretera", "Red de clínicas y farmacias", "Atención 24 horas"] },
    ],
    unidades: ["SERV", "MES"],
    criterios: ["Póliza emitida con las coberturas solicitadas", "Lista de bienes o personas asegurados completa", "Condiciones revisadas por el área Financiera"],
    adjuntos: ["Póliza vigente", "Lista de bienes o personas a asegurar", "Siniestralidad de los últimos años, si existe"],
  },
  {
    tema: "salud",
    ejemplo: { mal: "Exámenes.", bien: "Exámenes médicos ocupacionales anuales para 150 colaboradores en 3 sedes, según la lista definida por el médico ocupacional, con informe consolidado." },
    situaciones: { NORMATIVA: ["los exámenes ocupacionales son obligatorios cada año", "lo exige el reglamento de seguridad y salud"], CONSUMO: ["el botiquín está incompleto"] },
    medidas: ["personas", "sedes", "botiquines"],
    atributos: [
      { nombre: "Servicio", opciones: ["Exámenes ocupacionales", "Botiquín y reposición", "Campaña de vacunación", "Brigada de primeros auxilios"] },
      { nombre: "Lugar de atención", opciones: ["En nuestras instalaciones", "En el centro médico del proveedor"] },
      { nombre: "Resultados", opciones: ["Informe individual confidencial", "Informe consolidado para la empresa"] },
    ],
    unidades: ["SERV", "UND", "KIT"],
    criterios: ["Profesionales de salud con registro vigente", "Resultados entregados de forma confidencial", "Informe consolidado para Seguridad y Salud Ocupacional"],
    adjuntos: ["Lista de exámenes del médico ocupacional", "Lista de colaboradores por sede"],
  },
  {
    tema: "plagas",
    ejemplo: { mal: "Fumigar.", bien: "Control de plagas mensual (roedores e insectos rastreros) en la bodega de 600 m² y las oficinas, durante 12 meses, con certificado por visita." },
    situaciones: { NORMATIVA: ["lo exige el control sanitario o la auditoría"], REPOSICION: ["se detectó presencia de roedores o insectos"] },
    medidas: ["m²", "visitas", "sedes"],
    atributos: [
      { nombre: "Tipo de control", opciones: ["Roedores", "Insectos rastreros", "Insectos voladores", "Termitas", "Integral"] },
      { nombre: "Frecuencia", opciones: ["Una sola vez", "Mensual", "Trimestral"] },
      { nombre: "Productos", opciones: ["Con registro sanitario vigente", "De baja toxicidad"] },
      { nombre: "Horario de trabajo", opciones: ["Horario laboral", "Fuera del horario laboral", "Fines de semana"] },
    ],
    unidades: ["SERV", "MES"],
    alcance: ["Inspección inicial", "Aplicación según el tipo de plaga", "Colocación y control de cebaderos", "Certificado de cada visita", "Informe con recomendaciones"],
    criterios: ["Certificado de fumigación por visita", "Productos con registro sanitario", "Personal con equipo de protección"],
    adjuntos: ["Plano o fotos de las áreas", "Último certificado de fumigación"],
  },
  {
    tema: "audiovisual",
    ejemplo: { mal: "Una pantalla.", bien: "Equipo de videoconferencia con cámara y micrófono de sala, y un televisor de 65 pulgadas, para la sala de directorio de 14 personas, con instalación y configuración." },
    situaciones: { MEJORA: ["las reuniones remotas tienen mala calidad"], REPOSICION: ["el equipo actual dejó de funcionar"] },
    medidas: ["salas", "equipos"],
    atributos: [
      { nombre: "Equipo", opciones: ["Televisor", "Pantalla interactiva", "Sistema de videoconferencia", "Sistema de proyección"] },
      { nombre: "Tamaño", opciones: ["55 pulgadas", "65 pulgadas", "75 pulgadas o más"] },
      { nombre: "Conectividad", opciones: ["HDMI y conexión inalámbrica", "Compatible con la plataforma de reuniones de la empresa"] },
      { nombre: "Instalación", opciones: ["Incluye soporte de pared e instalación", "Solo suministro"] },
      { nombre: "Garantía", opciones: ["1 año", "2 años", "3 años"] },
    ],
    unidades: ["UND", "JUEGO", "SERV"],
    alcance: ["Visita técnica a la sala", "Instalación y cableado", "Configuración con la plataforma de reuniones", "Capacitación de uso"],
    criterios: ["Equipos nuevos funcionando en la sala", "Prueba de videoconferencia exitosa", "Certificado de garantía"],
    adjuntos: ["Fotos y medidas de la sala", "Requisitos del área de Sistemas / TI"],
  },
  {
    tema: "embalaje",
    ejemplo: { mal: "Cajas.", bien: "500 cajas de cartón corrugado de 40 x 30 x 30 cm, resistencia media, para despachar pedidos a clientes desde la bodega central." },
    situaciones: { CONSUMO: ["el stock de embalaje se agotó", "aumentaron los despachos"] },
    medidas: ["unidades", "rollos"],
    atributos: [
      { nombre: "Material", opciones: ["Cartón corrugado", "Plástico", "Madera"] },
      { nombre: "Medida", opciones: ["Estándar del proveedor", "A medida (adjunto medidas)"] },
      { nombre: "Resistencia", opciones: ["Liviana", "Media", "Pesada"] },
      { nombre: "Impresión", opciones: ["Sin impresión", "Con logo de la empresa"] },
    ],
    unidades: ["UND", "PAQUETE", "ROLLO"],
    criterios: ["Medidas según lo solicitado", "Material sin humedad ni deformaciones", "Cantidades completas según el pedido"],
    adjuntos: ["Medidas de lo que se embala", "Foto del embalaje actual"],
  },
  {
    tema: "quimicos",
    ejemplo: { mal: "Aceite.", bien: "20 galones de aceite hidráulico ISO 68 para las prensas de la planta 1, con hoja de seguridad y entrega en la bodega de químicos." },
    situaciones: { CONSUMO: ["el stock se agotó", "se acerca el cambio programado"], NORMATIVA: ["lo exige el plan de manejo de químicos"] },
    medidas: ["galones", "litros", "cilindros"],
    atributos: [
      { nombre: "Presentación", opciones: ["Galón", "Caneca de 55 galones", "Cilindro", "Balde"] },
      { nombre: "Hoja de seguridad", opciones: ["Con hoja de seguridad (MSDS)", "No aplica"] },
      { nombre: "Uso", opciones: ["Equipos de la planta", "Tratamiento de agua", "Laboratorio"] },
      { nombre: "Almacenamiento", opciones: ["Bodega de químicos", "Temperatura ambiente"] },
    ],
    unidades: ["GALÓN", "LITRO", "KG", "UND"],
    criterios: ["Envases sellados y etiquetados", "Hoja de seguridad entregada con el producto", "Fecha de vencimiento vigente"],
    adjuntos: ["Ficha técnica del producto actual", "Foto de la etiqueta"],
  },
  {
    tema: "alimentacion",
    ejemplo: { mal: "Almuerzos.", bien: "Servicio de almuerzos para 60 personas de lunes a viernes en el comedor de la planta, con menú vegetariano disponible, durante 12 meses." },
    situaciones: { CONTRATO: ["el contrato de alimentación vence pronto"], CRECIMIENTO: ["aumentó el personal en planta"] },
    medidas: ["personas", "raciones", "meses"],
    atributos: [
      { nombre: "Modalidad", opciones: ["Preparación en nuestras instalaciones", "Entrega de comida preparada", "Víveres sin preparar"] },
      { nombre: "Tiempo de comida", opciones: ["Desayuno", "Almuerzo", "Cena"] },
      { nombre: "Dietas especiales", opciones: ["Opción vegetariana", "Sin gluten", "No requiere"] },
      { nombre: "Días de servicio", opciones: ["Lunes a viernes", "Lunes a sábado", "Todos los días"] },
    ],
    unidades: ["SERV", "MES", "UND"],
    criterios: ["Permiso de funcionamiento y manipulación de alimentos vigente", "Menú aprobado por el área", "Raciones completas según lo pactado"],
    adjuntos: ["Número de personas por turno", "Menú de referencia"],
  },
  {
    tema: "legal",
    ejemplo: { mal: "Abogado.", bien: "Patrocinio legal en el juicio laboral 2026-123 iniciado por un exempleado, con informe mensual del avance hasta su terminación." },
    situaciones: { NORMATIVA: ["lo exige un proceso con una autoridad"], CONTRATO: ["se debe firmar o revisar un contrato importante"] },
    medidas: ["casos", "meses", "horas"],
    atributos: [
      { nombre: "Materia", opciones: ["Laboral", "Tributaria", "Societaria", "Contratos", "Propiedad intelectual"] },
      { nombre: "Modalidad", opciones: ["Por caso", "Pago mensual fijo", "Por horas"] },
      { nombre: "Entregable", opciones: ["Criterio jurídico escrito", "Contrato revisado", "Representación hasta el final del proceso"] },
    ],
    unidades: ["SERV", "MES"],
    criterios: ["Entregables recibidos en el plazo acordado", "Profesional con matrícula vigente", "Confidencialidad firmada"],
    adjuntos: ["Documentos del caso", "Contrato a revisar"],
  },
  {
    tema: "rrhh",
    ejemplo: { mal: "Buscar personal.", bien: "Proceso de selección para 3 vendedores de campo en Guayaquil, con pruebas psicométricas y terna de candidatos en 30 días." },
    situaciones: { CRECIMIENTO: ["se aprobaron nuevas vacantes"], REPOSICION: ["renunció personal clave"] },
    medidas: ["vacantes", "personas", "meses"],
    atributos: [
      { nombre: "Nivel del cargo", opciones: ["Operativo", "Administrativo", "Mando medio o gerencial"] },
      { nombre: "Modalidad", opciones: ["Proceso de selección completo", "Personal temporal", "Solo evaluaciones"] },
      { nombre: "Plazo de cobertura", opciones: ["15 días", "30 días", "60 días"] },
      { nombre: "Garantía de reposición", opciones: ["3 meses", "6 meses", "No aplica"] },
    ],
    unidades: ["SERV", "UND", "MES"],
    criterios: ["Terna de candidatos que cumple el perfil", "Informe de evaluaciones de cada candidato", "Cobertura dentro del plazo acordado"],
    adjuntos: ["Perfil del cargo", "Descripción de funciones"],
  },
  {
    tema: "marketing",
    ejemplo: { mal: "Redes sociales.", bien: "Manejo de redes sociales de la marca por 6 meses: 12 publicaciones al mes, respuesta a mensajes en 24 horas e informe mensual de resultados." },
    situaciones: { MEJORA: ["las ventas en línea son bajas", "la marca no tiene presencia digital"], PROYECTO: ["se lanza un producto nuevo"] },
    medidas: ["meses", "piezas", "videos"],
    atributos: [
      { nombre: "Canal", opciones: ["Redes sociales", "Buscadores", "Sitio web", "Correo masivo"] },
      { nombre: "Entregables", opciones: ["Plan de contenidos", "Piezas gráficas", "Informe de resultados"] },
      { nombre: "Duración", opciones: ["1 mes", "3 meses", "12 meses"] },
      { nombre: "Público objetivo", opciones: ["Clientes actuales", "Clientes nuevos", "Colaboradores"] },
    ],
    unidades: ["SERV", "MES", "UND"],
    criterios: ["Piezas aprobadas por el área antes de publicarse", "Informe con métricas acordadas", "Uso correcto del manual de marca"],
    adjuntos: ["Manual de marca", "Ejemplos de referencia"],
  },
  {
    tema: "jardineria",
    ejemplo: { mal: "Jardinero.", bien: "Mantenimiento quincenal de 800 m² de áreas verdes de la planta: corte de césped, poda de arbustos, riego y retiro de restos vegetales, por 12 meses." },
    situaciones: { CONTRATO: ["el contrato de jardinería vence pronto"], MEJORA: ["las áreas verdes están descuidadas"] },
    medidas: ["m²", "visitas", "meses"],
    atributos: [
      { nombre: "Frecuencia", opciones: ["Semanal", "Quincenal", "Mensual"] },
      { nombre: "Incluye", opciones: ["Corte y poda", "Riego", "Fertilización"] },
      { nombre: "Restos vegetales", opciones: ["El proveedor los retira", "Se dejan en el punto de acopio"] },
    ],
    unidades: ["MES", "SERV", "M2"],
    criterios: ["Áreas verdes cortadas y limpias al terminar cada visita", "Registro fotográfico de cada visita", "Cumplimiento del calendario acordado"],
    adjuntos: ["Fotos o plano de las áreas verdes"],
  },
  {
    tema: "inmuebles",
    ejemplo: { mal: "Arriendo.", bien: "Arriendo de una bodega de 400 m² en el norte de Guayaquil, con acceso para camiones y 4 parqueos, por 2 años, para el centro de distribución." },
    situaciones: { CRECIMIENTO: ["el espacio actual ya no alcanza"], CONTRATO: ["el contrato de arriendo vence pronto"] },
    medidas: ["m²", "meses"],
    atributos: [
      { nombre: "Tipo de inmueble", opciones: ["Oficina", "Bodega", "Local comercial", "Parqueaderos"] },
      { nombre: "Superficie", opciones: ["Hasta 100 m²", "Entre 100 y 500 m²", "Más de 500 m²"] },
      { nombre: "Plazo del contrato", opciones: ["1 año", "2 años", "3 años o más"] },
      { nombre: "Condición", opciones: ["Amoblado", "Sin amoblar"] },
    ],
    unidades: ["MES"],
    criterios: ["Inmueble entregado según el acta de condiciones", "Permisos de funcionamiento vigentes", "Contrato revisado por el área legal"],
    adjuntos: ["Requisitos del espacio", "Plano o fotos del inmueble propuesto"],
  },
  {
    tema: "maquinaria",
    ejemplo: { mal: "Montacargas.", bien: "Alquiler de un montacargas eléctrico de 2,5 toneladas por 6 meses para la bodega central, con servicio técnico preventivo incluido." },
    situaciones: { REPOSICION: ["el equipo actual tiene fallas frecuentes"], CRECIMIENTO: ["aumentó el volumen de producción"] },
    medidas: ["equipos", "meses", "horas"],
    atributos: [
      { nombre: "Modalidad", opciones: ["Compra", "Alquiler", "Alquiler con operador"] },
      { nombre: "Capacidad", opciones: ["Liviana", "Media", "Pesada"] },
      { nombre: "Energía", opciones: ["Eléctrica", "Combustión interna", "A gas"] },
      { nombre: "Incluye", opciones: ["Inducción al operador", "Servicio técnico preventivo", "Repuestos"] },
    ],
    unidades: ["UND", "MES"],
    criterios: ["Equipo funcionando en el lugar de trabajo", "Manual de operación en español", "Certificado de garantía"],
    adjuntos: ["Ficha del equipo actual", "Fotos del lugar de trabajo"],
  },
  {
    tema: "electrodomesticos",
    ejemplo: { mal: "Refrigeradora.", bien: "Refrigeradora de 18 pies cúbicos, clase A, para el comedor del personal de la oficina matriz, en reemplazo de la actual que ya no enfría." },
    situaciones: { REPOSICION: ["el equipo actual ya no funciona"], CRECIMIENTO: ["se habilitó un nuevo comedor"] },
    medidas: ["equipos"],
    atributos: [
      { nombre: "Capacidad", opciones: ["Pequeña", "Mediana", "Grande (uso intensivo)"] },
      { nombre: "Eficiencia energética", opciones: ["Clase A", "No es requisito"] },
      { nombre: "Voltaje", opciones: ["110 V", "220 V"] },
      { nombre: "Garantía", opciones: ["1 año", "2 años"] },
    ],
    unidades: ["UND"],
    criterios: ["Equipo nuevo en su empaque original", "Funciona correctamente en el lugar indicado", "Certificado de garantía"],
    adjuntos: ["Fotos y medidas del espacio"],
  },
  {
    tema: "documental",
    ejemplo: { mal: "Archivo.", bien: "Custodia externa de 600 cajas de archivo contable con consultas en 24 horas y digitalización bajo pedido, por 12 meses." },
    situaciones: { CRECIMIENTO: ["ya no hay espacio para el archivo"], NORMATIVA: ["se deben conservar los documentos por ley"] },
    medidas: ["cajas", "páginas", "meses"],
    atributos: [
      { nombre: "Servicio", opciones: ["Custodia", "Digitalización", "Destrucción certificada"] },
      { nombre: "Frecuencia de consulta", opciones: ["Ocasional", "Semanal", "Diaria"] },
      { nombre: "Confidencialidad", opciones: ["Acuerdo de confidencialidad", "Certificado al terminar"] },
    ],
    unidades: ["MES", "UND", "SERV"],
    criterios: ["Inventario de cajas recibido y firmado", "Consultas atendidas en el tiempo acordado", "Acuerdo de confidencialidad firmado"],
    adjuntos: ["Inventario del archivo", "Foto del archivo actual"],
  },
  {
    tema: "residuos",
    ejemplo: { mal: "Basura.", bien: "Retiro mensual de residuos peligrosos de la planta (aceites usados y filtros) por un gestor ambiental calificado, con certificado de disposición final." },
    situaciones: { NORMATIVA: ["lo exige la autoridad ambiental"], MEJORA: ["se quiere reciclar más"] },
    medidas: ["kg", "retiros", "meses"],
    atributos: [
      { nombre: "Tipo de residuo", opciones: ["Comunes", "Reciclables", "Peligrosos", "Electrónicos"] },
      { nombre: "Frecuencia de retiro", opciones: ["Semanal", "Mensual", "Una sola vez"] },
      { nombre: "Documentos", opciones: ["Certificado de disposición final", "Manifiesto de entrega"] },
    ],
    unidades: ["KG", "SERV", "MES"],
    criterios: ["Certificado de disposición final por cada retiro", "Proveedor con licencia ambiental vigente", "Retiros en las fechas acordadas"],
    adjuntos: ["Registro de residuos generados", "Fotos del punto de acopio"],
  },
  {
    tema: "calibracion",
    ejemplo: { mal: "Calibrar.", bien: "Calibración anual de 8 balanzas de la bodega en nuestras instalaciones, por un laboratorio acreditado, con certificado por equipo." },
    situaciones: { NORMATIVA: ["lo exige una norma o un cliente", "fue una observación de auditoría"] },
    medidas: ["equipos", "muestras", "servicios"],
    atributos: [
      { nombre: "Acreditación", opciones: ["Laboratorio acreditado", "No es requisito"] },
      { nombre: "Entregable", opciones: ["Certificado", "Informe de ensayo", "Informe de inspección"] },
      { nombre: "Lugar del servicio", opciones: ["En nuestras instalaciones", "En el laboratorio del proveedor"] },
      { nombre: "Frecuencia", opciones: ["Una sola vez", "Anual", "Semestral"] },
    ],
    unidades: ["SERV", "UND"],
    criterios: ["Certificado o informe por cada equipo o muestra", "Laboratorio con acreditación vigente si se pidió", "Resultados entregados en el plazo acordado"],
    adjuntos: ["Lista de equipos o muestras", "Requisito de la norma"],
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
