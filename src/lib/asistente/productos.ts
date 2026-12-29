/*
 * Productos y servicios frecuentes de compras corporativas indirectas (sin IA).
 *
 * Sirve para reconocer la palabra que el solicitante está escribiendo
 * («mesas», «mes», «toner»…) y proponerle opciones más precisas de llenado
 * («Mesas de reunión», «Mesas de trabajo»…). Las opciones son nombres
 * genéricos: no incluyen marcas, modelos, proveedores ni precios.
 *
 * Cada entrada pertenece a un tema de TEMAS (catalogo.ts): al elegir una
 * opción, el asistente reconoce el tema y adapta las preguntas siguientes.
 */
export type Producto = {
  /** Palabras que lo identifican, en singular y sin tildes (se reconocen también por el inicio). */
  claves: string[];
  /** Nombre corto (se ofrece mientras se escribe). */
  nombre: string;
  /** Opciones más precisas para el título. */
  variantes: string[];
  /** Tema de TEMAS al que pertenece. */
  tema: string;
};

export const PRODUCTOS: Producto[] = [
  // Mobiliario
  { claves: ["mesa"], nombre: "Mesas", tema: "mobiliario",
    variantes: ["Mesas de reunión", "Mesas de trabajo", "Mesas plegables", "Mesas de comedor", "Mesas auxiliares", "Mesas para aula"] },
  { claves: ["silla", "asiento"], nombre: "Sillas", tema: "mobiliario",
    variantes: ["Sillas de oficina operativas", "Sillas ejecutivas", "Sillas de espera", "Sillas para sala de reuniones", "Sillas apilables", "Sillas ergonómicas"] },
  { claves: ["escritorio"], nombre: "Escritorios", tema: "mobiliario",
    variantes: ["Escritorios operativos", "Escritorios ejecutivos", "Escritorios en L", "Escritorios con altura regulable", "Escritorios modulares"] },
  { claves: ["archivador"], nombre: "Archivadores", tema: "mobiliario",
    variantes: ["Archivadores metálicos de 4 gavetas", "Archivadores aéreos (muebles)", "Archivadores móviles con llave"] },
  { claves: ["estanteria", "estante", "repisa", "percha"], nombre: "Estanterías", tema: "mobiliario",
    variantes: ["Estanterías metálicas para bodega", "Estanterías para oficina (mueble)", "Estanterías para archivo"] },
  { claves: ["mueble", "mobiliario", "sofa", "locker", "casillero", "pizarra", "pizarron"], nombre: "Mobiliario de oficina", tema: "mobiliario",
    variantes: ["Mobiliario para puestos de trabajo", "Muebles para sala de espera", "Lockers o casilleros para el personal", "Pizarras para salas de reunión (mueble)"] },
  // Cómputo
  { claves: ["laptop", "portatil", "notebook"], nombre: "Laptops", tema: "computadoras",
    variantes: ["Laptops para personal administrativo", "Laptops para diseño o ingeniería", "Laptops livianas para personal en campo"] },
  { claves: ["computador", "computadora", "pc", "desktop", "ordenador"], nombre: "Computadoras de escritorio", tema: "computadoras",
    variantes: ["Computadoras de escritorio para oficina", "Computadoras todo en uno", "Estaciones de trabajo para diseño o ingeniería"] },
  { claves: ["monitor"], nombre: "Monitores", tema: "computadoras",
    variantes: ["Monitores para computadoras de escritorio", "Monitores adicionales para equipos de cómputo"] },
  // Impresión
  { claves: ["toner", "tinta", "cartucho"], nombre: "Tóner y tintas", tema: "impresion",
    variantes: ["Tóner para impresoras láser", "Cartuchos de tinta para impresoras", "Tóner para multifunción"] },
  { claves: ["impresora", "multifuncion", "fotocopiadora", "escaner"], nombre: "Impresoras", tema: "impresion",
    variantes: ["Impresoras láser para oficina", "Impresoras multifunción", "Impresoras de etiquetas", "Alquiler de impresoras multifunción"] },
  // Útiles
  { claves: ["papel", "resma"], nombre: "Papel", tema: "utiles",
    variantes: ["Resmas de papel bond A4", "Papel bond tamaño oficio", "Papel para plotter"] },
  { claves: ["util", "suministro", "esfero", "boligrafo", "lapiz", "carpeta", "cuaderno", "grapadora"], nombre: "Útiles de oficina", tema: "utiles",
    variantes: ["Útiles de oficina para el área", "Esferos y lápices", "Carpetas y folders", "Cuadernos y libretas"] },
  // Limpieza y cafetería
  { claves: ["limpieza", "aseo", "desinfeccion", "detergente", "jabon"], nombre: "Limpieza", tema: "limpieza",
    variantes: ["Servicio de limpieza de oficinas", "Productos de limpieza y aseo", "Limpieza profunda y desinfección"] },
  { claves: ["cafe", "botellon", "azucar", "snack", "cafeteria"], nombre: "Cafetería y agua", tema: "cafeteria",
    variantes: ["Café y azúcar para cafetería", "Botellones de agua purificada", "Insumos de cocina y cafetería", "Snacks para el personal"] },
  // Seguridad y salud
  { claves: ["epp", "casco", "guante", "mascarilla", "proteccion", "extintor"], nombre: "Equipos de protección personal", tema: "seguridad",
    variantes: ["Equipos de protección personal (EPP)", "Cascos de seguridad", "Guantes de trabajo", "Extintores", "Recarga de extintores"] },
  { claves: ["vigilancia", "guardia", "camara"], nombre: "Seguridad y vigilancia", tema: "seguridad",
    variantes: ["Servicio de seguridad y vigilancia", "Cámaras de seguridad", "Monitoreo de alarmas de seguridad"] },
  { claves: ["botiquin", "medicamento", "examen", "chequeo"], nombre: "Salud ocupacional", tema: "salud",
    variantes: ["Botiquines de primeros auxilios", "Exámenes médicos ocupacionales", "Insumos médicos para el dispensario"] },
  // Servicios
  { claves: ["mantenimiento", "reparacion"], nombre: "Mantenimiento", tema: "mantenimiento",
    variantes: ["Mantenimiento preventivo de equipos", "Mantenimiento correctivo (reparación)", "Mantenimiento de instalaciones", "Mantenimiento de vehículos"] },
  { claves: ["aire", "climatizacion", "split", "ventilador"], nombre: "Aires acondicionados", tema: "climatizacion",
    variantes: ["Mantenimiento de aires acondicionados", "Compra de aires acondicionados tipo split", "Ventiladores para oficina"] },
  { claves: ["capacitacion", "curso", "taller", "formacion", "entrenamiento"], nombre: "Capacitación", tema: "capacitacion",
    variantes: ["Capacitación del personal (curso presencial)", "Curso en línea para el personal", "Taller práctico para el área"] },
  { claves: ["consultoria", "asesoria", "auditoria", "consultor"], nombre: "Consultoría", tema: "consultoria",
    variantes: ["Consultoría especializada", "Auditoría externa", "Levantamiento de procesos"] },
  { claves: ["evento", "catering", "refrigerio", "banquete"], nombre: "Eventos y alimentación", tema: "eventos",
    variantes: ["Catering para evento corporativo", "Coffee break para reunión", "Organización de evento de aniversario"] },
  { claves: ["pasaje", "vuelo", "hotel", "hospedaje", "viaje"], nombre: "Viajes de trabajo", tema: "viajes",
    variantes: ["Pasajes aéreos para viaje de trabajo", "Hospedaje para viaje de trabajo", "Viaje de negocios (pasajes y hotel)"] },
  { claves: ["transporte", "vehiculo", "camioneta", "camion", "flota"], nombre: "Vehículos y transporte", tema: "vehiculos",
    variantes: ["Transporte de personal", "Alquiler de vehículos", "Compra de camioneta para el área"] },
  { claves: ["courier", "mensajeria", "envio", "mudanza", "encomienda"], nombre: "Mensajería y envíos", tema: "mensajeria",
    variantes: ["Servicio de courier y mensajería", "Envíos de documentos", "Mudanza de oficina"] },
  { claves: ["fumigacion", "plaga", "roedor", "termita"], nombre: "Control de plagas", tema: "plagas",
    variantes: ["Fumigación de oficinas y bodegas", "Control de plagas mensual", "Desratización"] },
  { claves: ["seguro", "poliza"], nombre: "Pólizas de seguros", tema: "seguros",
    variantes: ["Póliza de seguro vehicular", "Seguro médico para el personal", "Seguro de incendio de bienes"] },
  // Tecnología y comunicaciones
  { claves: ["software", "licencia", "suscripcion"], nombre: "Software y licencias", tema: "software",
    variantes: ["Licencias de software de oficina", "Suscripción anual de software", "Implementación de un sistema informático"] },
  { claves: ["celular", "telefono", "smartphone", "telefonia"], nombre: "Telefonía móvil", tema: "telefonia",
    variantes: ["Teléfonos celulares para el personal", "Planes de datos móviles", "Líneas móviles corporativas"] },
  { claves: ["internet", "red", "wifi", "router", "switch", "cableado", "firewall"], nombre: "Redes e internet", tema: "redes",
    variantes: ["Servicio de internet para la oficina", "Cableado estructurado", "Access points (puntos de acceso WiFi)", "Switches de red"] },
  { claves: ["televisor", "pantalla", "proyector", "videoconferencia", "audiovisual"], nombre: "Equipos audiovisuales", tema: "audiovisual",
    variantes: ["Televisores para salas de reunión", "Sistemas de proyección (proyector y pantalla)", "Equipos de videoconferencia"] },
  // Infraestructura
  { claves: ["obra", "construccion", "remodelacion", "adecuacion", "ampliacion", "pintura"], nombre: "Obra o adecuación", tema: "obra",
    variantes: ["Remodelación de oficinas", "Adecuación de espacios", "Ampliación de instalaciones", "Obra de pintura de oficinas (adecuación)"] },
  { claves: ["luminaria", "iluminacion", "foco", "lampara", "generador", "ups", "regulador", "solar"], nombre: "Iluminación y energía", tema: "electricidad",
    variantes: ["Luminarias LED para oficina", "UPS (respaldo de energía)", "Generador eléctrico", "Paneles solares"] },
  { claves: ["herramienta", "taladro", "amoladora", "escalera", "carretilla", "hidrolavadora"], nombre: "Herramientas de trabajo", tema: "herramientas",
    variantes: ["Herramientas eléctricas", "Herramientas manuales", "Escaleras de aluminio", "Carretillas para bodega"] },
  // Personal e imagen
  { claves: ["uniforme", "dotacion", "camiseta", "camisa", "overol", "chaleco", "calzado", "bota"], nombre: "Uniformes", tema: "uniformes",
    variantes: ["Uniformes para el personal", "Ropa de trabajo (dotación)", "Botas de trabajo con punta de acero", "Chalecos reflectivos"] },
  { claves: ["publicidad", "imprenta", "volante", "banner", "rollup", "tarjeta", "letrero", "senaletica", "promocional"], nombre: "Publicidad e imprenta", tema: "publicidad",
    variantes: ["Material promocional (merchandising)", "Banners y rollups", "Tarjetas de presentación", "Señalética para oficinas"] },
  // ——— Ampliación: familias de bienes y servicios indirectos (referencia: segmentos UNSPSC) ———
  // Cómputo y tecnología (UNSPSC 43)
  { claves: ["servidor"], nombre: "Servidores", tema: "computadoras", variantes: ["Servidores para el centro de datos", "Servidor de archivos para la oficina"] },
  { claves: ["tablet"], nombre: "Tablets", tema: "computadoras", variantes: ["Tablets para personal en campo", "Tablets para toma de pedidos"] },
  { claves: ["teclado", "mouse", "periferico", "audifono", "diadema", "webcam"], nombre: "Periféricos", tema: "computadoras", variantes: ["Teclados y mouse para equipos de cómputo", "Periféricos para equipos de cómputo", "Diademas con micrófono para equipos de cómputo"] },
  { claves: ["disco"], nombre: "Discos duros y sólidos", tema: "computadoras", variantes: ["Discos duros externos", "Discos sólidos para equipos de cómputo"] },
  { claves: ["antivirus", "hosting", "nube", "correo"], nombre: "Servicios en la nube", tema: "software", variantes: ["Licencias de antivirus", "Servicio de hosting", "Almacenamiento en la nube", "Correo corporativo"] },
  { claves: ["erp", "crm", "aplicacion", "app"], nombre: "Sistemas y aplicaciones", tema: "software", variantes: ["Licencias de software de gestión (ERP)", "Suscripción de software de ventas (CRM)", "Desarrollo de una aplicación (software a medida)"] },
  { claves: ["central", "telefonica", "pbx"], nombre: "Telefonía fija", tema: "telefonia", variantes: ["Centrales telefónicas para la oficina", "Telefonía IP para la oficina"] },
  // Material de oficina (UNSPSC 44)
  { claves: ["sobre", "sello", "calculadora", "marcador", "resaltador", "post", "clip", "grapa", "folder", "archivo"], nombre: "Suministros de oficina", tema: "utiles",
    variantes: ["Suministros de oficina para el área", "Marcadores y resaltadores (útiles de oficina)", "Calculadoras (útiles de oficina)", "Sobres y sellos (suministros de oficina)"] },
  // Limpieza (UNSPSC 47)
  { claves: ["higienico", "toalla", "cloro", "desinfectante", "trapeador", "escoba", "funda"], nombre: "Insumos de limpieza", tema: "limpieza",
    variantes: ["Papel higiénico y toallas de papel", "Jabón y desinfectante para manos", "Cloro y detergente", "Escobas y trapeadores", "Fundas de basura para limpieza"] },
  // Embalaje y bodega (UNSPSC 24)
  { claves: ["caja", "carton", "pallet", "palet", "stretch", "film", "zuncho", "etiqueta", "embalaje", "burbuja"], nombre: "Material de embalaje", tema: "embalaje",
    variantes: ["Cajas de cartón corrugado", "Stretch film para pallets", "Pallets de madera", "Cinta de embalaje", "Etiquetas adhesivas para despacho", "Plástico de burbujas"] },
  // Insumos industriales y químicos (UNSPSC 12, 15)
  { claves: ["lubricante", "aceite", "grasa", "solvente", "quimico", "gas", "oxigeno", "nitrogeno", "cilindro"], nombre: "Productos químicos e insumos industriales", tema: "quimicos",
    variantes: ["Aceites industriales y lubricantes", "Grasas industriales", "Solventes industriales", "Gases industriales en cilindros", "Productos químicos para tratamiento de agua"] },
  // Maquinaria y equipos industriales (UNSPSC 20–24, 27)
  { claves: ["montacarga", "apilador", "transpaleta", "compresor", "maquinaria", "maquina", "soldadora", "caldero", "caldera", "grua"], nombre: "Maquinaria", tema: "maquinaria",
    variantes: ["Montacargas para bodega (maquinaria)", "Alquiler de montacargas", "Transpaletas manuales", "Compresor de aire industrial", "Soldadora industrial", "Maquinaria para la línea de producción"] },
  // Herramientas y ferretería (UNSPSC 27, 31)
  { claves: ["ferreteria", "taladro", "amoladora", "destornillador", "alicate", "martillo", "tornillo", "pernos", "candado"], nombre: "Herramientas manuales y ferretería", tema: "herramientas",
    variantes: ["Juego de herramientas manuales", "Taladros y amoladoras (herramientas eléctricas)", "Herramientas de trabajo para bodega"] },
  // Electrodomésticos (UNSPSC 52)
  { claves: ["refrigeradora", "refrigerador", "nevera", "microonda", "cafetera", "dispensador", "horno", "licuadora", "congelador", "electrodomestico", "cocina"], nombre: "Electrodomésticos", tema: "electrodomesticos",
    variantes: ["Refrigeradora para el comedor", "Microondas para el comedor", "Cafetera para la oficina", "Dispensador de agua", "Cocina de inducción", "Congelador"] },
  // Alimentación (UNSPSC 50, 90)
  { claves: ["almuerzo", "comedor", "alimentacion", "vivere", "canasta", "alimento", "menu"], nombre: "Servicio de alimentación", tema: "alimentacion",
    variantes: ["Servicio de alimentación para el personal", "Servicio de comedor para el personal", "Almuerzos para el personal", "Canastas navideñas para el personal", "Víveres para el comedor del personal"] },
  // Seguridad física (UNSPSC 46)
  { claves: ["alarma", "acceso", "cerradura", "caja fuerte", "biometrico"], nombre: "Seguridad electrónica", tema: "seguridad",
    variantes: ["Sistema de alarmas", "Control de acceso", "Cerraduras de seguridad", "Cajas fuertes"] },
  // Salud (UNSPSC 42, 85)
  { claves: ["vacuna", "vacunacion", "dispensario", "medico"], nombre: "Exámenes médicos y vacunación", tema: "salud",
    variantes: ["Vacunación del personal", "Dispensario médico", "Exámenes médicos ocupacionales anuales"] },
  // Vehículos (UNSPSC 25, 15)
  { claves: ["llanta", "neumatico", "combustible", "gasolina", "peaje", "moto", "motocicleta"], nombre: "Insumos para vehículos", tema: "vehiculos",
    variantes: ["Llantas para vehículos", "Combustible para la flota", "Peajes de la flota", "Motocicletas para la flota"] },
  // Inmuebles (UNSPSC 80, 95)
  { claves: ["arriendo", "alquiler", "arrendamiento", "bodega", "oficina", "local", "parqueadero", "coworking", "alicuota", "galpon"], nombre: "Arriendo de inmuebles", tema: "inmuebles",
    variantes: ["Arriendo de oficinas", "Arriendo de bodegas", "Arriendo de locales comerciales", "Parqueaderos para el personal", "Espacio de coworking"] },
  // Obra y adecuaciones (UNSPSC 72)
  { claves: ["pintura", "impermeabilizacion", "division", "cielo", "gypsum", "cerramiento", "plomeria", "gasfiteria"], nombre: "Adecuaciones", tema: "obra",
    variantes: ["Pintura de oficinas", "Impermeabilización de cubierta", "Divisiones de oficina", "Cielo raso de gypsum (adecuación)", "Cerramiento del terreno"] },
  // Jardinería (UNSPSC 70)
  { claves: ["jardineria", "jardin", "cesped", "poda", "paisajismo", "planta"], nombre: "Jardinería", tema: "jardineria",
    variantes: ["Cuidado de áreas verdes (jardinería)", "Jardinería y corte de césped", "Plantas ornamentales para la oficina", "Paisajismo de la entrada"] },
  // Residuos (UNSPSC 76)
  { claves: ["residuo", "desecho", "reciclaje", "chatarra", "basura"], nombre: "Gestión de residuos", tema: "residuos",
    variantes: ["Gestión de residuos peligrosos", "Reciclaje de papel, cartón y plástico", "Retiro de chatarra", "Gestión de residuos electrónicos"] },
  // Servicios profesionales (UNSPSC 80, 84)
  { claves: ["abogado", "legal", "notaria", "notarial", "juicio", "marca", "peritaje", "avaluo", "juridico"], nombre: "Servicios legales", tema: "legal",
    variantes: ["Servicios legales laborales", "Trámites notariales", "Registro de marca", "Avalúo de bienes", "Patrocinio legal en un juicio"] },
  { claves: ["seleccion", "reclutamiento", "headhunting", "temporal", "psicometrica", "tercerizacion", "outsourcing", "bienestar"], nombre: "Selección de personal", tema: "rrhh",
    variantes: ["Selección de personal", "Personal temporal", "Pruebas psicométricas para candidatos", "Programa de bienestar laboral", "Medición de clima laboral"] },
  { claves: ["marketing", "redes", "social", "community", "pauta", "diseño", "diseno", "web", "seo", "video", "fotografia"], nombre: "Marketing digital", tema: "marketing",
    variantes: ["Manejo de redes sociales", "Pauta digital en redes sociales", "Diseño gráfico de piezas", "Desarrollo de página web", "Producción de videos corporativos", "Fotografía profesional de productos"] },
  { claves: ["regalo", "trofeo", "placa", "agenda", "calendario", "termo", "taza"], nombre: "Artículos promocionales", tema: "publicidad",
    variantes: ["Regalos corporativos", "Trofeos y placas de reconocimiento", "Agendas y calendarios corporativos (artículos promocionales)"] },
  // Documentos, calibración y certificación (UNSPSC 78, 81, 83)
  { claves: ["custodia", "digitalizacion", "escaneo", "documental", "destruccion"], nombre: "Gestión documental", tema: "documental",
    variantes: ["Custodia de archivos", "Digitalización de documentos", "Destrucción de documentos", "Gestión documental"] },
  { claves: ["calibracion", "certificacion", "iso", "ensayo", "laboratorio", "inspeccion", "monitoreo"], nombre: "Calibración y certificación", tema: "calibracion",
    variantes: ["Calibración de equipos", "Certificación ISO 9001", "Ensayos de laboratorio", "Inspección técnica de equipos", "Monitoreo ambiental"] },
  // Servicios generales y logística (UNSPSC 78)
  { claves: ["taxi", "bus", "furgoneta", "flete", "logistica", "carga", "distribucion"], nombre: "Transporte y fletes", tema: "vehiculos",
    variantes: ["Transporte de carga (fletes)", "Transporte de personal en bus", "Servicio de taxis para el personal (transporte)", "Distribución de mercadería (transporte)"] },
  { claves: ["lavanderia", "lavado"], nombre: "Lavandería (limpieza)", tema: "limpieza",
    variantes: ["Lavandería de mantelería y cortinas", "Lavado de cortinas y alfombras (limpieza)"] },
  { claves: ["ascensor", "elevador", "bomba", "generador", "transformador"], nombre: "Mantenimiento de instalaciones", tema: "mantenimiento",
    variantes: ["Mantenimiento de ascensores", "Mantenimiento de bombas de agua", "Mantenimiento de generadores"] },
  { claves: ["sonido", "parlante", "microfono", "amplificacion"], nombre: "Equipos audiovisuales de sonido", tema: "audiovisual",
    variantes: ["Equipos audiovisuales de sonido para el auditorio", "Micrófonos para la sala de reuniones (equipos audiovisuales)"] },
];

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Singular simple en español: «mesas» → «mesa», «impresoras» → «impresora», «luces» → «luz». */
export function singular(palabra: string): string {
  const p = normalizar(palabra);
  if (p.length > 4 && p.endsWith("ces")) return `${p.slice(0, -3)}z`;
  if (p.length > 4 && /[lrnd]es$/.test(p)) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith("s")) return p.slice(0, -1);
  return p;
}

/** Palabras con las que se busca (3 letras o más, sin conectores). */
const VACIAS = new Set(["para", "con", "los", "las", "del", "una", "unos", "unas", "que", "por", "compra", "comprar", "necesito", "necesitamos", "requiere", "nuevo", "nuevos", "nueva", "nuevas"]);
function palabras(texto: string): string[] {
  return normalizar(texto).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 3 && !VACIAS.has(w)).map(singular);
}

/**
 * Productos que corresponden a lo que está escribiendo: por palabra completa
 * («mesas» → Mesas) o por el inicio de la última palabra («mes» → Mesas).
 */
export function productosReconocidos(texto: string): Producto[] {
  const ws = palabras(texto);
  if (!ws.length) return [];
  const ultima = ws[ws.length - 1];
  const exactos = PRODUCTOS.filter((p) => p.claves.some((c) => ws.includes(c)));
  if (exactos.length) return exactos;
  return PRODUCTOS.filter((p) => p.claves.some((c) => c.startsWith(ultima) || (ultima.length >= 5 && ultima.startsWith(c))));
}

/** Opciones de llenado para el título según la palabra escrita (variantes primero, luego nombres que coinciden). */
export function opcionesParaTitulo(texto: string, max = 8): string[] {
  const t = normalizar(texto).trim();
  const ps = productosReconocidos(texto);
  const salida: string[] = [];
  for (const p of ps) for (const v of p.variantes) if (normalizar(v) !== t && !salida.includes(v)) salida.push(v);
  if (ps.length > 1) for (const p of ps) if (!salida.includes(p.nombre)) salida.unshift(p.nombre);
  return salida.slice(0, max);
}

/** Lo que escribió, sin verbos de pedido al inicio («necesito comprar sillas» → «sillas»). */
function nucleo(texto: string): string {
  return texto
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^((necesito|necesitamos|requiero|requerimos|quiero|queremos|se necesita|se requiere)\s+)?((comprar|contratar|adquirir|alquilar|compra de|contrataci[oó]n de|adquisici[oó]n de)\s+)?/i, "")
    .replace(/[.,;:]+$/, "");
}

const ARMADOS: Record<string, string[]> = {
  PRODUCTO: ["Compra de {x}", "Reposición de {x}", "Alquiler de {x}"],
  SERVICIO: ["Servicio de {x}", "Mantenimiento de {x}", "Reparación de {x}"],
  RENOVACION: ["Renovación del servicio de {x}", "Renovación del contrato de {x}"],
  PROYECTO: ["Implementación de {x}", "Instalación de {x}", "Adecuación de {x}"],
  ESTUDIO_MERCADO: ["Cotización de {x}", "Opciones de proveedores de {x}"],
  COMPARAR_OFERTAS: ["Comparación de ofertas de {x}", "Compra de {x}"],
};

/**
 * Para una palabra que no está en el catálogo: arma opciones solo con lo que la persona escribió,
 * según el tipo de necesidad. No agrega marcas, medidas, precios ni proveedores.
 */
export function ideasConPalabra(texto: string, necesidad?: string | null, max = 4): string[] {
  const x = nucleo(texto);
  const letras = x.replace(/[^a-záéíóúñü]/gi, "");
  if (letras.length < 4 || x.split(" ").length > 5 || productosReconocidos(texto).length) return [];
  const xm = x.charAt(0).toLowerCase() + x.slice(1);
  const plantillas = necesidad && ARMADOS[necesidad] ? ARMADOS[necesidad] : [...ARMADOS.PRODUCTO.slice(0, 2), ARMADOS.SERVICIO[0]];
  return plantillas
    .map((p) => p.replace("{x}", xm))
    .filter((v) => normalizar(v) !== normalizar(texto.trim()))
    .slice(0, max);
}
