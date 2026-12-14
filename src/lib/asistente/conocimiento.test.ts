import { describe, expect, it } from "vitest";
import { CONOCIMIENTO, fichasDe, fijarAtributo, valorAtributo } from "./conocimiento";
import { MULETILLAS, TEMAS } from "./catalogo";
import { estadoInicial, temasDetectados } from "./motor";
import { sugerirPregunta, sugerirUnidad } from "./autocompletar";
import { evaluarTexto } from "./calidad";

const detectar = (texto: string) => temasDetectados({ titulo: texto, problema: "", uso: "", caracteristicas: "" }).map((x) => x.id);

describe("base de conocimiento de Compras", () => {
  it("cada tema reconocido tiene su ficha y cada ficha corresponde a un tema", () => {
    const temas = TEMAS.map((x) => x.id).sort();
    expect(CONOCIMIENTO.map((f) => f.tema).sort()).toEqual(temas);
  });
  it("cubre las categorías habituales de compras indirectas", () => {
    for (const id of ["computadoras", "mantenimiento", "mobiliario", "limpieza", "utiles", "software", "seguridad", "vehiculos", "eventos", "consultoria"])
      expect(CONOCIMIENTO.some((f) => f.tema === id)).toBe(true);
  });
  it("sin opciones vacías ni repetidas, y con criterios, unidades y documentos", () => {
    for (const f of CONOCIMIENTO) {
      expect(f.atributos.length).toBeGreaterThan(2);
      expect(f.criterios.length).toBeGreaterThan(1);
      expect(f.unidades.length).toBeGreaterThan(0);
      expect(f.adjuntos.length).toBeGreaterThan(0);
      for (const a of f.atributos) {
        expect(a.opciones.length).toBeGreaterThan(1);
        expect(new Set(a.opciones).size).toBe(a.opciones.length);
        for (const o of a.opciones) expect(o.trim().length).toBeGreaterThan(0);
      }
    }
  });
  it("no incluye precios ni montos", () => {
    const todo = JSON.stringify(CONOCIMIENTO);
    expect(todo).not.toMatch(/\$|USD|precio de \d/i);
  });
  it("elegir una opción no hace aparecer un tema distinto", () => {
    for (const f of CONOCIMIENTO)
      for (const a of f.atributos)
        for (const o of a.opciones) {
          const otros = detectar(`${a.nombre}: ${o}`).filter((id) => id !== f.tema);
          expect(otros, `${f.tema} → ${a.nombre}: ${o}`).toEqual([]);
        }
  });
  it("las frases rápidas generales no activan temas por error", () => {
    const frases = [...MULETILLAS.problema, ...MULETILLAS.uso, ...MULETILLAS.usuarios];
    expect(frases.filter((x) => detectar(x).length)).toEqual([]);
  });
  it("reconoce los nuevos temas", () => {
    expect(detectar("Resmas de papel A4")).toContain("utiles");
    expect(detectar("Coffee break para el evento de fin de año")).toContain("eventos");
    expect(detectar("Consultoría para levantamiento de procesos")).toContain("consultoria");
    expect(detectar("Laptops para asesores comerciales")).toEqual(["computadoras"]);
  });
  it("escribe y reemplaza «Atributo: opción» en las características", () => {
    let t = fijarAtributo("Garantía mínima de 1 año.", "Memoria RAM", "16 GB");
    expect(t).toBe("Garantía mínima de 1 año; Memoria RAM: 16 GB.");
    t = fijarAtributo(t, "Memoria RAM", "32 GB");
    expect(t).toBe("Garantía mínima de 1 año; Memoria RAM: 32 GB.");
    expect(valorAtributo(t, "memoria ram")).toBe("32 GB");
    expect(fijarAtributo(t, "Memoria RAM", "32 GB")).toBe("Garantía mínima de 1 año.");
  });
  it("las fichas del tema detectado alimentan la unidad y el alcance", () => {
    const e = { ...estadoInicial(), necesidad_tipo: "SERVICIO" as const, titulo: "Servicio de limpieza de oficinas" };
    expect(fichasDe(temasDetectados(e)).map((f) => f.tema)).toEqual(["limpieza"]);
    expect(sugerirUnidad(e)[0]).toBe("MES");
    const s = sugerirPregunta("alcance", e);
    expect(s && "opciones" in s && s.opciones).toContain("Limpieza de vidrios");
  });
  it("las características armadas con las opciones pasan la revisión de claridad", () => {
    for (const f of CONOCIMIENTO) {
      const texto = f.atributos.slice(0, 3).reduce((t, a) => fijarAtributo(t, a.nombre, a.opciones[0]), "");
      const c = evaluarTexto(texto, "caracteristicas", "PRODUCTO");
      expect(c.bloquea, `${f.tema}: ${texto} → ${c.nivel}`).toBe(false);
      const crit = evaluarTexto(f.criterios.slice(0, 2).join("; "), "criterios_aceptacion", "PRODUCTO");
      expect(crit.bloquea, `${f.tema} criterios → ${crit.nivel}`).toBe(false);
    }
  });
});
