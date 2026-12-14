import { describe, expect, it } from "vitest";
import { actualizarDerivado, desactualizados, mantenerDerivado, quitarRestos, reconciliar, restosDeOtroTema } from "./derivados";
import { ejemploDelTema, situacionesDisponibles } from "./especialista";
import { fijarAtributo } from "./conocimiento";
import { estadoInicial, temasDetectados, type EstadoAsistente } from "./motor";

const base = (c: Partial<EstadoAsistente> = {}): EstadoAsistente => ({ ...estadoInicial(), necesidad_tipo: "PRODUCTO", ...c });
/** Simula un cambio del solicitante como lo hace la pantalla. */
const cambiar = (x: EstadoAsistente, c: Partial<EstadoAsistente>) => reconciliar(x, { ...x, ...c });
const motivo = (x: EstadoAsistente, r: Record<string, string>) => reconciliar(x, { ...x, r: { ...x.r, ...r } });

describe("textos que arma el asistente se actualizan", () => {
  it("caso reportado: capacitación → mobiliario actualiza el texto del problema", () => {
    let e = base({ necesidad_tipo: "COMPARAR_OFERTAS" });
    e = cambiar(e, { titulo: "Propuestas de capacitación" });
    e = motivo(e, { motivo: "CRECIMIENTO" });
    expect(e.problema).toBe("Se requiere por el crecimiento del área (Propuestas de capacitación).");
    e = cambiar(e, { titulo: "Sillas para el call center" });
    expect(e.problema).toBe("Se requiere por el crecimiento del área (Sillas para el call center).");
    e = motivo(e, { motivo: "CONSUMO", motivo_situacion: "el stock se agotó", motivo_impacto: "el personal no puede trabajar con normalidad" });
    expect(e.problema).toBe("Se requiere reponer el stock de uso habitual (Sillas para el call center): el stock se agotó. Si no se atiende, el personal no puede trabajar con normalidad.");
    expect(desactualizados(e)).toEqual([]);
  });
  it("si el solicitante lo escribió a mano no se pisa: se le pregunta", () => {
    let e = motivo(cambiar(base(), { titulo: "Laptops" }), { motivo: "REPOSICION" });
    e = cambiar(e, { problema: "Los equipos del área comercial tienen 7 años y se bloquean con el sistema de pedidos." });
    e = cambiar(e, { titulo: "Laptops para asesores" });
    expect(e.problema).toMatch(/^Los equipos del área comercial/);
    const d = desactualizados(e);
    expect(d.map((x) => x.campo)).toEqual(["problema"]);
    expect(d[0].propuesta).toContain("(Laptops para asesores)");
    expect(mantenerDerivado(e, "problema").problema).toBe(e.problema);
    expect(desactualizados(mantenerDerivado(e, "problema"))).toEqual([]);
    const a = actualizarDerivado(e, "problema");
    expect(a.problema).toContain("(Laptops para asesores)");
    // Tras actualizar vuelve a ser automático
    expect(cambiar(a, { titulo: "Laptops" }).problema).toContain("(Laptops)");
  });
  it("la justificación y el impacto de la urgencia siguen la misma regla", () => {
    let e = base({ urgente: true });
    e = motivo(e, { urg_hecho: "FALLA_EQUIPO", urg_detalle: "bomba principal" });
    const j = e.justificacion_urgencia;
    expect(j).toContain("bomba principal");
    e = motivo(e, { urg_detalle: "bomba de agua de la planta 2" });
    expect(e.justificacion_urgencia).toContain("bomba de agua de la planta 2");
  });
  it("las situaciones de otro tema no se arrastran al cambiar de tipo de compra", () => {
    let e = cambiar(base(), { titulo: "Curso de atención al cliente" });
    e = motivo(e, { motivo: "MEJORA", motivo_situacion: "hay quejas de clientes por la atención" });
    expect(e.problema).toContain("hay quejas de clientes");
    e = cambiar(e, { titulo: "Sillas ergonómicas" });
    expect(e.problema).not.toContain("quejas");
  });
});

describe("restos de otro tema", () => {
  it("detecta y quita características y criterios de capacitación al pasar a mobiliario", () => {
    let e = base({ titulo: "Sillas ergonómicas" });
    e = { ...e, caracteristicas: fijarAtributo(fijarAtributo("Respaldo alto", "Modalidad", "Presencial"), "Material", "Malla y tela"), criterios_aceptacion: "Registro de asistencia firmado; muebles nuevos, sin golpes ni rayones." };
    const r = restosDeOtroTema(e);
    expect(r.map((x) => [x.campo, x.lineas, x.temas])).toEqual([
      ["caracteristicas", ["Modalidad: Presencial"], ["capacitacion"]],
      ["criterios_aceptacion", ["Registro de asistencia firmado"], ["capacitacion"]],
    ]);
    const limpio = quitarRestos(quitarRestos(e, "caracteristicas", r[0].lineas), "criterios_aceptacion", r[1].lineas);
    expect(limpio.caracteristicas).toBe("Respaldo alto; Material: Malla y tela.");
    expect(limpio.criterios_aceptacion).toBe("Muebles nuevos, sin golpes ni rayones.");
    expect(restosDeOtroTema(limpio)).toEqual([]);
  });
  it("no marca como resto lo que escribió el solicitante", () => {
    expect(restosDeOtroTema(base({ titulo: "Sillas", caracteristicas: "Color: azul; altura regulable." }))).toEqual([]);
  });
});

describe("ayuda experta por tipo de compra", () => {
  const temas = (t: string) => temasDetectados(base({ titulo: t })).map((x) => x.id);
  it("reconoce los nuevos tipos de compra", () => {
    expect(temas("Aire acondicionado para la sala de reuniones")).toContain("climatizacion");
    expect(temas("Plan de 30 líneas móviles")).toContain("telefonia");
    expect(temas("Enlace de internet para la sucursal")).toContain("redes");
    expect(temas("Uniformes para operarios")).toContain("uniformes");
    expect(temas("Pasajes aéreos a Quito")).toContain("viajes");
    expect(temas("Mudanza de la oficina")).toContain("mensajeria");
    expect(temas("Impresión de volantes para la campaña")).toContain("publicidad");
    expect(temas("Póliza de seguro de vehículos")).toContain("seguros");
    expect(temas("Exámenes médicos ocupacionales")).toContain("salud");
    expect(temas("Fumigación de la bodega")).toContain("plagas");
    expect(temas("Equipo de videoconferencia")).toContain("audiovisual");
    expect(temas("Luminarias LED para la bodega")).toContain("electricidad");
    expect(temas("Café para la oficina")).toContain("cafeteria");
    expect(temas("Taladros para mantenimiento")).toContain("herramientas");
  });
  it("el ejemplo y las situaciones siguen al tipo de compra", () => {
    expect(ejemploDelTema(base({ titulo: "Sillas" }))?.bien).toMatch(/sillas/i);
    expect(ejemploDelTema(base({ titulo: "Algo genérico" }))).toBeNull();
    expect(situacionesDisponibles(base({ titulo: "Sillas" }), "REPOSICION")).toContain("los muebles están rotos o inestables");
    expect(situacionesDisponibles(base({ titulo: "Curso de Excel" }), "REPOSICION")).not.toContain("los muebles están rotos o inestables");
  });
});

describe("reconocimiento de temas sin falsos positivos", () => {
  const temas = (t: string) => temasDetectados({ ...estadoInicial(), titulo: t }).map((x) => x.id);
  it("palabras que contienen a otras no activan temas", () => {
    expect(temas("Sillas para el área de cobranzas")).toEqual(["mobiliario"]);
    expect(temas("Sillas para Recursos Humanos")).toEqual(["mobiliario"]);
    expect(temas("Una opción distinta de escritorio")).toEqual(["mobiliario"]);
    expect(temas("Calefactor convencional")).not.toContain("eventos");
    expect(temas("Obra de adecuación de oficinas")).toContain("obra");
    expect(temas("Curso de Excel")).toContain("capacitacion");
  });
});
