import { describe, expect, it } from "vitest";
import {
  apoyoRecomendado, cabeceraDesde, estadoInicial, evaluarLicitacion, generarDescripcion, lineasDesde, necesidadSugerida,
  preguntasCondicionales, recomendarEstudio, revisar, temasDetectados, tipoRecomendado, type EstadoAsistente,
} from "./motor";

const e = (cambios: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...cambios });
const HOY = "2026-12-14";

describe("preguntas condicionales", () => {
  it("'Necesitamos comprar computadoras' pregunta el tipo de computadoras", () => {
    const s = e({ necesidad_tipo: "PRODUCTO", titulo: "Necesitamos comprar computadoras" });
    const preguntas = preguntasCondicionales(s).flatMap((g) => g.preguntas);
    const tipo = preguntas.find((p) => p.id === "tipo_equipo");
    expect(tipo?.opciones).toEqual(["Computadoras de escritorio", "Laptops", "Estaciones de trabajo", "Equipos especializados", "No estoy seguro"]);
    expect(preguntas.some((p) => p.id === "tipo_usuarios")).toBe(true);
  });
  it("'Necesitamos contratar mantenimiento' pregunta equipos, tipo, frecuencia y proveedor actual", () => {
    const ids = preguntasCondicionales(e({ necesidad_tipo: "SERVICIO", titulo: "Necesitamos contratar mantenimiento" })).flatMap((g) => g.preguntas.map((p) => p.id));
    expect(ids).toEqual(expect.arrayContaining(["objeto_mantenimiento", "tipo_mantenimiento", "frecuencia", "proveedor_existente", "alcance", "duracion"]));
  });
  it("cada tipo de necesidad trae preguntas distintas", () => {
    const ids = (n: EstadoAsistente["necesidad_tipo"]) => preguntasCondicionales(e({ necesidad_tipo: n, titulo: "x" })).flatMap((g) => g.preguntas.map((p) => p.id));
    expect(ids("RENOVACION")).toEqual(expect.arrayContaining(["proveedor_actual", "fecha_vencimiento", "contrato_relacionado", "vigencia"]));
    expect(ids("ESTUDIO_MERCADO")).toEqual(expect.arrayContaining(["que_conocer", "objetivo_estudio", "intencion"]));
    expect(ids("PROYECTO")).toEqual(expect.arrayContaining(["objetivo", "alcance", "responsables", "beneficios", "documentacion"]));
  });
  it("detecta temas sin inventar datos", () => {
    expect(temasDetectados(e({ titulo: "Remodelación de la sala de reuniones" })).map((x) => x.id)).toContain("obra");
    expect(temasDetectados(e({ titulo: "Café para la oficina" })).map((x) => x.id)).toEqual(["cafeteria"]);
    expect(temasDetectados(e({ titulo: "Plantas decorativas para la recepción" }))).toEqual([]);
  });
});

describe("orientación y clasificación", () => {
  it("'No estoy seguro' orienta según respuestas sencillas", () => {
    expect(necesidadSugerida({ existente: "SI" })?.tipo).toBe("RENOVACION");
    expect(necesidadSugerida({ naturaleza: "INFO", existente: "NO", grande: "NO" })?.tipo).toBe("ESTUDIO_MERCADO");
    expect(necesidadSugerida({ naturaleza: "TRABAJO", existente: "NO", grande: "SI" })?.tipo).toBe("PROYECTO");
    expect(necesidadSugerida({})).toBeNull();
  });
  it("recomienda el tipo de compra y nunca licitación", () => {
    expect(tipoRecomendado(e({ necesidad_tipo: "PROYECTO" })).tipo).toBe("PROYECTO_INVERSION");
    expect(tipoRecomendado(e({ necesidad_tipo: "RENOVACION" })).tipo).toBe("RECURRENTE");
    expect(tipoRecomendado(e({ necesidad_tipo: "PRODUCTO", titulo: "Tóner para impresoras" })).tipo).toBe("RECURRENTE");
    expect(tipoRecomendado(e({ necesidad_tipo: "PRODUCTO", titulo: "Laptops" })).tipo).toBe("NO_RECURRENTE");
  });
});

describe("licitación (umbral USD 50.000)", () => {
  const producto = (precio: string) => e({ necesidad_tipo: "PRODUCTO", conocimiento_valor: "CONOCIDO", items: [{ descripcion: "Equipo", cantidad: "1", unidad: "UND", precio }] });
  it("49.999 no activa la licitación por valor", () => expect(evaluarLicitacion(producto("49999")).estado).toBe("NO_REQUIERE"));
  it("50.000 sí activa la marca de licitación", () => expect(evaluarLicitacion(producto("50000")).estado).toBe("REQUIERE"));
  it("valor desconocido queda pendiente (no se asume bajo el umbral)", () =>
    expect(evaluarLicitacion(e({ necesidad_tipo: "SERVICIO", conocimiento_valor: "DESCONOCIDO" })).estado).toBe("POR_DETERMINAR"));
  it("el valor mensual se multiplica por la duración", () =>
    expect(evaluarLicitacion(e({ necesidad_tipo: "SERVICIO", conocimiento_valor: "CONOCIDO", modalidad_valor: "MENSUAL", monto: "4500", meses: "12" })).estado).toBe("REQUIERE"));
  it("cuenta la necesidad completa si es parte de una mayor", () =>
    expect(evaluarLicitacion({ ...producto("10000"), parte_de_mayor: "SI", valor_total_necesidad: "70000" }).estado).toBe("REQUIERE"));
});

describe("recomendaciones y revisión", () => {
  it("recomienda estudio de mercado si no conoce el costo", () => {
    expect(recomendarEstudio(e({ conocimiento_valor: "DESCONOCIDO" }))).toMatch(/referencias/);
    expect(apoyoRecomendado(e({ necesidad_tipo: "PRODUCTO", conocimiento_valor: "DESCONOCIDO" }))).toEqual(expect.arrayContaining(["COTIZACIONES", "PROVEEDORES", "ESTUDIO_MERCADO"]));
  });
  it("detecta contradicciones", () => {
    const textos = revisar(e({ necesidad_tipo: "PRODUCTO", planificacion_anual: "NO", disponibilidad_presupuesto: "CONFIRMADA", conocimiento_valor: "CONOCIDO" }), HOY)
      .filter((h) => h.tipo === "contradiccion").map((h) => h.texto).join(" ");
    expect(textos).toMatch(/no estaba planificada/);
  });
  it("conocer el valor sin registrar monto ya no es solo un aviso: impide continuar", () => {
    const f = revisar(e({ necesidad_tipo: "PRODUCTO", conocimiento_valor: "CONOCIDO" }), HOY).find((h) => h.campo === "monto");
    expect(f?.tipo).toBe("falta");
    expect(f?.paso).toBe(4);
  });
  it("detecta información faltante y avisa el contrato vencido", () => {
    const h = revisar(e({ necesidad_tipo: "RENOVACION", r: { fecha_vencimiento: "2026-11-30" } }), HOY);
    expect(h.some((x) => x.tipo === "falta" && /proveedor actual/.test(x.texto))).toBe(true);
    expect(h.some((x) => x.tipo === "contradiccion" && /ya pasó/.test(x.texto))).toBe(true);
  });
  it("cerca del umbral advierte que no se puede fraccionar", () => {
    const h = revisar(e({ necesidad_tipo: "SERVICIO", conocimiento_valor: "CONOCIDO", monto: "48000" }), HOY);
    expect(h.some((x) => /dividirla/.test(x.texto))).toBe(true);
  });
});

describe("descripción y datos guardados", () => {
  it("la descripción usa solo lo respondido y marca lo pendiente", () => {
    const d = generarDescripcion(e({ necesidad_tipo: "RENOVACION", titulo: "Servicio de limpieza" }));
    expect(d).toContain("Pendiente de confirmar");
    expect(d).not.toMatch(/USD|\$/);
  });
  it("sin valor conocido las líneas van en cero y el valor queda pendiente", () => {
    const s = e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento", conocimiento_valor: "DESCONOCIDO", monto: "999" });
    expect(lineasDesde(s)).toEqual([{ descripcion: "Mantenimiento", cantidad: 1, unidad: "SERV", precio_estimado: 0 }]);
    expect(cabeceraDesde(s).pendientes_confirmar).toContain("VALOR");
  });
  it("servicio mensual: cantidad = meses", () => {
    expect(lineasDesde(e({ necesidad_tipo: "SERVICIO", titulo: "Vigilancia", conocimiento_valor: "REFERENCIAL", modalidad_valor: "MENSUAL", monto: "1200", meses: "12" })))
      .toEqual([{ descripcion: "Vigilancia", cantidad: 12, unidad: "MES", precio_estimado: 1200 }]);
  });
});

describe("compras urgentes: correo obligatorio y aprobación clasificada", () => {
  const faltas = (s: EstadoAsistente, tipos?: string[]) =>
    revisar(s, HOY, undefined, tipos?.length, tipos).filter((h) => h.tipo === "falta").map((h) => h.campo);
  const urgente = (aprobacion: string, correos: string[] = []) =>
    e({ urgente: true, correos_informar: correos, r: { ...estadoInicial().r, urg_aprobacion: aprobacion } });

  it("una compra urgente sin correos a informar no puede enviarse", () => {
    expect(faltas(urgente("EN_TRAMITE"))).toContain("correos_informar");
    expect(faltas(urgente("EN_TRAMITE", ["gerencia@empresa.com"]))).not.toContain("correos_informar");
    expect(faltas(e({ urgente: false }))).not.toContain("correos_informar");
  });
  it("si declara la aprobación de la gerencia exige un adjunto clasificado como tal", () => {
    const s = urgente("GERENCIA_GENERAL", ["gerencia@empresa.com"]);
    const avisos = (tipos: string[]) => revisar(s, HOY, undefined, tipos.length, tipos).filter((h) => h.campo === "adjuntos").map((h) => h.texto);
    expect(avisos(["OTRO"]).join(" ")).toContain("«Aprobación de la gerencia»");
    expect(avisos(["OTRO", "APROBACION_GERENCIA"])).toEqual([]);
  });
  it("si la aprobación está en trámite basta un respaldo cualquiera", () => {
    expect(faltas(urgente("EN_TRAMITE", ["gerencia@empresa.com"]), ["OTRO"])).not.toContain("adjuntos");
  });
});
