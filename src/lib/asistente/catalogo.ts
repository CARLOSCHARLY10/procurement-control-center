/*
 * Catálogo del asistente del solicitante: opciones, preguntas condicionales,
 * temas detectados por palabras clave y ejemplos. Todo es determinístico: no
 * hay IA, no se inventan especificaciones, proveedores, precios ni aprobaciones.
 */

export type NecesidadTipo = "PRODUCTO" | "SERVICIO" | "RENOVACION" | "ESTUDIO_MERCADO" | "COMPARAR_OFERTAS" | "PROYECTO" | "OTRO";

export const NECESIDADES: { id: NecesidadTipo; titulo: string; detalle: string; icono: string }[] = [
  { id: "PRODUCTO", titulo: "Comprar un producto o equipo", detalle: "Bienes, equipos, materiales, repuestos, mobiliario.", icono: "📦" },
  { id: "SERVICIO", titulo: "Contratar un servicio", detalle: "Mantenimiento, limpieza, consultoría, capacitación, transporte.", icono: "🛠️" },
  { id: "RENOVACION", titulo: "Renovar un contrato o servicio existente", detalle: "Un servicio que ya tienen y está por vencer.", icono: "🔁" },
  { id: "ESTUDIO_MERCADO", titulo: "Solicitar una cotización o conocer precios de mercado", detalle: "Saber cuánto cuesta algo, sin comprar todavía.", icono: "🔎" },
  { id: "COMPARAR_OFERTAS", titulo: "Comparar ofertas de proveedores", detalle: "Ya tienes propuestas y necesitas compararlas.", icono: "⚖️" },
  { id: "PROYECTO", titulo: "Gestionar una compra asociada a un proyecto", detalle: "Iniciativa con objetivo, etapas o inversión.", icono: "🏗️" },
  { id: "OTRO", titulo: "Otro requerimiento", detalle: "Cuéntanos con tus palabras qué necesitas.", icono: "💬" },
];
export const NOMBRE_NECESIDAD = Object.fromEntries(NECESIDADES.map((n) => [n.id, n.titulo])) as Record<NecesidadTipo, string>;

/** Preguntas de orientación para quien no sabe qué elegir. */
export const ORIENTACION = [
  { id: "naturaleza", texto: "¿Lo que necesitas es algo físico o un trabajo que alguien hace?", opciones: [
    ["FISICO", "Algo físico (un producto, equipo o material)"], ["TRABAJO", "Un trabajo o servicio"], ["AMBOS", "Las dos cosas"], ["INFO", "Solo quiero saber precios u opciones"]] },
  { id: "existente", texto: "¿Ya lo tienen hoy con un proveedor y el contrato está por vencer?", opciones: [["SI", "Sí"], ["NO", "No"], ["NO_SE", "No lo sé"]] },
  { id: "grande", texto: "¿Es parte de una iniciativa grande (con objetivo propio, varias etapas o una inversión)?", opciones: [["SI", "Sí"], ["NO", "No"], ["NO_SE", "No lo sé"]] },
] as const;

export type Pregunta = {
  id: string;
  texto: string;
  ayuda?: string;
  tipo: "texto" | "parrafo" | "opciones" | "fecha" | "numero";
  opciones?: string[];
  ejemplo?: string;
  /** Campo de la ficha donde se guarda la respuesta, si corresponde. */
  campo?: "especificaciones" | "alcance" | "lugar_entrega" | "marca_referencia";
  opcional?: boolean;
};

/** Preguntas propias de cada tipo de necesidad (además de las comunes). */
export const PREGUNTAS_POR_NECESIDAD: Record<NecesidadTipo, Pregunta[]> = {
  PRODUCTO: [],
  SERVICIO: [
    { id: "alcance", texto: "¿Qué actividades debe realizar el proveedor?", tipo: "parrafo", campo: "alcance", ayuda: "El alcance: qué hace, con qué frecuencia, en qué horario y qué pone tu área.", ejemplo: "Ej.: limpieza diaria de oficinas (3 pisos), lunes a viernes de 7:00 a 15:00, incluye insumos." },
    { id: "duracion", texto: "¿Por cuánto tiempo se necesita el servicio?", tipo: "opciones", opciones: ["Una sola vez", "1 a 3 meses", "6 meses", "12 meses", "Más de 12 meses", "No lo sé"] },
    { id: "entregables", texto: "¿Qué esperas recibir al final (entregables)?", tipo: "texto", opcional: true, ejemplo: "Ej.: informe mensual de actividades, certificado de mantenimiento" },
  ],
  RENOVACION: [
    { id: "proveedor_actual", texto: "¿Quién es el proveedor actual?", tipo: "texto", ejemplo: "Ej.: Servicios Integrales S.A." },
    { id: "contrato_relacionado", texto: "¿Número o referencia del contrato actual?", tipo: "texto", opcional: true, ayuda: "Si tienes el contrato, adjúntalo en la etapa de archivos." },
    { id: "fecha_vencimiento", texto: "¿Cuándo vence el contrato actual?", tipo: "fecha" },
    { id: "vigencia", texto: "¿Por cuánto tiempo quieres renovarlo?", tipo: "opciones", opciones: ["6 meses", "12 meses", "24 meses", "Otro plazo", "No lo sé"] },
    { id: "cambios", texto: "¿La renovación mantiene las mismas condiciones?", tipo: "opciones", opciones: ["Mismas condiciones", "Ampliar el alcance", "Reducir el alcance", "Cambiar condiciones", "No lo sé"] },
    { id: "satisfaccion", texto: "¿Cómo ha sido el servicio del proveedor actual?", tipo: "opciones", opciones: ["Satisfactorio", "Con observaciones", "Insatisfactorio"] },
  ],
  ESTUDIO_MERCADO: [
    { id: "que_conocer", texto: "¿Qué necesitas conocer?", tipo: "opciones", opciones: ["Precios de referencia", "Proveedores disponibles", "Alternativas técnicas", "Todo lo anterior"] },
    { id: "objetivo_estudio", texto: "¿Para qué usarás el resultado?", tipo: "opciones", opciones: ["Preparar el presupuesto", "Evaluar un proyecto", "Comparar con el proveedor actual", "Decidir si conviene comprar", "Otro"] },
    { id: "intencion", texto: "¿Tienes intención de comprar de inmediato?", tipo: "opciones", opciones: ["Sí, si los precios son razonables", "No, solo es referencia", "Todavía no lo sé"] },
  ],
  COMPARAR_OFERTAS: [
    { id: "ofertas_recibidas", texto: "¿Cuántas ofertas tienes?", tipo: "opciones", opciones: ["1", "2", "3 o más"] },
    { id: "criterios_comparacion", texto: "¿Qué es lo más importante para elegir?", tipo: "opciones", opciones: ["Precio", "Calidad técnica", "Plazo de entrega", "Garantía y soporte", "Todo por igual"] },
  ],
  PROYECTO: [
    { id: "objetivo", texto: "¿Cuál es el objetivo del proyecto?", tipo: "parrafo", ejemplo: "Ej.: automatizar el despacho de la bodega para reducir errores de picking." },
    { id: "alcance", texto: "¿Qué incluye el proyecto?", tipo: "parrafo", campo: "alcance", ayuda: "Etapas, entregables y lo que no incluye." },
    { id: "responsables", texto: "¿Quién es el responsable del proyecto?", tipo: "texto", ejemplo: "Ej.: Ing. María Pérez, Jefa de Operaciones" },
    { id: "beneficios", texto: "¿Qué beneficios esperan?", tipo: "texto", opcional: true, ejemplo: "Ej.: reducir 30 % el tiempo de despacho" },
    { id: "documentacion", texto: "¿Qué documentación tienes disponible?", tipo: "opciones", opciones: ["Perfil o ficha del proyecto", "Términos de referencia", "Planos o diseños", "Presupuesto referencial", "Ninguna todavía"] },
  ],
  OTRO: [],
};

export type Tema = {
  id: string;
  nombre: string;
  patron: RegExp;
  preguntas: Pregunta[];
  /** Palabras para sugerir la categoría (deben existir en el catálogo de categorías). */
  categoria: string[];
  adjuntos: string;
  recurrente?: boolean;
  proyecto?: boolean;
};

/** Temas reconocidos en lo que escribe el solicitante (preguntas de precisión). */
export const TEMAS: Tema[] = [
  {
    id: "computadoras", nombre: "Equipos de cómputo",
    patron: /(computador|computadora|laptop|monitor(es)?\b|servidor(es)?\b|tablets?\b|teclados?\b|\bmouse\b|discos? (duros?|externos?|s[oó]lidos?)|perif[eé]ricos|port[aá]til|notebook|\bpc\b|desktop|estaci[oó]n(es)? de trabajo|equipos? de c[oó]mputo)/i,
    preguntas: [
      { id: "tipo_equipo", texto: "Para que Compras pueda identificar las alternativas adecuadas, ¿qué tipo de computadoras necesitas?", tipo: "opciones",
        opciones: ["Computadoras de escritorio", "Laptops", "Estaciones de trabajo", "Equipos especializados", "No estoy seguro"] },
      { id: "tipo_usuarios", texto: "¿Para qué tipo de usuarios?", tipo: "opciones",
        opciones: ["Administrativos (correo, ofimática)", "Diseño, ingeniería o datos", "Personal en campo", "Otro"] },
      { id: "especificacion_equipo", texto: "¿Existe alguna especificación técnica?", tipo: "texto", campo: "especificaciones", opcional: true,
        ejemplo: "Ej.: 16 GB RAM, SSD 512 GB, pantalla 14\", Windows 11 Pro" },
      { id: "modelo_referencia", texto: "¿Tienes un modelo de referencia?", tipo: "texto", campo: "marca_referencia", opcional: true },
    ],
    categoria: ["tecnolog", "inform", "comput", "sistemas", "ti"],
    adjuntos: "¿Quieres adjuntar una imagen o la ficha técnica del modelo de referencia?",
  },
  {
    id: "mantenimiento", nombre: "Mantenimiento",
    patron: /(mantenimiento|\breparaci[oó]n|\breparar|\barreglo)/i,
    preguntas: [
      { id: "objeto_mantenimiento", texto: "¿Mantenimiento de qué equipos o instalaciones?", tipo: "texto", ejemplo: "Ej.: 4 equipos de aire acondicionado split de 24.000 BTU" },
      { id: "tipo_mantenimiento", texto: "¿Es preventivo, correctivo o integral?", tipo: "opciones", opciones: ["Preventivo", "Correctivo", "Integral (preventivo y correctivo)", "No estoy seguro"] },
      { id: "frecuencia", texto: "¿Se requiere una intervención puntual o un contrato periódico?", tipo: "opciones", opciones: ["Intervención puntual", "Contrato periódico"] },
      { id: "proveedor_existente", texto: "¿Existe un contrato o proveedor actual?", tipo: "opciones", opciones: ["Sí", "No", "No lo sé"] },
    ],
    categoria: ["manten", "servicio"],
    adjuntos: "Adjunta fotografías del equipo o la instalación, y el informe técnico si lo tienes.",
  },
  {
    id: "impresion", nombre: "Impresión y consumibles", patron: /(impresora|t[oó]ner|\btintas?\b|cartucho)/i, recurrente: true,
    preguntas: [{ id: "modelo_impresora", texto: "¿Qué marca y modelo de impresora tienen?", tipo: "texto", campo: "especificaciones", ejemplo: "Ej.: HP LaserJet Pro M404dn" }],
    categoria: ["tecnolog", "suministro", "oficina"], adjuntos: "Una foto de la etiqueta del equipo ayuda a identificar el modelo.",
  },
  {
    id: "mobiliario", nombre: "Mobiliario", patron: /(silla|(?<!(computadoras?|computador(es)?|equipos?|pc|monitores|monitor|calculadoras?) de )escritorio|(?<!in)mueble|mobiliario|archivador|estanter|\bmesas?\b(?!\s+de\s+(ayuda|servicio|partes))|\bsof[aá]s?\b|lockers?|casilleros?|pizarr[oó]n|pizarras?\b|repisas?)/i,
    preguntas: [
      { id: "medidas", texto: "¿Tienes medidas o un espacio definido?", tipo: "texto", campo: "especificaciones", opcional: true, ejemplo: "Ej.: escritorio de 1,20 x 0,60 m, color gris" },
      { id: "ergonomia", texto: "¿Debe cumplir algún requisito ergonómico o de diseño corporativo?", tipo: "opciones", opciones: ["Sí", "No", "No lo sé"] },
    ],
    categoria: ["mobiliario", "mueble", "oficina"], adjuntos: "Adjunta una foto del espacio o una imagen de referencia.",
  },
  {
    id: "software", nombre: "Software y licencias", patron: /(software|licencia|suscripci[oó]n|aplicaci[oó]n|sistema inform|antivirus|hosting|almacenamiento en la nube|servicios? en la nube|correo corporativo)/i,
    preguntas: [
      { id: "usuarios_licencia", texto: "¿Cuántos usuarios o licencias?", tipo: "numero" },
      { id: "modalidad_licencia", texto: "¿Qué modalidad prefieres?", tipo: "opciones", opciones: ["Suscripción anual", "Licencia perpetua", "No lo sé"] },
    ],
    categoria: ["tecnolog", "software", "sistemas"], adjuntos: "Si tienes una cotización o propuesta del fabricante, adjúntala.",
  },
  {
    id: "limpieza", nombre: "Limpieza", patron: /(limpieza|aseo|desinfecci|papel higi[eé]nico|toallas? de papel|jab[oó]n|detergentes?|cloro\b|trapeadores?|escobas?|lavander[ií]a)/i, recurrente: true,
    preguntas: [
      { id: "superficie", texto: "¿Qué superficie o cuántos ambientes?", tipo: "texto", ejemplo: "Ej.: 3 pisos de oficinas, 800 m²" },
      { id: "horario", texto: "¿En qué horario y frecuencia?", tipo: "texto", ejemplo: "Ej.: lunes a viernes de 7:00 a 15:00" },
    ],
    categoria: ["limpieza", "servicio", "mantenimiento"], adjuntos: "Un plano o fotos de las áreas ayudan a cotizar.",
  },
  {
    id: "seguridad", nombre: "Seguridad y protección", patron: /(vigilancia|guardia|(?<!hojas? de )(?<!fichas? de )seguridad|c[aá]mara|epp|alarmas?\b|control de acceso|cerraduras?|cajas? fuertes?|protecci[oó]n personal|casco|guante|extintor)/i,
    preguntas: [
      { id: "norma", texto: "¿Debe cumplir alguna norma o certificación?", tipo: "texto", opcional: true, ejemplo: "Ej.: EN 374, certificado INEN" },
    ],
    categoria: ["seguridad", "epp", "suministro"], adjuntos: "Adjunta la ficha técnica o una foto del elemento actual.",
  },
  {
    id: "capacitacion", nombre: "Capacitación", patron: /(capacitaci[oó]n|\bcursos?\b|\btaller(es)?\b|formaci[oó]n|entrenamiento)/i,
    preguntas: [
      { id: "participantes", texto: "¿Cuántos participantes?", tipo: "numero" },
      { id: "modalidad", texto: "¿Modalidad?", tipo: "opciones", opciones: ["Presencial", "Virtual", "Mixta"] },
    ],
    categoria: ["capacit", "servicio", "talento"], adjuntos: "Si tienes el temario deseado, adjúntalo.",
  },
  {
    id: "obra", nombre: "Obra o adecuación", patron: /(\bobras?\b|construcci[oó]n|remodelaci[oó]n|adecuaci[oó]n|instalaci[oó]n el[eé]ctrica|ampliaci[oó]n|pintura (de|para) (oficinas|paredes|fachadas?|bodegas?)|impermeabilizaci[oó]n|divisiones? de oficina|cielo raso|gypsum|cerramientos?)/i, proyecto: true,
    preguntas: [
      { id: "planos", texto: "¿Existen planos o diseños aprobados?", tipo: "opciones", opciones: ["Sí", "No", "En elaboración"] },
      { id: "permisos", texto: "¿Requiere permisos municipales u otros?", tipo: "opciones", opciones: ["Sí", "No", "No lo sé"] },
    ],
    categoria: ["obra", "infraestructura", "construc", "mantenimiento"], adjuntos: "Adjunta planos, fotos del sitio y términos de referencia.",
  },
  {
    id: "vehiculos", nombre: "Vehículos y transporte", patron: /(veh[ií]culo|camioneta|cami[oó]n|transporte|flota|movilizaci|llantas?\b|neum[aá]ticos?|combustibles?\b|gasolina|peajes?\b|motocicletas?|\bmotos?\b)/i,
    preguntas: [
      { id: "modalidad_vehiculo", texto: "¿Compra, alquiler o servicio de transporte?", tipo: "opciones", opciones: ["Compra", "Alquiler", "Servicio de transporte"] },
    ],
    categoria: ["vehic", "transporte", "flota"], adjuntos: "Adjunta la ficha técnica del vehículo de referencia si la tienes.",
  },
  {
    id: "utiles", nombre: "Útiles y suministros de oficina",
    patron: /((?<!toallas? de )(?<!reciclaje de )papel(?! higi[eé]nico)|resmas?\b|esferos?\b|bol[ií]grafos?|l[aá]pi(z|ces)|carpetas?\b|grapadora|[uú]tiles de oficina|suministros de oficina|cuadernos?\b)/i, recurrente: true,
    preguntas: [
      { id: "lista_productos", texto: "¿Tienes la lista de productos con sus cantidades?", tipo: "opciones", opciones: ["Sí, la adjunto en la etapa 6", "Son pocos: los detallo en la cantidad"] },
    ],
    categoria: ["suministro", "oficina"], adjuntos: "Adjunta la lista de productos y cantidades.",
  },
  {
    id: "eventos", nombre: "Eventos y alimentación",
    patron: /(eventos?\b|catering|coffee break|refrigerios?|banquete|almuerzo de trabajo|sal[oó]n de (eventos|reuniones)|convenci[oó]n(es)?\b|aniversario)/i,
    preguntas: [
      { id: "fecha_evento", texto: "¿Cuándo es el evento?", tipo: "fecha" },
      { id: "asistentes_evento", texto: "¿Cuántos asistentes esperas?", tipo: "numero" },
    ],
    categoria: ["servicios generales", "servicio"], adjuntos: "Adjunta la agenda del evento y la lista de asistentes.",
  },
  {
    id: "consultoria", nombre: "Consultoría y estudios",
    patron: /(consultor[ií]a|consultor\b|asesor[ií]a\b|auditor[ií]a externa|estudio t[eé]cnico|diagn[oó]stico organizacional|levantamiento de procesos)/i,
    preguntas: [
      { id: "entregables_consultoria", texto: "¿Qué entregables esperas de la consultoría?", tipo: "texto", ejemplo: "Ej.: diagnóstico, plan de mejora e informe final" },
    ],
    categoria: ["consult", "estudio"], adjuntos: "Adjunta los términos de referencia si los tienes.",
  },
  {
    id: "climatizacion", nombre: "Climatización y ventilación",
    patron: /(aire acondicionado|aires acondicionados|climatizaci[oó]n|\bsplit\b|\bhvac\b|ventiladores?\b|calefacci[oó]n|extractor(es)? de aire)/i,
    preguntas: [
      { id: "ambiente_clima", texto: "¿Qué ambiente se debe climatizar y de qué tamaño?", tipo: "texto", ejemplo: "Ej.: sala de reuniones de 30 m² con 12 personas" },
      { id: "equipo_existente_clima", texto: "¿Ya existe un equipo instalado?", tipo: "opciones", opciones: ["Sí, se reemplaza", "No, es instalación nueva", "No lo sé"] },
    ],
    categoria: ["climat", "manten", "equipo"], adjuntos: "Adjunta fotos del ambiente y de la placa del equipo actual, si existe.",
  },
  {
    id: "telefonia", nombre: "Telefonía móvil",
    patron: /(celular(es)?|tel[eé]fonos? m[oó]vil(es)?|smartphones?|planes? (de datos|m[oó]vil(es)?|celular(es)?)|l[ií]neas? m[oó]vil(es)?|telefon[ií]a|centrales? telef[oó]nicas?)/i,
    preguntas: [
      { id: "lineas_telefonia", texto: "¿Cuántas líneas o equipos?", tipo: "numero" },
      { id: "con_equipo", texto: "¿Se requieren equipos, plan de servicio o ambos?", tipo: "opciones", opciones: ["Solo equipos", "Solo plan de servicio", "Equipos y plan"] },
    ],
    categoria: ["telecom", "tecnolog", "comunic"], adjuntos: "Adjunta la lista de usuarios y el consumo actual si lo tienes.",
  },
  {
    id: "redes", nombre: "Redes e internet",
    patron: /(redes? (de datos|inal[aá]mbricas?|lan)|wi-?fi|\bswitch(es)?\b|\brouters?\b|cableado estructurado|access points?|puntos? de acceso|internet|enlaces? de datos|firewall)/i,
    preguntas: [
      { id: "puntos_red", texto: "¿Cuántos puntos de red o usuarios debe cubrir?", tipo: "numero" },
      { id: "sitio_red", texto: "¿Existe un levantamiento o plano del sitio?", tipo: "opciones", opciones: ["Sí", "No", "En elaboración"] },
    ],
    categoria: ["tecnolog", "telecom", "sistemas"], adjuntos: "Adjunta el plano del sitio y los requisitos del área de Sistemas / TI.",
  },
  {
    id: "uniformes", nombre: "Uniformes y ropa de trabajo",
    patron: /(uniformes?\b|ropa de trabajo|dotaci[oó]n|camisetas?|camisas? (corporativas?|de trabajo)|overoles?|chalecos?|calzado|botas? de trabajo|mandiles?)/i,
    preguntas: [
      { id: "personas_uniforme", texto: "¿Para cuántas personas y cuántas mudas por persona?", tipo: "texto", ejemplo: "Ej.: 40 personas, 3 mudas cada una" },
      { id: "logo", texto: "¿Llevan logotipo o bordado de la empresa?", tipo: "opciones", opciones: ["Sí, bordado", "Sí, estampado", "No"] },
    ],
    categoria: ["uniform", "textil", "suministro", "talento"], adjuntos: "Adjunta la lista de tallas por persona y el logotipo en buena calidad.",
  },
  {
    id: "cafeteria", nombre: "Cafetería y agua",
    patron: /(caf[eé](?![a-záéíóúñ])|cafeter[ií]a|agua (embotellada|purificada|para consumo)|botellones?|az[uú]car|insumos de cocina|vasos desechables|snacks?)/i, recurrente: true,
    preguntas: [
      { id: "personas_cafeteria", texto: "¿Para cuántas personas al día?", tipo: "numero" },
    ],
    categoria: ["servicios generales", "suministro", "cafeter"], adjuntos: "Adjunta el consumo de los últimos meses si lo tienes.",
  },
  {
    id: "viajes", nombre: "Viajes y hospedaje",
    patron: /(pasajes?\b|boletos? a[eé]reos?|vuelos?\b|hospedaje|hoteles?\b|viajes? (de trabajo|de negocios|corporativos?)|vi[aá]ticos)/i,
    preguntas: [
      { id: "ruta_viaje", texto: "¿Origen, destino y fechas del viaje?", tipo: "texto", ejemplo: "Ej.: Guayaquil – Quito, ida 10/03 y regreso 12/03" },
      { id: "viajeros", texto: "¿Cuántas personas viajan?", tipo: "numero" },
    ],
    categoria: ["viaje", "servicios generales"], adjuntos: "Adjunta la agenda o invitación del viaje.",
  },
  {
    id: "mensajeria", nombre: "Mensajería, envíos y mudanzas",
    patron: /(courier|mensajer[ií]a|env[ií]os? de (paquetes|documentos|mercader[ií]a)|mudanzas?|encomiendas?|traslado de (bienes|mobiliario|archivo))/i,
    preguntas: [
      { id: "origen_destino", texto: "¿Desde dónde y hacia dónde?", tipo: "texto", ejemplo: "Ej.: de la oficina matriz a las 5 sucursales de la costa" },
    ],
    categoria: ["logist", "servicios generales", "transporte"], adjuntos: "Adjunta la lista de envíos o el inventario a trasladar.",
  },
  {
    id: "publicidad", nombre: "Publicidad e imprenta",
    patron: /(publicidad|publicitari[oa]s?|material (pop|promocional)|regalos? corporativos?|trofeos?|placas? de reconocimiento|imprenta|volantes?\b|banners?\b|roll ?ups?|tarjetas de presentaci[oó]n|art[ií]culos promocionales|merchandising|se[nñ]al[eé]tica|letreros?)/i,
    preguntas: [
      { id: "arte", texto: "¿El diseño o arte ya está listo?", tipo: "opciones", opciones: ["Sí, lo adjunto", "No, el proveedor debe diseñarlo", "Lo hará el área de Marketing"] },
    ],
    categoria: ["marketing", "publicidad", "imprenta"], adjuntos: "Adjunta el arte final o el manual de marca.",
  },
  {
    id: "herramientas", nombre: "Herramientas y equipos menores",
    patron: /(herramientas? (el[eé]ctricas?|manuales?|de trabajo)|taladros?|amoladoras?|destornilladores?|llaves? (de boca|de tubo|mixtas)|escaleras?\b|carretillas?|hidrolavadoras?)/i,
    preguntas: [
      { id: "uso_herramienta", texto: "¿Para qué trabajos se usarán y con qué frecuencia?", tipo: "texto", ejemplo: "Ej.: trabajos diarios del equipo de mantenimiento en planta" },
    ],
    categoria: ["herramient", "ferreter", "manten", "suministro"], adjuntos: "Adjunta una foto o ficha de la herramienta actual si existe.",
  },
  {
    id: "electricidad", nombre: "Iluminación y energía",
    patron: /(luminarias?|iluminaci[oó]n|focos?\b|l[aá]mparas?|generador(es)? el[eé]ctricos?|\bups\b|reguladores? de voltaje|tableros? el[eé]ctricos?|paneles? solares?)/i,
    preguntas: [
      { id: "potencia", texto: "¿Conoces la potencia o capacidad requerida?", tipo: "texto", opcional: true, ejemplo: "Ej.: 18 W por luminaria; UPS de 3 kVA" },
    ],
    categoria: ["electric", "manten", "infraestructura"], adjuntos: "Adjunta fotos o el plano eléctrico si lo tienes.",
  },
  {
    id: "seguros", nombre: "Seguros",
    patron: /(p[oó]lizas?|aseguradoras?|seguros? (de vida|m[eé]dicos?|de salud|vehicular(es)?|de veh[ií]culos|contra|de incendio|de responsabilidad|generales|de bienes))/i,
    preguntas: [
      { id: "bienes_asegurados", texto: "¿Qué bienes o personas se deben asegurar?", tipo: "texto", ejemplo: "Ej.: 12 vehículos de la flota; 150 colaboradores" },
    ],
    categoria: ["seguro", "finanz"], adjuntos: "Adjunta la póliza vigente y el detalle de los bienes o personas a asegurar.",
  },
  {
    id: "salud", nombre: "Salud ocupacional",
    patron: /(botiquines?|dispensario m[eé]dico|vacunas?\b|vacunaci[oó]n|ex[aá]menes? m[eé]dicos|medicamentos|primeros auxilios|salud ocupacional|insumos m[eé]dicos|chequeos? m[eé]dicos)/i,
    preguntas: [
      { id: "personas_salud", texto: "¿Para cuántas personas o sedes?", tipo: "texto", ejemplo: "Ej.: 150 colaboradores en 3 sedes" },
    ],
    categoria: ["salud", "talento", "seguridad"], adjuntos: "Adjunta el requisito del médico ocupacional o la lista de exámenes.",
  },
  {
    id: "plagas", nombre: "Control de plagas",
    patron: /(fumigaci[oó]n|fumigar|control de plagas|desratizaci[oó]n|plagas?\b|roedores|termitas)/i, recurrente: true,
    preguntas: [
      { id: "superficie_plagas", texto: "¿Qué superficie y qué tipo de plaga?", tipo: "texto", ejemplo: "Ej.: bodega de 600 m², roedores e insectos rastreros" },
    ],
    categoria: ["servicios generales", "limpieza", "manten"], adjuntos: "Adjunta el plano o fotos de las áreas y el último certificado de fumigación.",
  },
  {
    id: "audiovisual", nombre: "Equipos audiovisuales",
    patron: /(televisor(es)?|pantallas? (led|smart|interactivas?)|videoconferencias?|equipos? audiovisual(es)?|sistemas? de proyecci[oó]n)/i,
    preguntas: [
      { id: "sala_audiovisual", texto: "¿En qué sala y para cuántas personas?", tipo: "texto", ejemplo: "Ej.: sala de directorio para 14 personas" },
    ],
    categoria: ["tecnolog", "equipo"], adjuntos: "Adjunta fotos y medidas de la sala.",
  },
  // Familias adicionales de bienes y servicios indirectos (ordenadas según la clasificación UNSPSC)
  {
    id: "embalaje", nombre: "Embalaje y materiales de bodega",
    patron: /(cajas? de cart[oó]n|cart[oó]n corrugado|stretch ?film|film (estirable|stretch)|\bpal(l)?ets?\b|cintas? de embalaje|materia(l|les) de embalaje|zunchos?|etiquetas? adhesivas|pl[aá]stico de burbujas|fundas? pl[aá]sticas)/i, recurrente: true,
    preguntas: [
      { id: "uso_embalaje", texto: "¿Para qué se usará el embalaje?", tipo: "opciones", opciones: ["Despacho a clientes", "Almacenamiento en bodega", "Mudanza o traslado interno"] },
    ],
    categoria: ["suministro", "logist", "bodega"], adjuntos: "Adjunta las medidas de lo que se va a embalar o una foto del embalaje actual.",
  },
  {
    id: "quimicos", nombre: "Insumos industriales y químicos",
    patron: /(lubricantes?|aceites? (industriales?|hidr[aá]ulicos?|de motor|dieléctricos?)|grasas? industriales?|solventes?|qu[ií]micos? (industriales?|para)|productos? qu[ií]micos?|gases? industriales?|ox[ií]geno industrial|cilindros? de gas|di[oó]xido de carbono|nitr[oó]geno)/i, recurrente: true,
    preguntas: [
      { id: "manejo_quimico", texto: "¿Se necesita la hoja de seguridad (MSDS) del producto?", tipo: "opciones", opciones: ["Sí, es obligatoria", "No lo sé"] },
    ],
    categoria: ["suministro", "industrial", "mantenimiento"], adjuntos: "Adjunta la ficha técnica o la etiqueta del producto que se usa hoy.",
  },
  {
    id: "alimentacion", nombre: "Alimentación del personal",
    patron: /(servicio de (alimentaci[oó]n|comedor)|comedor (del|para el) personal|almuerzos? (para|del) (el )?personal|v[ií]veres|canastas? navide[nñ]as|alimentos? (para|del) (el )?personal|men[uú] diario)/i,
    preguntas: [
      { id: "comensales", texto: "¿Para cuántas personas al día?", tipo: "numero" },
    ],
    categoria: ["servicios generales", "alimenta"], adjuntos: "Adjunta el número de personas por turno y sede.",
  },
  {
    id: "legal", nombre: "Servicios legales y notariales",
    patron: /(abogad[oa]s?|servicios? legal(es)?|estudio jur[ií]dico|notar[ií]as?|notariales?|tr[aá]mites? legales|patrocinio (legal|judicial)|registro de marcas?|propiedad intelectual|peritajes?|aval[uú]os?)/i,
    preguntas: [
      { id: "materia_legal", texto: "¿De qué materia es el asunto?", tipo: "opciones", opciones: ["Laboral", "Tributaria", "Societaria", "Contratos", "Otra"] },
    ],
    categoria: ["consultor", "servicios profesionales", "legal"], adjuntos: "Adjunta los documentos del caso (contrato, notificación o resolución).",
  },
  {
    id: "rrhh", nombre: "Selección y personal temporal",
    patron: /(selecci[oó]n de personal|reclutamiento|head ?hunting|personal temporal|tercerizaci[oó]n de personal|outsourcing de personal|pruebas psicom[eé]tricas|evaluaci[oó]n(es)? psicol[oó]gicas?|bienestar (laboral|del personal)|clima laboral)/i,
    preguntas: [
      { id: "vacantes", texto: "¿Cuántas personas o vacantes?", tipo: "numero" },
    ],
    categoria: ["servicios profesionales", "consultor", "recursos humanos"], adjuntos: "Adjunta el perfil del cargo o la descripción de funciones.",
  },
  {
    id: "marketing", nombre: "Marketing digital y medios",
    patron: /(marketing digital|redes sociales|community manager|pauta digital|dise[nñ]o gr[aá]fico|p[aá]gina web|sitio web|posicionamiento (web|seo)|\bseo\b|producci[oó]n (de videos?|audiovisual)|fotograf[ií]a (profesional|de productos?))/i,
    preguntas: [
      { id: "objetivo_campana", texto: "¿Qué se busca lograr?", tipo: "opciones", opciones: ["Dar a conocer un producto o servicio", "Atraer clientes nuevos", "Comunicación interna", "Mejorar la imagen de la empresa"] },
    ],
    categoria: ["publicidad", "marketing", "servicios profesionales"], adjuntos: "Adjunta el manual de marca y ejemplos de referencia.",
  },
  {
    id: "jardineria", nombre: "Jardinería y áreas verdes",
    patron: /(jardiner[ií]a|jard[ií]n(es)?\b|[aá]reas? verdes|\bpoda\b|c[eé]sped|paisajismo|plantas? ornamentales)/i, recurrente: true,
    preguntas: [
      { id: "superficie_jardin", texto: "¿Qué superficie aproximada tienen las áreas verdes?", tipo: "opciones", opciones: ["Menos de 200 m²", "Entre 200 y 1.000 m²", "Más de 1.000 m²", "No lo sé"] },
    ],
    categoria: ["servicios generales", "mantenimiento"], adjuntos: "Adjunta fotos o un plano de las áreas verdes.",
  },
  {
    id: "inmuebles", nombre: "Arriendo de inmuebles",
    patron: /((arriendo|alquiler|arrendamiento) de (oficinas?|bodegas?|locales?|inmuebles?|parqueaderos?|galp[oó]n|galpones)|coworking|parqueaderos? (para|del) (el )?personal|al[ií]cuotas?)/i,
    preguntas: [
      { id: "zona_inmueble", texto: "¿En qué ciudad y sector se necesita?", tipo: "texto", ejemplo: "Ej.: Guayaquil, norte, cerca de la Av. Francisco de Orellana" },
    ],
    categoria: ["arriendo", "servicios generales", "inmueble"], adjuntos: "Adjunta los requisitos del espacio (metros, accesos, parqueos).",
  },
  {
    id: "maquinaria", nombre: "Maquinaria y equipos industriales",
    patron: /(maquinaria|montacargas|apiladores?\b|compresor(es)? (de aire|industriales?)|transpaletas?|gr[uú]as? (horquilla|industriales?)|equipos? (industriales|de producci[oó]n|pesados?)|soldadoras?|calderos?\b|calderas?\b)/i,
    preguntas: [
      { id: "uso_maquinaria", texto: "¿Para qué proceso o trabajo se usará?", tipo: "texto", ejemplo: "Ej.: mover pallets de hasta 1.500 kg en la bodega central" },
    ],
    categoria: ["equipo", "industrial", "mantenimiento"], adjuntos: "Adjunta la ficha del equipo actual o fotos del lugar de trabajo.",
  },
  {
    id: "electrodomesticos", nombre: "Electrodomésticos y equipos de cocina",
    patron: /(electrodom[eé]sticos?|refrigeradoras?|refrigeradores?\b|neveras?\b|microondas|cafeteras?\b|dispensador(es)? de agua|cocinas? (de inducci[oó]n|industriales?)|hornos?\b|licuadoras?|congelador(es)?)/i,
    preguntas: [
      { id: "uso_cocina", texto: "¿Dónde y para cuántas personas se usará?", tipo: "texto", ejemplo: "Ej.: comedor del personal, 40 personas por turno" },
    ],
    categoria: ["equipo", "servicios generales"], adjuntos: "Adjunta fotos y medidas del espacio donde irá.",
  },
  {
    id: "documental", nombre: "Gestión documental y archivo",
    patron: /(custodia de (archivos?|documentos)|digitalizaci[oó]n de (documentos|archivos?)|gesti[oó]n documental|destrucci[oó]n (de documentos|segura)|archivo (f[ií]sico|pasivo)|escaneo de documentos)/i,
    preguntas: [
      { id: "volumen_archivo", texto: "¿Cuánto archivo es aproximadamente?", tipo: "opciones", opciones: ["Hasta 100 cajas", "Entre 100 y 1.000 cajas", "Más de 1.000 cajas", "No lo sé"] },
    ],
    categoria: ["servicios generales", "logist"], adjuntos: "Adjunta el inventario o una foto del archivo actual.",
  },
  {
    id: "residuos", nombre: "Gestión de residuos y reciclaje",
    patron: /(gesti[oó]n de (residuos|desechos)|residuos (peligrosos|s[oó]lidos|electr[oó]nicos|reciclables)|desechos (peligrosos|electr[oó]nicos)|reciclaje|chatarra|gestor ambiental)/i, recurrente: true,
    preguntas: [
      { id: "tipo_residuo", texto: "¿Qué tipo de residuos?", tipo: "opciones", opciones: ["Comunes", "Reciclables", "Peligrosos", "Electrónicos", "No lo sé"] },
    ],
    categoria: ["servicios generales", "ambiental"], adjuntos: "Adjunta el registro de residuos generados o fotos.",
  },
  {
    id: "calibracion", nombre: "Calibración, certificaciones y ensayos",
    patron: /(calibraci[oó]n|certificaci[oó]n (iso|de equipos|de calidad|ambiental)|ensayos? de laboratorio|an[aá]lisis de laboratorio|inspecci[oó]n t[eé]cnica|auditor[ií]a de certificaci[oó]n|medici[oó]n(es)? ambientales|monitoreo ambiental)/i,
    preguntas: [
      { id: "norma_certificacion", texto: "¿Bajo qué norma o requisito?", tipo: "texto", ejemplo: "Ej.: ISO 9001:2015, requisito del cliente o de la autoridad ambiental" },
    ],
    categoria: ["servicios profesionales", "consultor", "calidad"], adjuntos: "Adjunta la lista de equipos o el requisito de la norma.",
  },
];
/** Ejemplos de buenas descripciones (se muestran como ayuda). */
export const EJEMPLOS: Record<NecesidadTipo, { mal: string; bien: string }> = {
  PRODUCTO: { mal: "Necesitamos computadoras.", bien: "Necesitamos 10 laptops para los asesores comerciales que trabajan en campo. Los equipos actuales tienen más de 6 años y se bloquean al usar el sistema de pedidos. Deben tener 16 GB de RAM y batería de al menos 8 horas." },
  SERVICIO: { mal: "Contratar mantenimiento.", bien: "Mantenimiento preventivo trimestral de 4 equipos de aire acondicionado de la oficina matriz durante 12 meses, con informe técnico por visita." },
  RENOVACION: { mal: "Renovar limpieza.", bien: "Renovar por 12 meses el servicio de limpieza de la oficina matriz con el proveedor actual, que vence el 31/01. Mismas condiciones, pero agregar el piso 4." },
  ESTUDIO_MERCADO: { mal: "Precios de cámaras.", bien: "Conocer precios y proveedores de sistemas de videovigilancia para 2 bodegas, para preparar el presupuesto del próximo año. No hay intención de compra inmediata." },
  COMPARAR_OFERTAS: { mal: "Comparar ofertas.", bien: "Tenemos 3 propuestas de capacitación en Excel avanzado para 25 personas; necesitamos compararlas en precio, contenido y modalidad." },
  PROYECTO: { mal: "Proyecto de bodega.", bien: "Implementar un sistema de estanterías y lectores de código de barras en la bodega central para reducir errores de despacho. Incluye diseño, suministro e instalación." },
  OTRO: { mal: "Necesito algo para el área.", bien: "Describe qué necesitas, para qué lo usarás y qué problema resuelve. Compras te ayudará a darle forma." },
};

export const OPCIONES_PLANIFICACION = [["SI", "Sí"], ["NO", "No"], ["NO_SEGURO", "No estoy seguro"]] as const;
export const OPCIONES_VALOR = [
  ["CONOCIDO", "Sí, conozco el valor"], ["REFERENCIAL", "Tengo un valor referencial"],
  ["DESCONOCIDO", "No conozco el costo de mercado"], ["EVALUACION", "Es un proyecto que requiere evaluación económica"],
] as const;
export const OPCIONES_DISPONIBILIDAD = [["CONFIRMADA", "Sí"], ["NO", "No"], ["PENDIENTE", "Pendiente de validación"], ["NO_EVALUADA", "Todavía no se ha evaluado"]] as const;

export const APOYOS = [
  ["PROVEEDORES", "Identificar proveedores potenciales"], ["ESTUDIO_MERCADO", "Realizar un estudio de mercado"],
  ["COTIZACIONES", "Obtener cotizaciones"], ["COMPARAR_PROPUESTAS", "Comparar propuestas recibidas"],
  ["NEGOCIAR", "Negociar condiciones comerciales"], ["RENOVACION", "Gestionar la renovación de un contrato"],
  ["LICITACION", "Gestionar un proceso de licitación"], ["SEGUIMIENTO", "Dar seguimiento a una compra existente"],
  ["ASESORIA", "Recibir asesoramiento sobre cómo estructurar el requerimiento"],
] as const;
export const NOMBRE_APOYO = Object.fromEntries(APOYOS) as Record<string, string>;

export const TIPOS_DOCUMENTO = [
  ["FOTOGRAFIA", "Fotografía"], ["FICHA_TECNICA", "Ficha técnica"], ["COTIZACION_REFERENCIA", "Cotización de referencia"],
  ["TERMINOS_REFERENCIA", "Términos de referencia"], ["CONTRATO_ANTERIOR", "Contrato anterior"], ["RESPALDO_MONTO", "Respaldo del monto"], ["APROBACION_GERENCIA", "Aprobación de la gerencia"], ["OTRO", "Otro documento"],
] as const;
export const NOMBRE_TIPO_DOCUMENTO = Object.fromEntries(TIPOS_DOCUMENTO) as Record<string, string>;

export const NOMBRE_PENDIENTE: Record<string, string> = {
  ESPECIFICACIONES: "Especificaciones técnicas", CRITERIOS_ACEPTACION: "Criterios de aceptación", LUGAR_ENTREGA: "Lugar de entrega",
  CANTIDAD: "Cantidad", VALOR: "Valor estimado", PROVEEDOR: "Proveedor", FECHA_VENCIMIENTO: "Fecha de vencimiento del contrato", ALCANCE: "Alcance",
};

export const MENSAJES_PRESUPUESTO = {
  sinCosto: "Si todavía no conoces el costo de mercado, puedes continuar. Compras podrá ayudarte a obtener referencias económicas.",
  planificacion: "Que una necesidad esté contemplada en la planificación anual no significa que cuente automáticamente con presupuesto aprobado y disponible.",
  autorizacion: "El registro de una solicitud no representa autorización para contratar.",
};

export const EMPRESA = "Grupo Consenso";
export const UMBRAL_LICITACION = 50000;

/** Criterios de aceptación frecuentes: el solicitante los elige con un clic y puede editarlos. */
export const CRITERIOS_RAPIDOS: Record<NecesidadTipo, string[]> = {
  PRODUCTO: ["Productos nuevos, en empaque original sellado", "Cantidad completa según lo solicitado", "Funcionando y con la configuración solicitada", "Con factura y certificado de garantía", "Revisión y conformidad del área solicitante"],
  SERVICIO: ["Servicio ejecutado según el alcance acordado", "Informe técnico firmado por el proveedor", "Acta de conformidad firmada por el área", "Sin daños ni pendientes en las instalaciones", "Con factura"],
  RENOVACION: ["Cumplimiento de los niveles de servicio del contrato", "Informe mensual de actividades", "Acta de conformidad firmada por el área", "Con factura"],
  ESTUDIO_MERCADO: ["Informe con al menos 3 proveedores y precios referenciales", "Precios con fecha, plazo de entrega y condiciones comerciales"],
  COMPARAR_OFERTAS: ["Cuadro comparativo con precio, plazo y garantía", "Recomendación justificada de la mejor oferta"],
  PROYECTO: ["Entregables aprobados por el responsable del proyecto", "Acta de entrega-recepción por etapa", "Pruebas de funcionamiento satisfactorias", "Con factura y garantía"],
  OTRO: ["Revisión y conformidad del área solicitante", "Con factura", "Cantidad completa según lo solicitado"],
};

/** Unidades de medida sugeridas para los ítems. */
export const UNIDADES = ["UND", "CAJA", "PAQUETE", "RESMA", "JUEGO", "PAR", "KIT", "GALÓN", "LITRO", "KG", "METRO", "M2", "SERV", "MES"];

/** Urgencia: qué ocurrió (etiqueta, frase con la que se arma la justificación). */
export const HECHOS_URGENCIA = [
  ["FALLA_EQUIPO", "Falla de un equipo", "falló un equipo crítico"],
  ["DANO_INSTALACION", "Daño en instalaciones", "se produjo un daño en las instalaciones"],
  ["RIESGO_PERSONAS", "Riesgo para personas", "se identificó un riesgo para la seguridad de las personas"],
  ["AUTORIDAD", "Notificación de una autoridad", "se recibió una notificación de una autoridad con plazo inmediato"],
  ["DESABASTECIMIENTO", "Se agotó un insumo crítico", "se agotó un insumo crítico para la operación"],
  ["EMERGENCIA", "Emergencia o siniestro", "ocurrió una emergencia o siniestro"],
  ["OTRO", "Otro hecho imprevisto", "ocurrió un hecho imprevisto"],
] as const;
export const RESPALDOS_URGENCIA = ["Informe técnico", "Fotografías", "Notificación oficial", "Correo o reporte del área"] as const;
/** Urgencia: qué pasa si no llega a tiempo. */
export const EFECTOS_URGENCIA = [
  ["OPERACION", "Se detiene la operación", "se detiene la operación"],
  ["PERSONAS", "Riesgo para personas", "se mantiene un riesgo para la seguridad de las personas"],
  ["SANCION", "Multa o sanción", "la empresa puede recibir una multa o sanción"],
  ["VENTAS", "Pérdida de ventas o clientes", "se pierden ventas o clientes"],
  ["CONTRATO", "Incumplimiento de contrato", "se incumple un contrato o compromiso"],
  ["DANO_MAYOR", "Daño mayor a equipos", "el daño a equipos o instalaciones aumenta"],
] as const;
/** Aprobación de la urgencia por la alta gerencia. */
export const APROBACION_URGENCIA = [
  ["GERENCIA_GENERAL", "Sí, de la Gerencia General"],
  ["GERENCIA_FINANCIERA", "Sí, de la Gerencia Financiera"],
  ["EN_TRAMITE", "La estoy gestionando"],
] as const;
export const MENSAJE_APROBACION_URGENCIA =
  "Una compra urgente debe contar con la aprobación de la Gerencia General o de la Gerencia Financiera. Adjunta el correo o documento de aprobación en la etapa 6.";

/**
 * Frases rápidas ("muletillas") para completar cada campo con un clic. Son frases genéricas que el solicitante
 * elige y puede editar: el asistente no inventa datos de su necesidad.
 */
export const MULETILLAS = {
  titulo: {
    PRODUCTO: ["Laptops", "Computadoras de escritorio", "Tóner para impresoras", "Sillas de oficina", "Útiles de oficina", "Equipos de protección personal"],
    SERVICIO: ["Mantenimiento de aires acondicionados", "Limpieza de oficinas", "Servicio de seguridad", "Capacitación del personal", "Transporte de personal", "Reparación de equipos"],
    RENOVACION: ["Servicio de limpieza", "Servicio de seguridad", "Licencias de software", "Mantenimiento preventivo", "Arriendo de equipos"],
    ESTUDIO_MERCADO: ["Precios de equipos de cómputo", "Proveedores de mantenimiento", "Alternativas de software", "Precios de mobiliario"],
    COMPARAR_OFERTAS: ["Ofertas de mantenimiento", "Cotizaciones de equipos", "Propuestas de capacitación"],
    PROYECTO: ["Remodelación de oficinas", "Implementación de un sistema", "Equipamiento de bodega", "Ampliación de instalaciones"],
    OTRO: ["Compra de", "Contratación de"],
  },
  problema: [
    "Los equipos actuales están dañados o son obsoletos",
    "Se agotó el stock y se usa todos los días",
    "Ingresó personal nuevo que no tiene lo necesario",
    "Lo exige una norma, auditoría o autoridad",
    "El contrato o servicio actual está por vencer",
    "Se necesita para mejorar la productividad del área",
    "Sin esto se retrasa la atención a los clientes",
  ],
  uso: ["Trabajo diario del área", "Atención a clientes", "Operación de planta o bodega", "Uso administrativo", "Un proyecto específico"],
  usuarios: ["Personal administrativo", "Asesores comerciales", "Operarios de planta", "Personal de bodega", "Toda la oficina"],
  caracteristicas: {
    PRODUCTO: ["Nuevo, no reacondicionado", "Garantía mínima de 1 año", "Soporte técnico local", "Compatible con lo que ya usamos", "Incluye instalación y entrega"],
    SERVICIO: ["Personal técnico certificado", "Incluye materiales e insumos", "Atención en menos de 24 horas", "Informe de cada visita", "Horario de lunes a viernes"],
    RENOVACION: ["Mismas condiciones del contrato actual", "Mejorar los tiempos de respuesta", "Incluye materiales e insumos", "Informe mensual de actividades"],
    PROYECTO: ["Incluye diseño y ejecución", "Cronograma por etapas", "Garantía de la obra o implementación", "Capacitación al personal al finalizar"],
    ESTUDIO_MERCADO: ["Al menos 3 proveedores", "Precios con impuestos", "Plazos de entrega"],
    COMPARAR_OFERTAS: [],
    OTRO: ["Garantía mínima de 1 año", "Entrega en nuestras instalaciones"],
  },
  ubicacion: ["Oficina matriz", "Bodega central", "Planta", "Sucursal"],
  cantidades: ["1", "2", "5", "10", "20", "50"],
} as const;
