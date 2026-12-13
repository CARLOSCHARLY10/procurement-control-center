import { describe, expect, it } from "vitest";
import { estadoInicial, type EstadoAsistente } from "./motor";
import { fechasRapidas, finDeMes, numerosMencionados, sugerirCantidad, sugerirPregunta, sugerirProveedor, sugerirTitulo, sugerirUbicacion, sugerirUnidad, sugerirUsuarios, unicas } from "./autocompletar";
import { PREGUNTAS_POR_NECESIDAD, TEMAS } from "./catalogo";

const e = (c: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...c });

describe("autocompletado del ayudante de compras", () => {
  it("sin repetidos ni vacíos", () => {
    expect(unicas(["Bodega", "bodega", "", " Bódega ", "Planta"])).toEqual(["Bodega", "Planta"]);
  });
  it("toma los números que el solicitante ya mencionó, sin confundir medidas ni plazos", () => {
    expect(numerosMencionados("10 asesores comerciales", "16 GB de RAM y garantía de 3 años")).toEqual(["10"]);
  });
  it("la cantidad sugiere primero lo que ya dijo (usuarios, licencias) y luego valores frecuentes", () => {
    const s = sugerirCantidad(e({ necesidad_tipo: "PRODUCTO", usuarios: "12 asesores comerciales", r: { usuarios_licencia: "15" } }));
    expect(s.slice(0, 2)).toEqual(["12", "15"]);
    expect(s).toContain("1");
  });
  it("la cantidad siempre tiene sugerencias, aunque no haya respuestas", () => {
    expect(sugerirCantidad(estadoInicial()).length).toBeGreaterThan(3);
  });
  it("la unidad se adapta a lo que se compra", () => {
    expect(sugerirUnidad(e({ titulo: "Papel bond A4" }))[0]).toBe("RESMA");
    expect(sugerirUnidad(e({ titulo: "Tóner para impresoras" }))[0]).toBe("CAJA");
  });
  it("el título propone el tema que detectó en el problema", () => {
    expect(sugerirTitulo(e({ necesidad_tipo: "PRODUCTO", problema: "Las laptops del área están obsoletas" }))[0]).toBe("Equipos de cómputo");
  });
  it("usuarios y ubicación usan el área y el historial del solicitante", () => {
    const ctx = { areaNombre: "Comercial", historial: { ubicaciones: ["Sucursal Norte"], usuarios: ["Equipo de ventas"] } };
    const u = sugerirUsuarios(e({ items: [{ descripcion: "", cantidad: "8", unidad: "UND", precio: "" }] }), ctx);
    expect(u.slice(0, 3)).toEqual(["Personal del área Comercial", "8 personas del área Comercial", "Equipo de ventas"]);
    expect(sugerirUbicacion(ctx)[0]).toBe("Sucursal Norte");
  });
  it("no inventa proveedores: solo los que el solicitante mencionó o usó", () => {
    expect(sugerirProveedor(e({ r: { proveedor_actual: "Limpieza Integral S.A." } }), { historial: { proveedores: ["Tecno Andina"] } }))
      .toEqual(["Limpieza Integral S.A.", "Tecno Andina", "No conozco ninguno"]);
  });
  it("el alcance se arma con el título y la ubicación ya respondidos", () => {
    const s = sugerirPregunta("alcance", e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento de aires", ubicacion: "Planta 1" }));
    expect(s && "opciones" in s && s.opciones[0]).toBe("Mantenimiento de aires en Planta 1");
  });
  it("toda pregunta de texto, número o fecha del catálogo tiene sugerencias", () => {
    const preguntas = [...Object.values(PREGUNTAS_POR_NECESIDAD).flat(), ...TEMAS.flatMap((x) => x.preguntas)].filter((q) => q.tipo !== "opciones");
    const sin = preguntas.filter((q) => {
      const s = sugerirPregunta(q.id, e({ necesidad_tipo: "SERVICIO", titulo: "Servicio", problema: "Problema" }), { nombre: "Ana", areaNombre: "Comercial" }, "2026-12-14");
      return !s || ("opciones" in s ? s.opciones.length === 0 : s.fechas.length === 0);
    }).map((q) => q.id);
    expect(sin).toEqual([]);
  });
  it("fechas rápidas desde la fecha mínima", () => {
    expect(fechasRapidas("2026-12-21")[1]).toEqual(["2 semanas después", "2027-01-04"]);
    expect(finDeMes("2026-02-10")).toBe("2026-02-28");
  });
});
