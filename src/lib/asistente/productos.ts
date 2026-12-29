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
    variantes: ["Mesas de reunión", "Mesas de trabajo", "Mesas plegables", "Mesas de comedor para el personal", "Mesas auxiliares", "Mesas para aula"] },
  { claves: ["silla", "asiento"], nombre: "Sillas", tema: "mobiliario",
    variantes: ["Sillas de oficina operativas", "Sillas ejecutivas", "Sillas de espera", "Sillas para sala de reuniones", "Sillas apilables", "Sillas ergonómicas"] },
  { claves: ["escritorio"], nombre: "Escritorios", tema: "mobiliario",
    variantes: ["Escritorios operativos", "Escritorios ejecutivos", "Escritorios en L", "Escritorios con altura regulable", "Escritorios modulares"] },
  { claves: ["archivador"], nombre: "Archivadores", tema: "mobiliario",
    variantes: ["Archivadores metálicos de 4 gavetas", "Archivadores aéreos (muebles)", "Archivadores móviles con cerradura"] },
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
