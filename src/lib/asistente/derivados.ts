/*
 * Textos que el asistente arma a partir de las opciones del solicitante
 * (problema, justificación e impacto de la urgencia) y restos de un tema
 * anterior (características y criterios de otro tipo de compra).
 *
 * Regla: mientras el texto sea el que armó el asistente (o esté vacío), se
 * vuelve a armar en cuanto cambian el título, el tema o las opciones. Si el
 * solicitante lo escribió a mano, no se toca: se marca como desactualizado y
 * la pantalla le pregunta si quiere actualizarlo.
 */
import { CONOCIMIENTO, fichasDe } from "./conocimiento";
import { componerMotivo } from "./especialista";
import { componerImpacto, componerJustificacion, normalizar, temasDetectados, type EstadoAsistente } from "./motor";

type CampoDerivado = "problema" | "justificacion_urgencia" | "impacto_no_compra";

export const DERIVADOS: { campo: CampoDerivado; nombre: string; generar: (e: EstadoAsistente) => string }[] = [
  { campo: "problema", nombre: "el texto del problema", generar: componerMotivo },
  { campo: "justificacion_urgencia", nombre: "la justificación de la urgencia", generar: componerJustificacion },
  { campo: "impacto_no_compra", nombre: "el texto del impacto", generar: componerImpacto },
];

const AUTO = (c: string) => `auto_${c}`;
const DESACT = (c: string) => `desact_${c}`;

/** Quita las claves vacías para no llenar las respuestas guardadas. */
function conR(r: Record<string, string>, cambios: Record<string, string>) {
  const y = { ...r, ...cambios };
  for (const k of Object.keys(cambios)) if (!y[k]) delete y[k];
  return y;
}

/**
 * Aplica un cambio del solicitante y vuelve a armar los textos derivados que
 * no editó a mano. Los que sí editó quedan marcados como desactualizados.
 */
export function reconciliar(prev: EstadoAsistente, next: EstadoAsistente): EstadoAsistente {
  let out = aplicar(prev, next);
  // El texto armado también se usa para reconocer el tema: se repite hasta que se estabiliza
  for (let i = 0; i < 3; i++) {
    let cambio = false;
    for (const d of DERIVADOS) {
      const g = d.generar(out);
      if (out[d.campo] === out.r[AUTO(d.campo)] && out[d.campo] !== g) {
        out = { ...out, [d.campo]: g, r: conR(out.r, { [AUTO(d.campo)]: g }) };
        cambio = true;
      }
    }
    if (!cambio) break;
  }
  return out;
}

function aplicar(prev: EstadoAsistente, next: EstadoAsistente): EstadoAsistente {
  let out = next;
  for (const d of DERIVADOS) {
    const actual = prev[d.campo];
    if (next[d.campo] !== actual) {
      // Lo editó directamente: si coincide con lo armado sigue siendo automático; si no, ya no se pregunta
      out = { ...out, r: conR(out.r, { [DESACT(d.campo)]: "", [AUTO(d.campo)]: next[d.campo] === d.generar(next) ? next[d.campo] : out.r[AUTO(d.campo)] ?? "" }) };
      continue;
    }
    const g0 = d.generar(prev), g1 = d.generar(next);
    if (g0 === g1) continue;
    const automatico = !actual.trim() || actual === g0 || actual === prev.r[AUTO(d.campo)];
    if (automatico) out = { ...out, [d.campo]: g1, r: conR(out.r, { [AUTO(d.campo)]: g1, [DESACT(d.campo)]: "" }) };
    else if (g1) out = { ...out, r: conR(out.r, { [DESACT(d.campo)]: "1" }) };
  }
  return out;
}

/** Textos escritos a mano que ya no coinciden con las opciones elegidas. */
export function desactualizados(e: EstadoAsistente) {
  return DERIVADOS.filter((d) => e.r[DESACT(d.campo)] === "1" && d.generar(e) && d.generar(e) !== e[d.campo])
    .map((d) => ({ campo: d.campo, nombre: d.nombre, propuesta: d.generar(e) }));
}

/** Reemplaza el texto por el armado con las opciones actuales. */
export function actualizarDerivado(e: EstadoAsistente, campo: CampoDerivado): EstadoAsistente {
  const d = DERIVADOS.find((x) => x.campo === campo)!;
  const g = d.generar(e);
  return { ...e, [campo]: g, r: conR(e.r, { [AUTO(campo)]: g, [DESACT(campo)]: "" }) };
}

/** Conserva el texto escrito a mano y deja de preguntar. */
export function mantenerDerivado(e: EstadoAsistente, campo: CampoDerivado): EstadoAsistente {
  return { ...e, r: conR(e.r, { [DESACT(campo)]: "" }) };
}

const partes = (texto: string) => texto.split(/\n|;/).map((x) => x.replace(/^\s*[-•*]\s*/, "").trim().replace(/\.$/, "")).filter(Boolean);

export type Restos = { campo: "caracteristicas" | "criterios_aceptacion"; nombre: string; lineas: string[]; temas: string[] };

/**
 * Datos que se eligieron para otro tipo de compra y ya no corresponden al
 * tema actual (por ejemplo, «Modalidad: Presencial» de una capacitación que
 * luego se cambió a mobiliario).
 */
export function restosDeOtroTema(e: EstadoAsistente, extrasCriterios: readonly string[] = []): Restos[] {
  const actuales = new Set(fichasDe(temasDetectados(e)).map((f) => f.tema));
  const otras = CONOCIMIENTO.filter((f) => !actuales.has(f.tema));
  const vigentes = CONOCIMIENTO.filter((f) => actuales.has(f.tema));
  const atributosVigentes = new Set(vigentes.flatMap((f) => f.atributos.map((a) => normalizar(a.nombre))));
  const criteriosVigentes = new Set([...vigentes.flatMap((f) => f.criterios), ...extrasCriterios].map(normalizar));
  const restos: Restos[] = [];

  const temasC = new Set<string>();
  const lineasC = partes(e.caracteristicas).filter((l) => {
    const nombre = normalizar(l.split(":")[0] ?? "");
    if (!l.includes(":") || atributosVigentes.has(nombre)) return false;
    const f = otras.find((x) => x.atributos.some((a) => normalizar(a.nombre) === nombre && a.opciones.some((o) => normalizar(l).endsWith(normalizar(o)))));
    if (f) temasC.add(f.tema);
    return !!f;
  });
  if (lineasC.length) restos.push({ campo: "caracteristicas", nombre: "Características", lineas: lineasC, temas: [...temasC] });

  const temasA = new Set<string>();
  const lineasA = partes(e.criterios_aceptacion).filter((l) => {
    if (criteriosVigentes.has(normalizar(l))) return false;
    const f = otras.find((x) => x.criterios.some((c) => normalizar(c) === normalizar(l)));
    if (f) temasA.add(f.tema);
    return !!f;
  });
  if (lineasA.length) restos.push({ campo: "criterios_aceptacion", nombre: "Criterios de aceptación", lineas: lineasA, temas: [...temasA] });
  return restos;
}

/** Quita del campo las líneas que eran de otro tema. */
export function quitarRestos(e: EstadoAsistente, campo: Restos["campo"], lineas: string[]): EstadoAsistente {
  const quitar = new Set(lineas.map(normalizar));
  const quedan = partes(e[campo]).filter((l) => !quitar.has(normalizar(l)));
  const texto = !quedan.length ? "" : campo === "caracteristicas" ? `${quedan.join("; ")}.`
    : `${quedan.map((l, i) => (i === 0 ? l.charAt(0).toUpperCase() + l.slice(1) : l.charAt(0).toLowerCase() + l.slice(1))).join("; ")}.`;
  return { ...e, [campo]: texto };
}
