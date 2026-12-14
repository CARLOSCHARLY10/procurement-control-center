import { describe, expect, it } from "vitest";
import { estadoInicial, type EstadoAsistente } from "./motor";
import { estadoDesdeSolicitud, revisionAnalista, textoDevolucion } from "./analista";

const e = (c: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...c });
const CTX = { hoy: "2026-12-14", adjuntos: 1 };

const completa = e({
  necesidad_tipo: "PRODUCTO", titulo: "Laptops para el equipo comercial",
  problema: "Se requiere reemplazar las laptops actuales: tienen más de 5 años de uso y fallan con frecuencia. Si no se atiende, se retrasa la atención a clientes.",
  uso: "Correo, ofimática y CRM", usuarios: "10 ejecutivos de ventas",
  caracteristicas: "Memoria RAM: 16 GB\nAlmacenamiento: SSD 512 GB\nPantalla: 14 pulgadas\nSistema operativo: Windows 11 Pro\nProcesador: Intel Core i5 o equivalente\nGarantía: 3 años",
  ubicacion: "Oficina matriz, Quito", criterios_aceptacion: "Equipos nuevos, encendidos y con la garantía registrada",
  items: [{ descripcion: "Laptops para el equipo comercial", cantidad: "10", unidad: "UND", precio: "900" }],
  categoria_id: "c", centro_costo_id: "cc", tipo_compra: "NO_RECURRENTE", fecha_requerida: "2027-02-15",
  conocimiento_valor: "REFERENCIAL", disponibilidad_presupuesto: "CONFIRMADA", planificacion_anual: "SI", parte_de_mayor: "NO",
  proveedor_conocido: "", apoyo_compras: ["COTIZACIONES"],
});

describe("revisión del analista", () => {
  it("un requerimiento completo se puede aprobar", () => {
    const r = revisionAnalista(completa, { ...CTX, licitacion: "NO_REQUIERE" });
    expect(r.recomendacion.accion).toBe("APROBAR");
    expect(r.grupos[0].items.every((i) => i.ok)).toBe(true);
    expect(r.pasos.some((p) => /cotizaciones .* al menos 3/.test(p))).toBe(true);
  });
  it("sin cantidad ni motivo recomienda devolver con preguntas", () => {
    const r = revisionAnalista(e({ ...completa, problema: "", items: [{ descripcion: "", cantidad: "", unidad: "UND", precio: "" }] }), CTX);
    expect(r.recomendacion.accion).toBe("DEVOLVER");
    expect(r.recomendacion.motivo).toMatch(/cantidad/);
    expect(r.preguntas).toContain("¿Cuántas unidades necesitan exactamente?");
    expect(r.preguntas).toContain("¿Qué problema resuelve esta compra y qué pasa si no se realiza?");
  });
  it("sin especificaciones propone las características que definiría un especialista", () => {
    const r = revisionAnalista(e({ ...completa, caracteristicas: "" }), CTX);
    expect(r.recomendacion.accion).toBe("DEVOLVER");
    expect(r.preguntas.find((p) => p.startsWith("¿Qué características mínimas"))).toMatch(/memoria ram|procesador|almacenamiento/i);
  });
  it("especificaciones pendientes: no se devuelve, Compras ayuda a definirlas", () => {
    const r = revisionAnalista(e({ ...completa, caracteristicas: "", pendientes: ["ESPECIFICACIONES"] }), CTX);
    expect(r.recomendacion.accion).toBe("APROBAR");
    expect(r.pasos.some((p) => p.startsWith("Ayudar a definir la especificación"))).toBe(true);
  });
  it("valor desconocido: estudio de mercado y licitación por determinar", () => {
    const r = revisionAnalista(e({ ...completa, conocimiento_valor: "DESCONOCIDO", items: [{ descripcion: "Laptops", cantidad: "10", unidad: "UND", precio: "" }] }), { ...CTX, licitacion: "POR_DETERMINAR" });
    expect(r.pasos.some((p) => p.startsWith("Hacer un estudio de mercado: el solicitante no conoce el costo"))).toBe(true);
    expect(r.pasos.some((p) => p.startsWith("Obtener referencias de precio"))).toBe(true);
  });
  it("marca la licitación, el fraccionamiento y la verificación pendiente de la urgencia", () => {
    const r = revisionAnalista(e({ ...completa, urgente: true }), { ...CTX, licitacion: "REQUIERE", alertaFragmentacion: true, aprobacionVerificada: false });
    expect(r.pasos[0]).toMatch(/verificar la aprobación de la gerencia/);
    expect(r.pasos.some((p) => p.startsWith("Preparar el proceso de licitación"))).toBe(true);
    expect(r.pasos.some((p) => /fraccionamiento/.test(p))).toBe(true);
    expect(r.grupos[1].items.find((i) => /gerencia/.test(i.texto))?.ok).toBe(false);
  });
  it("detecta la fecha inalcanzable y pregunta por una nueva", () => {
    const r = revisionAnalista(completa, { ...CTX, fechaMinima: "2027-03-01" });
    expect(r.preguntas.some((p) => p.includes("01/03/2027"))).toBe(true);
  });
  it("un servicio pide alcance y nivel de servicio", () => {
    const r = revisionAnalista(e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento de aires acondicionados", r: { volumen_cantidad: "4", volumen_unidad: "equipos" } }), CTX);
    expect(r.recomendacion.accion).toBe("DEVOLVER");
    expect(r.preguntas).toContain("¿Qué debe hacer exactamente el proveedor, dónde y con qué frecuencia?");
    expect(r.preguntas).toContain("¿Qué horario, frecuencia y tiempo de respuesta se espera del proveedor?");
  });
  it("no inventa proveedores ni precios", () => {
    const r = revisionAnalista(e({ ...completa, proveedor_conocido: "" }), CTX);
    expect([...r.pasos, ...r.preguntas].join(" ")).not.toMatch(/\$\s?\d|USD \d{1,3}\.\d{3},\d{2}(?!.*licitación)/);
  });
  it("reconstruye una solicitud del formulario clásico desde sus columnas", () => {
    const est = estadoDesdeSolicitud({
      titulo: "Sillas", descripcion: "Sillas para la sala de reuniones nueva del piso 3", especificaciones: "Sillas ergonómicas con apoyabrazos",
      criterios_aceptacion: "Sin daños", lugar_entrega: "Piso 3", fecha_requerida: "2027-01-20", prioridad: "MEDIA", tipo_compra: "NO_RECURRENTE",
      categoria_id: "c", centro_costo_id: "cc", necesidad_tipo: null, conocimiento_valor: null, disponibilidad_presupuesto: null, planificacion_anual: null,
      estudio_mercado: false, sin_intencion_compra: false, pendientes_confirmar: [], apoyo_compras: [], respuestas_asistente: {},
    }, [{ descripcion: "Silla", cantidad: 8, unidad: "UND", precio_estimado: 120 }]);
    expect(est.problema).toMatch(/sala de reuniones/);
    const r = revisionAnalista(est, CTX);
    expect(r.grupos[0].items.find((i) => i.texto === "Cantidad o volumen")?.detalle).toBe("8 UND");
  });
  it("arma el texto de devolución numerado", () => {
    expect(textoDevolucion(["¿A?", "¿B?"])).toBe("Para continuar con la compra necesito que completes lo siguiente:\n1. ¿A?\n2. ¿B?");
  });
});

describe("especificaciones demasiado generales", () => {
  it("si faltan casi todas las características clave, sugiere devolver con preguntas concretas", () => {
    const r = revisionAnalista(e({ ...completa, caracteristicas: "Laptops livianas para trabajo de oficina y visitas a clientes" }), CTX);
    const tec = r.grupos[0].items.find((i) => i.texto === "Requisitos técnicos mínimos");
    expect(tec?.ok).toBe(false);
    expect(tec?.detalle).toMatch(/Muy generales para cotizar: falta definir/);
    expect(r.recomendacion.accion).toBe("DEVOLVER");
    expect(r.preguntas.some((p) => p.startsWith("¿Qué memoria RAM necesitan?"))).toBe(true);
  });
});
