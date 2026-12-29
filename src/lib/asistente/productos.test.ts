import { describe, expect, it } from "vitest";
import { estadoInicial, temasDetectados, type EstadoAsistente } from "./motor";
import { opcionesParaTitulo, productosReconocidos, PRODUCTOS, singular } from "./productos";
import { sugerirTitulo } from "./autocompletar";
import { fichasDe } from "./conocimiento";
import { TEMAS } from "./catalogo";

const e = (c: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...c });

describe("reconoce la palabra que se escribe", () => {
  it("«MESAS» propone tipos de mesa en lugar de los ejemplos genéricos", () => {
    const s = sugerirTitulo(e({ necesidad_tipo: "PRODUCTO", titulo: "MESAS" }));
    expect(s[0]).toBe("Mesas de reunión");
    expect(s).toContain("Mesas plegables");
    expect(s).not.toContain("Laptops");
  });
  it("reconoce por el inicio de la palabra mientras escribe", () => {
    expect(productosReconocidos("mes").map((p) => p.nombre)).toContain("Mesas");
    expect(productosReconocidos("impre").map((p) => p.nombre)).toContain("Impresoras");
    expect(opcionesParaTitulo("tone")[0]).toBe("Tóner para impresoras láser");
  });
  it("sin tildes, mayúsculas ni plural", () => {
    expect(singular("Impresoras")).toBe("impresora");
    expect(singular("monitores")).toBe("monitor");
    expect(singular("luces")).toBe("luz");
    expect(opcionesParaTitulo("TONER")).toContain("Cartuchos de tinta para impresoras");
    expect(opcionesParaTitulo("camaras")).toContain("Cámaras de seguridad");
  });
  it("no confunde «mesa de ayuda» con mobiliario en las preguntas", () => {
    expect(temasDetectados(e({ titulo: "Soporte de mesa de ayuda" })).some((t) => t.id === "mobiliario")).toBe(false);
    expect(temasDetectados(e({ titulo: "Mesas de reunión" })).some((t) => t.id === "mobiliario")).toBe(true);
  });
  it("palabras que no reconoce mantienen las sugerencias habituales", () => {
    expect(sugerirTitulo(e({ necesidad_tipo: "PRODUCTO", titulo: "xyzw" }))).toContain("Laptops");
  });
  it("con dos productos posibles ofrece ambos nombres", () => {
    const s = opcionesParaTitulo("sillas y mesas");
    expect(s).toEqual(expect.arrayContaining(["Mesas", "Sillas"]));
  });
});

describe("cada opción lleva a preguntas acordes", () => {
  it("todas las opciones se reconocen con el tema de su producto", () => {
    const sinTema: string[] = [];
    for (const p of PRODUCTOS) {
      expect(TEMAS.some((t) => t.id === p.tema)).toBe(true);
      for (const v of [p.nombre, ...p.variantes]) if (!temasDetectados(e({ titulo: v })).some((t) => t.id === p.tema)) sinTema.push(`${v} → ${p.tema}`);
    }
    expect(sinTema).toEqual([]);
  });
  it("una opción no trae preguntas de otro tema (salvo el mantenimiento de algo concreto)", () => {
    const multi = PRODUCTOS.flatMap((p) => [p.nombre, ...p.variantes])
      .filter((v) => temasDetectados(e({ titulo: v })).length > 1);
    expect(multi).toEqual(["Mantenimiento de vehículos", "Mantenimiento de aires acondicionados"]);
  });
  it("«computadoras de escritorio» no se confunde con mobiliario", () => {
    expect(temasDetectados(e({ titulo: "Computadoras de escritorio" })).map((t) => t.id)).toEqual(["computadoras"]);
  });
  it("al elegir «Mesas de reunión», las características ofrecen tipos de mesa", () => {
    const fichas = fichasDe(temasDetectados(e({ titulo: "Mesas de reunión" })));
    expect(fichas[0].atributos.find((a) => a.nombre === "Tipo")?.opciones).toContain("Mesa de reunión");
  });
  it("las opciones no incluyen marcas ni precios", () => {
    const todo = PRODUCTOS.flatMap((p) => [p.nombre, ...p.variantes]).join(" ");
    expect(todo).not.toMatch(/\$|USD|\d+[.,]\d{2}/);
  });
});
