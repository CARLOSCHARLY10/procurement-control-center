import { describe, expect, it } from "vitest";
import { componerPlantilla, diagnosticoLegibilidad, evaluarTexto, ordenarRedaccion, partesPlantilla, plantillaPara } from "./calidad";
import { bloqueosDeTexto, bloqueosDelPaso, estadoInicial, primeraEtapaIncompleta, revisar, type EstadoAsistente } from "./motor";

const e = (c: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...c });

describe("texto ilegible o sin información", () => {
  it.each([
    "asdfasdf", "jjjjjjj", "qwerty", "sdkjfhskdjfh", "xcvxcv bnmbnm", "aaaaaa", "123456", "?????", "ksdj lkjh qwpz", "hola hola hola hola",
  ])("bloquea «%s»", (txt) => {
    const c = evaluarTexto(txt, "problema", "PRODUCTO");
    expect(c.bloquea).toBe(true);
    expect(["ilegible", "evasivo"]).toContain(c.nivel);
  });
  it.each(["nada", "x", "N/A", "lo de siempre", "Varios", "ok", "no sé", "Compra", "ver adjunto"])("considera evasivo «%s»", (txt) => {
    expect(evaluarTexto(txt, "caracteristicas", "PRODUCTO").nivel).toBe("evasivo");
  });
  it("bloquea la guía sin completar", () => {
    const c = evaluarTexto(plantillaPara("problema", "PRODUCTO")!, "problema", "PRODUCTO");
    expect(c.nivel).toBe("plantilla");
    expect(c.bloquea).toBe(true);
  });
});

describe("no confunde texto real con texto al azar", () => {
  it.each([
    "Laptops para asesores comerciales",
    "Los equipos actuales tienen más de 6 años y se bloquean al usar el sistema de pedidos.",
    "16 GB de RAM, SSD 512 GB, pantalla 14\", Windows 11 Pro, garantía de 3 años en sitio",
    "Mantenimiento preventivo de 12 aires acondicionados split en la oficina matriz",
    "Instrumentos de construcción y transporte",
    "UPS de 3 kVA para el rack RJ45 del piso 2",
    "Sí",
    "10 asesores",
    "Guayaquil",
    "Cable HDMI 2.1 de 3 m",
  ])("acepta «%s»", (txt) => {
    expect(diagnosticoLegibilidad(txt)).toBeNull();
  });
});

describe("elementos clave y nivel de calidad", () => {
  it("problema sin situación actual ni finalidad es muy general", () => {
    const c = evaluarTexto("Necesitamos computadoras", "problema", "PRODUCTO");
    expect(c.nivel).toBe("general");
    expect(c.bloquea).toBe(false);
    expect(c.consejos.join(" ")).toMatch(/qué pasa hoy/);
  });
  it("problema completo es claro", () => {
    const c = evaluarTexto("Actualmente los equipos del área comercial tienen 7 años y se bloquean al usar el sistema; los necesitamos para atender a los clientes sin retrasos.", "problema", "PRODUCTO");
    expect(c.nivel).toBe("clara");
    expect(c.consejos).toEqual([]);
  });
  it("características de producto piden medidas y garantía", () => {
    const c = evaluarTexto("Que sean rápidas y buenas para trabajar", "caracteristicas", "PRODUCTO");
    expect(c.consejos.some((x) => /medidas/.test(x))).toBe(true);
    expect(c.consejos.some((x) => /garantía/.test(x))).toBe(true);
  });
  it("características de servicio piden frecuencia y entregables, no medidas", () => {
    const c = evaluarTexto("Limpieza de oficinas", "caracteristicas", "SERVICIO");
    expect(c.consejos.some((x) => /frecuencia/.test(x))).toBe(true);
    expect(c.consejos.some((x) => /medidas/.test(x))).toBe(false);
  });
  it("urgencia exige fecha y hecho concreto", () => {
    expect(evaluarTexto("Es muy importante para el área", "justificacion_urgencia").consejos.length).toBe(2);
    expect(evaluarTexto("El lunes 7 falló la bomba principal de agua y la planta está detenida desde entonces.", "justificacion_urgencia").nivel).toBe("clara");
  });
  it("título genérico pide decir qué es", () => {
    const c = evaluarTexto("Compra urgente de materiales", "titulo");
    expect(c.consejos[0]).toMatch(/qué producto o servicio/);
  });
  it("señala términos vagos", () => {
    expect(evaluarTexto("Necesitamos cosas varias para la oficina porque se acabaron", "problema").consejos.join(" ")).toMatch(/«cosas»/);
  });
});

describe("redacción sugerida", () => {
  it("ordena sin inventar contenido", () => {
    expect(ordenarRedaccion("NECESITAMOS LAPTOPS PARA LOS ASESORES XQ LAS ACTUALES SE DAÑARON!!!", "problema"))
      .toBe("Necesitamos laptops para los asesores porque las actuales se dañaron!");
    expect(ordenarRedaccion("  los equipos   fallan , q hacemos", "problema")).toBe("Los equipos fallan, que hacemos.");
    expect(ordenarRedaccion("laptops para asesores.", "titulo")).toBe("Laptops para asesores");
  });
  it("no propone sugerencia si el texto ya está ordenado", () => {
    expect(evaluarTexto("Laptops para asesores comerciales", "titulo").sugerencia).toBeNull();
  });
});

describe("integración con la revisión del asistente", () => {
  it("un problema escrito al azar aparece como dato por completar y bloquea el envío", () => {
    const s = e({ necesidad_tipo: "PRODUCTO", titulo: "Laptops para asesores", problema: "asdkjh qwe asdasd" });
    expect(bloqueosDeTexto(s).map((b) => b.clave)).toContain("problema");
    expect(revisar(s, "2026-12-14").some((h) => h.tipo === "falta" && /Problema o necesidad/.test(h.texto))).toBe(true);
  });
  it("marcar «No lo sé» en características quita el bloqueo de ese campo", () => {
    const s = e({ necesidad_tipo: "PRODUCTO", titulo: "Laptops", caracteristicas: "nada", pendientes: ["ESPECIFICACIONES"] });
    expect(bloqueosDeTexto(s).map((b) => b.clave)).not.toContain("caracteristicas");
  });
  it("las preguntas condicionales de texto también se revisan", () => {
    const s = e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento de aires", r: { alcance: "xxx" } });
    expect(bloqueosDeTexto(s).map((b) => b.clave)).toContain("r.alcance");
  });
  it("los campos opcionales vacíos no bloquean", () => {
    const s = e({ necesidad_tipo: "PRODUCTO", titulo: "Laptops para asesores" });
    expect(bloqueosDeTexto(s)).toEqual([]);
  });
});

describe("no se avanza de etapa con obligatorios incompletos o poco claros", () => {
  const base = (c: Partial<EstadoAsistente>) => e({ necesidad_tipo: "PRODUCTO", ...c });
  it("etapa 1 sin elegir necesidad", () => {
    expect(bloqueosDelPaso(e({}), "2026-12-14", 1).map((b) => b.campo)).toEqual(["necesidad"]);
  });
  it("etapa 2: un problema muy general impide avanzar y señala el campo", () => {
    const b = bloqueosDelPaso(base({ titulo: "Laptops para asesores", problema: "necesitamos computadoras" }), "2026-12-14", 2);
    expect(b.find((x) => x.campo === "problema")?.texto).toMatch(/qué pasa hoy/);
  });
  it("etapa 2 completa y clara permite avanzar", () => {
    const s = base({
      titulo: "Laptops para asesores comerciales",
      problema: "Las laptops actuales tienen 7 años y se bloquean; las necesitamos para atender a los clientes sin retrasos.",
      items: [{ descripcion: "Laptop", cantidad: "10", unidad: "UND", precio: "" }], caracteristicas: "16 GB de RAM, SSD 512 GB, garantía 3 años",
      ubicacion: "Oficina matriz", criterios_aceptacion: "Equipos nuevos en caja sellada, con factura", categoria_id: "c1",
    });
    expect(bloqueosDelPaso(s, "2026-12-14", 2)).toEqual([]);
  });
  it("«No lo sé todavía» sigue siendo una respuesta válida", () => {
    const s = base({
      titulo: "Laptops para asesores comerciales", problema: "Las laptops actuales tienen 7 años y se bloquean; las necesitamos para atender clientes.",
      items: [{ descripcion: "Laptop", cantidad: "10", unidad: "UND", precio: "" }], pendientes: ["ESPECIFICACIONES", "LUGAR_ENTREGA", "CRITERIOS_ACEPTACION"], categoria_id: "c1",
    });
    expect(bloqueosDelPaso(s, "2026-12-14", 2)).toEqual([]);
  });
  it("etapa 3: fecha anterior a la mínima impide avanzar", () => {
    const s = base({ tipo_compra: "RECURRENTE", fecha_requerida: "2026-12-15" });
    expect(bloqueosDelPaso(s, "2026-12-14", 3, "2026-12-20").map((b) => b.campo)).toEqual(["fecha"]);
  });
  it("etapa 4: no conocer el costo ni tener presupuesto no bloquea", () => {
    const s = base({ planificacion_anual: "NO", conocimiento_valor: "DESCONOCIDO", disponibilidad_presupuesto: "NO_EVALUADA", centro_costo_id: "cc", parte_de_mayor: "NO" });
    expect(bloqueosDelPaso(s, "2026-12-14", 4)).toEqual([]);
  });
  it("etapa 4: sin responder las preguntas de presupuesto no se avanza", () => {
    expect(bloqueosDelPaso(base({}), "2026-12-14", 4).map((b) => b.campo)).toEqual(["planificacion", "conocimiento", "disponibilidad", "centro", "parte_de_mayor"]);
  });
  it("indica la primera etapa incompleta para los saltos hacia adelante", () => {
    expect(primeraEtapaIncompleta(base({ titulo: "Laptops" }), "2026-12-14", 5)).toBe(2);
  });
});

describe("guía sin completar aunque se borren los corchetes", () => {
  it.each([
    "El fecha o día ocurrió hecho concreto. Lo detectó persona o área y está respaldado por informe, foto, notificación].",
    "Si no llega antes del fecha, qué se detiene o qué riesgo existe, afectando a quién o cuánto.",
    "Actualmente qué pasa hoy con el equipo, instalación o servicio. Necesitamos el servicio para resultado esperado.",
  ])("bloquea «%s»", (txt) => {
    const campo = txt.startsWith("El fecha") ? "justificacion_urgencia" : txt.startsWith("Si no") ? "impacto_no_compra" : "problema";
    const c = evaluarTexto(txt, campo);
    expect(c.nivel).toBe("plantilla");
    expect(c.bloquea).toBe(true);
  });
  it("no confunde un texto real que comparte una frase", () => {
    expect(evaluarTexto("Esto es lo que pasa hoy: la bomba principal se averió el lunes y la planta está detenida.", "justificacion_urgencia").bloquea).toBe(false);
  });
  it("la guía se completa por partes, sin corchetes", () => {
    const partes = partesPlantilla(plantillaPara("criterios_aceptacion", "PRODUCTO")!);
    expect(partes.filter((p) => "etiqueta" in p)).toEqual([
      { etiqueta: "condición verificable", ejemplo: "todos los equipos estén instalados y funcionando" },
      { etiqueta: "factura / acta de entrega / informe", ejemplo: null },
    ]);
    expect(componerPlantilla(partes, ["los equipos funcionen", ""])).toBeNull();
    expect(componerPlantilla(partes, ["los equipos funcionen.", "acta de entrega"])).toBe("Se recibirá cuando los equipos funcionen, con acta de entrega.");
    expect(plantillaPara("justificacion_urgencia", "")).toBeNull();
  });
});

describe("cantidad y alcance obligatorios", () => {
  it("la cantidad de un producto ya no puede quedar pendiente", () => {
    const s = e({ necesidad_tipo: "PRODUCTO", pendientes: ["CANTIDAD"], items: [{ descripcion: "", cantidad: "", unidad: "UND", precio: "" }] });
    expect(bloqueosDelPaso(s, "2026-12-14", 2).find((b) => b.campo === "cantidad")?.texto).toMatch(/obligatoria/);
  });
  it("una solicitud nueva empieza sin cantidad: el solicitante debe indicarla", () => {
    expect(estadoInicial().items[0].cantidad).toBe("");
  });
  it("cada producto de la lista necesita su cantidad", () => {
    const s = e({ necesidad_tipo: "PRODUCTO", items: [
      { descripcion: "Laptop", cantidad: "5", unidad: "UND", precio: "" },
      { descripcion: "Mouse", cantidad: "", unidad: "UND", precio: "" },
    ] });
    expect(bloqueosDelPaso(s, "2026-12-14", 2).find((b) => b.campo === "cantidad")?.texto).toMatch(/cada producto/);
  });
  it("el alcance de un servicio es obligatorio", () => {
    const s = e({ necesidad_tipo: "SERVICIO", pendientes: ["ALCANCE"] });
    expect(bloqueosDelPaso(s, "2026-12-14", 2).some((b) => b.campo === "r.alcance")).toBe(true);
  });
});

describe("«No lo sé» solo donde tiene sentido", () => {
  it("en el título no ofrece «No lo sé todavía»: pide una respuesta real y apunta a las sugerencias", () => {
    const c = evaluarTexto("no se", "titulo", "ESTUDIO_MERCADO");
    expect(c.bloquea).toBe(true);
    expect(c.mensaje).not.toMatch(/marca «No lo sé todavía»/);
    expect(c.mensaje).toMatch(/esencial/);
    expect(c.mensaje).toMatch(/sugerencias/);
  });
  it("tampoco en el problema", () => {
    expect(evaluarTexto("ni idea", "problema").mensaje).toMatch(/no puede quedar como «No lo sé»/);
  });
  it("en características sí se puede marcar «No lo sé todavía»", () => {
    expect(evaluarTexto("no lo sé", "caracteristicas").mensaje).toMatch(/marca «No lo sé todavía»/);
  });
  it("detecta más formas de decir que no sabe", () => {
    for (const x of ["No lo sé todavía", "ni idea", "desconozco", "por confirmar"]) expect(evaluarTexto(x, "titulo").nivel).toBe("evasivo");
  });
});

describe("textos armados con la guía pero sin sentido", () => {
  it("«Esto provoca ninguno» no es una respuesta: bloquea", () => {
    const c = evaluarTexto("Actualmente nuevos equipos. Esto provoca ninguno. Lo necesitamos para para el area.", "problema", "PRODUCTO");
    expect(c.nivel).toBe("evasivo");
    expect(c.bloquea).toBe(true);
    expect(c.mensaje).toMatch(/Esto provoca ninguno/);
  });
  it("los conectores de la guía no cuentan como contenido y la palabra repetida baja la calificación", () => {
    const c = evaluarTexto("Actualmente nuevos equipos. Esto provoca retrasos. Lo necesitamos para para el area.", "problema", "PRODUCTO");
    expect(c.nivel).toBe("general");
    expect(c.consejos[0]).toMatch(/«para para» está repetido/);
  });
  it("la redacción ordenada quita la palabra repetida", () => {
    expect(ordenarRedaccion("lo necesitamos para para el area de ventas")).toBe("Lo necesitamos para el area de ventas.");
  });
  it("un problema bien explicado con la guía sigue siendo claro", () => {
    expect(evaluarTexto("Actualmente los equipos tienen 7 años y se bloquean. Esto provoca retrasos en la atención. Lo necesitamos para atender clientes.", "problema", "PRODUCTO").nivel).toBe("clara");
  });
});
