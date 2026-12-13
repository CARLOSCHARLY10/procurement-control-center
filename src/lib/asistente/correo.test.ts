import { describe, expect, it } from "vitest";
import { correoValido, dominioPermitido, dominiosConfigurados, informeSolicitud, separarCorreos } from "./correo";
import { bloqueosDelPaso, componerImpacto, componerJustificacion, estadoInicial, revisar, type EstadoAsistente } from "./motor";
import { evaluarTexto } from "./calidad";

const e = (c: Partial<EstadoAsistente>): EstadoAsistente => ({ ...estadoInicial(), ...c });
const ctx = { codigo: "SOL-2026-000123", empresa: "Grupo Consenso", solicitante: "Ana Torres", area: "Comercial", categoria: "Mantenimiento",
  criterioUrgencia: "Operación detenida", licitacion: "No requiere licitación por valor.", total: 1200, adjuntos: 2, url: "https://x.test/solicitudes/1", fechaEnvio: "13/12/2026" };

describe("urgencia por opciones, sin corchetes", () => {
  const s = e({ urgente: true, r: { urg_hecho: "FALLA_EQUIPO", urg_fecha: "2026-12-11", urg_detalle: "bomba de agua principal", urg_detecto: "el jefe de mantenimiento", urg_respaldo: "Informe técnico",
    urg_efecto: "OPERACION", urg_limite: "2026-12-18", urg_afecta: "40 operarios de la línea 2" } });
  it("arma la justificación y el impacto con lo elegido", () => {
    expect(componerJustificacion(s)).toBe("El 11/12/2026 falló un equipo crítico (bomba de agua principal). Lo reportó el jefe de mantenimiento. Respaldo: informe técnico.");
    expect(componerImpacto(s)).toBe("Si no llega antes del 18/12/2026, se detiene la operación, afectando a 40 operarios de la línea 2.");
  });
  it("los textos armados son claros", () => {
    expect(evaluarTexto(componerJustificacion(s), "justificacion_urgencia").nivel).toBe("clara");
    expect(evaluarTexto(componerImpacto(s), "impacto_no_compra").bloquea).toBe(false);
  });
  it("sin elegir qué pasó no arma nada (no inventa)", () => {
    expect(componerJustificacion(e({ urgente: true }))).toBe("");
  });
  it("pide la aprobación de la Gerencia General o Financiera", () => {
    const f = bloqueosDelPaso(e({ urgente: true }), "2026-12-13", 3).find((b) => b.campo === "urg_aprobacion");
    expect(f?.texto).toMatch(/Gerencia General o Financiera/);
    expect(bloqueosDelPaso(e({ urgente: true, r: { urg_aprobacion: "EN_TRAMITE" } }), "2026-12-13", 3).some((b) => b.campo === "urg_aprobacion")).toBe(false);
    expect(revisar(e({ urgente: true, r: { urg_aprobacion: "GERENCIA_GENERAL" } }), "2026-12-13").some((h) => /aprobación de la gerencia/.test(h.texto))).toBe(true);
  });
});

describe("correos a informar", () => {
  it("valida y separa direcciones", () => {
    expect(separarCorreos("a@x.com; b@y.com, c@z.com\nd")).toEqual(["a@x.com", "b@y.com", "c@z.com", "d"]);
    expect(correoValido(" Gerente@GrupoConsenso.com ")).toBe("gerente@grupoconsenso.com");
    expect(correoValido("sin-arroba")).toBeNull();
    expect(correoValido("a@b")).toBeNull();
    expect(correoValido("x<y>@a.com")).toBeNull();
  });
  it("solo dominios corporativos configurados", () => {
    const d = dominiosConfigurados(" @GrupoConsenso.com, consenso.ec ");
    expect(d).toEqual(["grupoconsenso.com", "consenso.ec"]);
    expect(dominioPermitido("gg@grupoconsenso.com", d)).toBe(true);
    expect(dominioPermitido("gf@quito.consenso.ec", d)).toBe(true);
    expect(dominioPermitido("alguien@gmail.com", d)).toBe(false);
    expect(dominioPermitido("x@grupoconsenso.com.evil.io", d)).toBe(false);
    expect(dominioPermitido("x@grupoconsenso.com", [])).toBe(false);
  });
  it("el informe usa solo las respuestas y escapa el HTML", () => {
    const s = e({ titulo: "Mantenimiento <b>urgente</b> de bomba", necesidad_tipo: "SERVICIO", tipo_compra: "NO_RECURRENTE", urgente: true,
      justificacion_urgencia: "El 11/12/2026 falló un equipo crítico.", impacto_no_compra: "Se detiene la operación.", r: { urg_aprobacion: "GERENCIA_FINANCIERA" } });
    const i = informeSolicitud(s, ctx);
    expect(i.asunto).toBe("[URGENTE] Solicitud de compra SOL-2026-000123: Mantenimiento <b>urgente</b> de bomba");
    expect(i.texto).toContain("Aprobación de la alta gerencia: Sí, de la Gerencia Financiera");
    expect(i.texto).toMatch(/Valor estimado: .*1.200,00/);
    expect(i.texto).toContain("No autoriza la contratación");
    expect(i.html).not.toContain("<b>urgente</b>");
    expect(i.html).toContain("&lt;b&gt;urgente&lt;/b&gt;");
    expect(i.html).toContain("Gerencia General o de la Gerencia Financiera");
  });
});
