import { describe, expect, it } from "vitest";
import { estadoInicial, lineasDesde, montoTotal, revisar, textoCantidad, type EstadoAsistente } from "./motor";
import { atributosPendientes, componerMotivo, requisitosMinimos } from "./especialista";
import { evaluarTexto } from "./calidad";
import { fijarAtributo } from "./conocimiento";
import { informeSolicitud } from "./correo";

const e = (c: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...c });
const HOY = "2026-12-14";

describe("motivo de la compra", () => {
  it("arma el problema con el motivo, lo que pasa y el impacto", () => {
    const s = e({ titulo: "Laptops", r: { motivo: "REPOSICION", motivo_situacion: "tiene más de 5 años de uso|falla con frecuencia", motivo_impacto: "se retrasa la atención a clientes" } });
    expect(componerMotivo(s)).toBe("Se requiere reemplazar lo que se usa actualmente (Laptops): tiene más de 5 años de uso y falla con frecuencia. Si no se atiende, se retrasa la atención a clientes.");
  });
  it("el texto armado pasa la revisión de claridad", () => {
    const s = e({ titulo: "Servicio de limpieza", r: { motivo: "CONTRATO", motivo_situacion: "el contrato actual vence pronto", motivo_impacto: "el personal no puede trabajar con normalidad" } });
    expect(evaluarTexto(componerMotivo(s), "problema", "SERVICIO").bloquea).toBe(false);
  });
});

describe("cantidad en todos los tipos de solicitud", () => {
  it("cotización de precios pide cuántas unidades cotizar", () => {
    const s = e({ necesidad_tipo: "ESTUDIO_MERCADO", titulo: "Precios de laptops" });
    expect(revisar(s, HOY).find((h) => h.campo === "cantidad")?.texto).toMatch(/cuántas unidades quieres cotizar/);
  });
  it("un servicio pide la cantidad o volumen", () => {
    const s = e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento de aires" });
    expect(revisar(s, HOY).some((h) => h.campo === "volumen")).toBe(true);
    const ok = e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento de aires", r: { volumen_cantidad: "4", volumen_unidad: "equipos" } });
    expect(revisar(ok, HOY).some((h) => h.campo === "volumen")).toBe(false);
    expect(textoCantidad(ok)).toBe("4 equipos");
  });
  it("en un proyecto el volumen es opcional", () => {
    expect(revisar(e({ necesidad_tipo: "PROYECTO" }), HOY).some((h) => h.campo === "volumen")).toBe(false);
  });
  it("cotización de precios: líneas y valor por ítem", () => {
    const s = e({ necesidad_tipo: "ESTUDIO_MERCADO", titulo: "Laptops", conocimiento_valor: "REFERENCIAL", items: [{ descripcion: "Laptop", cantidad: "10", unidad: "UND", precio: "900" }] });
    expect(montoTotal(s)).toBe(9000);
    expect(lineasDesde(s)).toEqual([{ descripcion: "Laptop", cantidad: 10, unidad: "UND", precio_estimado: 900 }]);
  });
  it("respeta el monto global de un borrador anterior de cotización", () => {
    const s = e({ necesidad_tipo: "ESTUDIO_MERCADO", titulo: "Laptops", conocimiento_valor: "REFERENCIAL", monto: "5000", items: [{ descripcion: "", cantidad: "", unidad: "UND", precio: "" }] });
    expect(montoTotal(s)).toBe(5000);
    expect(lineasDesde(s)[0].precio_estimado).toBe(5000);
  });
  it("el servicio lleva el volumen en la línea y en el informe por correo", () => {
    const s = e({ necesidad_tipo: "SERVICIO", titulo: "Mantenimiento de aires", r: { volumen_cantidad: "4", volumen_unidad: "equipos" } });
    expect(lineasDesde(s)[0].descripcion).toBe("Mantenimiento de aires (4 equipos)");
    expect(informeSolicitud(s, { codigo: null, empresa: "Grupo", solicitante: "Ana", area: null, categoria: null, criterioUrgencia: null, licitacion: "—", total: 0, adjuntos: 0, url: null, fechaEnvio: HOY }).texto).toMatch(/Cantidad: 4 equipos/);
  });
});

describe("requisitos mínimos como un especialista", () => {
  const base = e({
    necesidad_tipo: "PRODUCTO", titulo: "Laptops para asesores", problema: "Los equipos actuales tienen más de 6 años y fallan.",
    usuarios: "10 asesores comerciales", uso: "Atención a clientes", ubicacion: "Oficina matriz", fecha_requerida: "2027-01-15",
    items: [{ descripcion: "Laptop", cantidad: "10", unidad: "UND", precio: "" }],
    caracteristicas: fijarAtributo(fijarAtributo("", "Memoria RAM", "16 GB"), "Garantía", "3 años en sitio"),
    criterios_aceptacion: "Equipos nuevos con la configuración solicitada.",
  });
  it("ordena la necesidad en secciones con lo respondido", () => {
    const { secciones } = requisitosMinimos(base);
    const v = Object.fromEntries(secciones.map((x) => [x.titulo, x.valor]));
    expect(v["1. Qué se requiere"]).toBe("Laptops para asesores — 10 UND de Laptop");
    expect(v["4. Requisitos técnicos mínimos"]).toMatch(/Memoria RAM: 16 GB; Garantía: 3 años en sitio/);
    expect(v["5. Entrega"]).toBe("Lugar: Oficina matriz. Para el 15/01/2027");
    expect(v["7. Documentos de respaldo"]).toMatch(/Especificación del área de Sistemas/);
  });
  it("recomienda lo que un comprador definiría y no inventa valores", () => {
    const { recomendaciones } = requisitosMinimos(base);
    expect(recomendaciones.some((r) => /almacenamiento/.test(r))).toBe(true);
    expect(recomendaciones.some((r) => /memoria ram/.test(r))).toBe(false);
    expect(atributosPendientes(base).map((a) => a.nombre)).not.toContain("Garantía");
  });
  it("marca como pendiente lo que falta", () => {
    const { secciones, recomendaciones } = requisitosMinimos(e({ necesidad_tipo: "PRODUCTO", titulo: "Sillas" }));
    expect(secciones.find((x) => x.titulo.startsWith("1."))!.valor).toBe("Sillas");
    expect(secciones.find((x) => x.titulo.startsWith("2."))!.valor).toBeNull();
    expect(recomendaciones[0]).toMatch(/cantidad/);
  });
});
