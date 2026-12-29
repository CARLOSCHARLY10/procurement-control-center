"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  APOYOS, APROBACION_URGENCIA, MULETILLAS, CRITERIOS_RAPIDOS, EFECTOS_URGENCIA, EJEMPLOS, HECHOS_URGENCIA, MENSAJE_APROBACION_URGENCIA, RESPALDOS_URGENCIA, EMPRESA, MENSAJES_PRESUPUESTO, NECESIDADES, NOMBRE_APOYO, NOMBRE_NECESIDAD, OPCIONES_DISPONIBILIDAD,
  OPCIONES_PLANIFICACION, OPCIONES_VALOR, ORIENTACION, UNIDADES, type NecesidadTipo, type Pregunta,
} from "@/lib/asistente/catalogo";
import {
  apoyoRecomendado, declaraAprobacion, bloqueosDelPaso, componerImpacto, componerJustificacion, estadoInicial, nombreAprobacionUrgencia, OBLIGATORIAS, primeraEtapaIncompleta, evaluarLicitacion, generarDescripcion, generarEspecificaciones, montoTotal, necesidadSugerida, normalizar,
  pendientesDeConfirmar, preguntasCondicionales, CON_ITEMS, CON_VOLUMEN, VOLUMEN_OBLIGATORIO, textoCantidad, recomendarEstudio, revisar, temasDetectados, tipoRecomendado, type EstadoAsistente, type Hallazgo,
} from "@/lib/asistente/motor";
import { diasCompra, fechaLegible, sumarDiasHabiles, type CategoriaFicha, type CriterioPrioridad, type Plazo } from "@/lib/plazos";
import { dinero } from "@/lib/solicitudes";
import { TEMAS } from "@/lib/asistente/catalogo";
import { enviarAsistente, guardarAsistente } from "./acciones";
import { AdjuntosAsistente } from "./AdjuntosAsistente";
import { GuiaTexto } from "./GuiaTexto";
import { CAMPOS_CON_NO_SE } from "@/lib/asistente/calidad";
import { fichasDe, fijarAtributo, valorAtributo, type FichaTema } from "@/lib/asistente/conocimiento";
import { actualizarDerivado, desactualizados, mantenerDerivado, quitarRestos, reconciliar, restosDeOtroTema } from "@/lib/asistente/derivados";
import { ejemploDelTema, IMPACTOS, MOTIVOS, requisitosMinimos, situacionesDisponibles, situacionesElegidas } from "@/lib/asistente/especialista";
import { ideasConPalabra, productosReconocidos } from "@/lib/asistente/productos";
import { fechasRapidas, MESES_FRECUENTES, PARTIDAS, REFERENCIAS_MONTO, sugerirAfectados, sugerirCantidad, sugerirDescripcionItem, sugerirDetalleUrgencia, sugerirMedida, sugerirPregunta, sugerirProveedor, sugerirReporto, sugerirTitulo, sugerirUbicacion, sugerirUnidad, sugerirUso, sugerirUsuarios, sumarDias, type ContextoAutocompletar } from "@/lib/asistente/autocompletar";
import { CorreosInformar } from "./CorreosInformar";
import { informeSolicitud } from "@/lib/asistente/correo";

type Centro = { id: string; nombre: string; area_id: string | null };

const ETAPAS = ["¿Qué necesitas?", "Tu necesidad", "Tipo y plazo", "Presupuesto", "Apoyo de Compras", "Adjuntos", "Resumen"];
const TIPOS = {
  RECURRENTE: { nombre: "Compra recurrente", detalle: "Se compra con frecuencia, con proveedores y precios conocidos.", ejemplos: "Útiles de oficina, tóner, insumos de limpieza, repuestos habituales, servicios mensuales." },
  NO_RECURRENTE: { nombre: "Compra no recurrente", detalle: "Compra puntual o nueva: hay que buscar proveedores, cotizar y comparar.", ejemplos: "Laptops para un área, una silla especial, un mantenimiento correctivo." },
  PROYECTO_INVERSION: { nombre: "Proyecto / inversión", detalle: "Iniciativa con objetivo propio, etapas o inversión que requiere evaluación.", ejemplos: "Remodelación de oficinas, nuevo sistema, automatización de bodega." },
} as const;
const clase = "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

const TITULO_POR_NECESIDAD: Record<NecesidadTipo, [string, string]> = {
  PRODUCTO: ["¿Qué producto o equipo necesitas?", "Ej.: Laptops para asesores comerciales"],
  SERVICIO: ["¿Qué servicio necesitas contratar?", "Ej.: Mantenimiento de aires acondicionados"],
  RENOVACION: ["¿Qué contrato o servicio quieres renovar?", "Ej.: Servicio de limpieza de la oficina matriz"],
  ESTUDIO_MERCADO: ["¿De qué producto o servicio quieres conocer precios?", "Ej.: Sistemas de videovigilancia para bodegas"],
  COMPARAR_OFERTAS: ["¿Qué se está cotizando?", "Ej.: Capacitación en Excel avanzado"],
  PROYECTO: ["¿Cómo se llama el proyecto o qué compra incluye?", "Ej.: Estanterías y lectores para la bodega central"],
  OTRO: ["¿Qué necesitas?", "Descríbelo con tus palabras"],
};

/** Agrega una frase a un texto, separada por punto y coma, terminando en punto. */
function agregarFrase(texto: string, frase: string) {
  const base = texto.trim().replace(/[.;,\s]+$/, "");
  return base ? `${base}; ${frase.charAt(0).toLowerCase()}${frase.slice(1)}.` : `${frase}.`;
}
/** Agrega una oración completa a un texto. */
function agregarOracion(texto: string, frase: string) {
  const base = texto.trim().replace(/[;,\s]+$/, "");
  return base ? `${base.replace(/\.?$/, ".")} ${frase}.` : `${frase}.`;
}

/** Frases rápidas de un clic: el solicitante elige y luego puede editar. */
function Rapidas({ opciones, elegir, ocultar = "", etiqueta = "Rápido:" }: { opciones: readonly string[]; elegir: (v: string) => void; ocultar?: string; etiqueta?: string }) {
  const ya = normalizar(ocultar);
  const visibles = opciones.filter((o) => !ya.includes(normalizar(o)));
  if (!opciones.length) return null;
  if (!visibles.length) return <p className="text-xs text-emerald-700" data-rapidas>✓ Ya usaste todas las sugerencias de este campo.</p>;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs" data-rapidas>
      <span className="text-slate-500">{etiqueta}</span>
      {visibles.map((o) => (
        <button key={o} type="button" onClick={() => elegir(o)} className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-slate-700 hover:border-blue-400 hover:text-blue-800">+ {o}</button>
      ))}
    </div>
  );
}

function FechasRapidas({ opciones, elegir, valor = "" }: { opciones: [string, string][]; elegir: (v: string) => void; valor?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs" data-rapidas>
      <span className="text-slate-500">Rápido:</span>
      {opciones.map(([etiqueta, fecha]) => (
        <button key={etiqueta} type="button" aria-pressed={valor === fecha} onClick={() => elegir(fecha)}
          className={`rounded-full border px-2 py-0.5 ${valor === fecha ? "border-blue-500 bg-blue-50 text-blue-800" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"}`}>
          + {etiqueta} ({fecha.split("-").reverse().join("/")})
        </button>
      ))}
    </div>
  );
}

/** Ayuda bajo la lista de faltantes: «No lo sé todavía» solo donde se admite; en los esenciales, las sugerencias. */
function ayudaFaltantes(campos: (string | undefined)[]): string {
  const PRESUPUESTO = new Set(["planificacion", "conocimiento", "disponibilidad"]);
  const conNoSe = campos.some((c) => c && CAMPOS_CON_NO_SE.has(c));
  const presupuesto = campos.some((c) => c && PRESUPUESTO.has(c));
  const esenciales = campos.some((c) => !c || (!CAMPOS_CON_NO_SE.has(c) && !PRESUPUESTO.has(c)));
  return [
    esenciales ? "Usa las sugerencias de un clic (+ …) debajo de cada campo: los datos esenciales no pueden quedar como «No lo sé»." : "",
    conNoSe ? "En características, ubicación, criterios de aceptación o vencimiento puedes marcar «No lo sé todavía» y Compras te ayudará." : "",
    presupuesto ? "En el presupuesto puedes responder que no conoces el valor o que aún no se ha evaluado." : "",
  ].filter(Boolean).join(" ");
}

/** Opciones técnicas típicas del tema detectado: cada clic escribe «Atributo: opción» en las características. */
function EspecificacionesTema({ fichas, nombres, valor, cambiar }: { fichas: FichaTema[]; nombres: Map<string, string>; valor: string; cambiar: (v: string) => void }) {
  if (!fichas.length) return null;
  return (
    <div className="space-y-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3" data-especificaciones>
      {fichas.map((f) => (
        <div key={f.tema} className="space-y-1.5">
          <p className="text-xs font-semibold text-blue-900">🔧 Opciones técnicas típicas para {nombres.get(f.tema)?.toLowerCase()}: elige las que apliquen (un segundo clic la quita). Puedes editar el texto.</p>
          {f.atributos.map((a) => {
            const elegido = valorAtributo(valor, a.nombre);
            return (
              <div key={a.nombre} className="flex flex-wrap items-center gap-1.5 text-xs" role="group" aria-label={a.nombre}>
                <span className="min-w-28 font-medium text-slate-700" title={a.ayuda}>{a.nombre}:</span>
                {a.opciones.map((o) => {
                  const activo = elegido !== null && normalizar(elegido) === normalizar(o);
                  return (
                    <button key={o} type="button" aria-pressed={activo} onClick={() => cambiar(fijarAtributo(valor, a.nombre, o))}
                      className={`rounded-full border px-2 py-0.5 ${activo ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"}`}>{o}</button>
                  );
                })}
                {a.ayuda && <span className="text-slate-500">· {a.ayuda}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Pregunta si se actualiza un texto escrito a mano cuando cambian las opciones que lo originaron. */
function TextoDesactualizado({ nombre, propuesta, actualizar, mantener }: { nombre: string; propuesta: string; actualizar: () => void; mantener: () => void }) {
  return (
    <div role="status" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-desactualizado>
      <p>Cambiaste el título, el tema o las opciones, pero {nombre} lo escribiste tú y ya no coincide. ¿Lo actualizo?</p>
      <p className="rounded bg-white/70 p-2 text-slate-800">«{propuesta}»</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={actualizar} className="rounded-lg bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800">Actualizar el texto</button>
        <button type="button" onClick={mantener} className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Mantener el mío</button>
      </div>
    </div>
  );
}

/** Datos elegidos para otro tipo de compra que ya no corresponden al tema actual. */
function RestosOtroTema({ restos, nombres, quitar }: { restos: ReturnType<typeof restosDeOtroTema>[number] | undefined; nombres: Map<string, string>; quitar: () => void }) {
  if (!restos) return null;
  const temas = restos.temas.map((t) => (nombres.get(t) ?? TEMAS.find((x) => x.id === t)?.nombre ?? t).toLowerCase()).join(" y ");
  return (
    <div role="status" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" data-restos>
      <p>Estos datos eran para {temas} y no corresponden a lo que necesitas ahora:</p>
      <ul className="list-disc pl-5 text-slate-800">{restos.lineas.map((l) => <li key={l}>{l}</li>)}</ul>
      <button type="button" onClick={quitar} className="rounded-lg bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800">Quitarlos</button>
    </div>
  );
}

/** Requisitos mínimos armados con las respuestas, como los ordenaría un especialista de Compras. */
function RequisitosMinimos({ e, titulo = "Requisitos mínimos de tu requerimiento" }: { e: EstadoAsistente; titulo?: string }) {
  const { secciones, recomendaciones, completos } = requisitosMinimos(e);
  return (
    <section className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 shadow-sm" aria-label="Requisitos mínimos" data-requisitos>
      <div>
        <h2 className="font-semibold text-slate-900">🧾 {titulo}</h2>
        <p className="text-xs text-slate-600">Así lo ordenaría un especialista de Compras, solo con tus respuestas ({completos} de {secciones.length} secciones completas). Revísalo: tú confirmas todo.</p>
      </div>
      <dl className="space-y-2 text-sm">
        {secciones.map((x) => (
          <div key={x.titulo}>
            <dt className="font-medium text-slate-800">{x.valor ? "✓" : "○"} {x.titulo}</dt>
            <dd className="pl-5 text-slate-700">
              {!x.valor ? <span className="rounded bg-amber-100 px-1.5 text-xs font-medium text-amber-900">Pendiente de confirmar</span>
                : x.lista && x.lista.length > 1 ? <ul className="list-disc pl-4">{x.lista.map((l) => <li key={l}>{l}</li>)}</ul>
                : x.valor}
            </dd>
          </div>
        ))}
      </dl>
      {recomendaciones.length > 0 && (
        <div className="rounded-lg border border-blue-200 bg-white p-3 text-sm" data-recomendaciones>
          <p className="font-medium text-blue-900">💡 Para que la necesidad quede clara, un especialista también definiría:</p>
          <ul className="mt-1 list-disc pl-5 text-slate-700">{recomendaciones.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </section>
  );
}

function Marca({ opcional, recomendado }: { opcional?: boolean; recomendado?: boolean }) {
  if (recomendado) return <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">Recomendado</span>;
  return opcional
    ? <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Opcional</span>
    : <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Obligatorio</span>;
}

/** Mensajes de lo que falta en la etapa, por campo (solo después de intentar avanzar). */
const Errores = createContext<Map<string, string>>(new Map());
const idCampo = (campo: string) => `campo-${campo.replace(/\./g, "-")}`;

function MensajeError({ campos }: { campos?: string[] }) {
  const errores = useContext(Errores);
  const textos = (campos ?? []).map((c) => errores.get(c)).filter(Boolean);
  if (!textos.length) return null;
  return <>{textos.map((t) => <p key={t} role="alert" className="text-xs font-medium text-red-700">⚠️ {t}</p>)}</>;
}

function Campo({ etiqueta, opcional, recomendado, porque, ejemplo, children, noSe, campo }: {
  etiqueta: string; opcional?: boolean; recomendado?: boolean; porque?: string; ejemplo?: string; children: ReactNode;
  noSe?: { activo: boolean; cambiar: (v: boolean) => void; texto?: string }; campo?: string;
}) {
  const errores = useContext(Errores);
  const error = campo ? errores.has(campo) : false;
  return (
    <div id={campo ? idCampo(campo) : undefined} data-error={error || undefined}
      className={`space-y-1.5 ${error ? "-m-2 rounded-lg bg-red-50/60 p-2 ring-2 ring-red-300" : ""}`}>
      <MensajeError campos={campo ? [campo] : undefined} />
      <p className="text-sm font-medium text-slate-800">{etiqueta}<Marca opcional={opcional} recomendado={recomendado} /></p>
      {porque && <p className="text-xs text-slate-500">ⓘ {porque}</p>}
      {!noSe?.activo && children}
      {ejemplo && !noSe?.activo && <p className="text-xs italic text-slate-500">{ejemplo}</p>}
      {noSe && (
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={noSe.activo} onChange={(e) => noSe.cambiar(e.target.checked)} />
          {noSe.texto ?? "No lo sé todavía: Compras me ayudará (quedará como \"Pendiente de confirmar\")"}
        </label>
      )}
    </div>
  );
}

function Chips({ opciones, valor, cambiar, nombre }: { opciones: readonly (readonly [string, string])[]; valor: string; cambiar: (v: string) => void; nombre: string }) {
  return (
    <div role="radiogroup" aria-label={nombre} className="flex flex-wrap gap-2">
      {opciones.map(([k, v]) => (
        <button key={k} type="button" role="radio" aria-checked={valor === k} onClick={() => cambiar(k)}
          className={`rounded-full border px-3 py-1.5 text-sm transition ${valor === k ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"}`}>
          {v}
        </button>
      ))}
    </div>
  );
}

function Aviso({ tono = "info", children }: { tono?: "info" | "alerta" | "exito" | "error"; children: ReactNode }) {
  const c = { info: "border-blue-200 bg-blue-50 text-blue-900", alerta: "border-amber-200 bg-amber-50 text-amber-900", exito: "border-emerald-200 bg-emerald-50 text-emerald-900", error: "border-red-200 bg-red-50 text-red-900" }[tono];
  return <div role={tono === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
}

function Bloque({ titulo, children, descripcion, campos }: { titulo: string; descripcion?: string; children: ReactNode; campos?: string[] }) {
  const errores = useContext(Errores);
  const error = (campos ?? []).some((c) => errores.has(c));
  return (
    <section id={campos?.length ? idCampo(campos[0]) : undefined} data-error={error || undefined}
      className={`space-y-4 rounded-xl border bg-white p-5 shadow-sm ${error ? "border-red-300 ring-2 ring-red-200" : "border-slate-200"}`}>
      <div><h3 className="font-semibold text-slate-900">{titulo}</h3>{descripcion && <p className="text-sm text-slate-600">{descripcion}</p>}</div>
      <MensajeError campos={campos} />
      {children}
    </section>
  );
}

export function Asistente({ inicial, centros, categorias, plazos, criterios, hoy, usuario, adjuntosIniciales }: {
  inicial?: EstadoAsistente; centros: Centro[]; categorias: CategoriaFicha[]; plazos: Plazo[]; criterios: CriterioPrioridad[]; hoy: string;
  usuario: { id: string; nombre: string; areaId: string | null; areaNombre: string | null; ubicaciones: string[]; historial?: ContextoAutocompletar["historial"] }; adjuntosIniciales: number;
}) {
  const router = useRouter();
  // Tipo de compra automático: mientras el solicitante no lo cambie, sigue a sus respuestas
  const conTipo = (x: EstadoAsistente): EstadoAsistente => {
    if (x.tipo_confirmado && x.tipo_compra) return x;
    const tipo = tipoRecomendado(x, categorias.find((c) => c.id === x.categoria_id)?.tipo_compra_defecto).tipo;
    return x.tipo_compra === tipo && !x.tipo_confirmado ? x : { ...x, tipo_compra: tipo, tipo_confirmado: false };
  };
  const [e, setE] = useState<EstadoAsistente>(() => {
    const base0 = { ...estadoInicial(), ...(inicial ?? {}) };
    // La cantidad y el alcance ya no pueden quedar pendientes (borradores anteriores)
    const base = { ...base0, pendientes: base0.pendientes.filter((p) => p !== "CANTIDAD" && p !== "ALCANCE") };
    // Si el área del usuario tiene un solo centro de costo, se sugiere (se puede cambiar)
    const propios = centros.filter((c) => usuario.areaId && c.area_id === usuario.areaId);
    return conTipo(!base.centro_costo_id && propios.length === 1 ? { ...base, centro_costo_id: propios[0].id } : base);
  });
  const [cambiarTipo, setCambiarTipo] = useState(false);
  const [orientar, setOrientar] = useState(false);
  const [guardado, setGuardado] = useState<{ cuando?: string; error?: string; guardando?: boolean }>({});
  const [adjuntos, setAdjuntos] = useState(adjuntosIniciales);
  const [tiposAdjuntos, setTiposAdjuntos] = useState<string[] | undefined>(undefined);
  const [recuperable, setRecuperable] = useState<{ estado: EstadoAsistente; fecha: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [revisado, setRevisado] = useState(!!inicial);
  const clave = `pcc-asistente:${usuario.id}:${e.id ?? "nuevo"}`;
  const arriba = useRef<HTMLDivElement>(null);

  // Todo cambio pasa por «reconciliar»: los textos armados por el asistente (problema, justificación, impacto)
  // se vuelven a armar al cambiar el título, el tema o las opciones; si el solicitante los escribió a mano, se le pregunta.
  const cambiar = (c: Partial<EstadoAsistente>) => setE((x) => reconciliar(x, conTipo({ ...x, ...c })));
  const resp = (id: string, v: string) => setE((x) => reconciliar(x, conTipo({ ...x, r: { ...x.r, [id]: v } })));
  const pend = (k: string, activo: boolean) => setE((x) => ({ ...x, pendientes: activo ? [...new Set([...x.pendientes, k])] : x.pendientes.filter((p) => p !== k) }));
  /** Motivo de la compra: arma el texto del problema mientras el solicitante no lo haya escrito a mano. */
  const mot = (cambios: Record<string, string>) => setE((x) => reconciliar(x, conTipo({ ...x, r: { ...x.r, ...cambios } })));
  /** Respuestas de la urgencia: arman los textos mientras el solicitante no los haya escrito a mano. */
  const urg = (id: string, v: string) => setE((x) => reconciliar(x, { ...x, r: { ...x.r, [id]: v } }));
  const desact = desactualizados(e);
  const aviso = (campo: Parameters<typeof actualizarDerivado>[1]) => {
    const d = desact.find((x) => x.campo === campo);
    return d ? <TextoDesactualizado nombre={d.nombre} propuesta={d.propuesta} actualizar={() => setE((x) => actualizarDerivado(x, campo))} mantener={() => setE((x) => mantenerDerivado(x, campo))} /> : null;
  };

  // Copia local por si se cierra el navegador antes de guardar (los documentos nunca se guardan aquí)
  useEffect(() => {
    if (inicial) return;
    const t = setTimeout(() => {
      try {
        const previo = localStorage.getItem(`pcc-asistente:${usuario.id}:nuevo`);
        if (previo) {
          const p = JSON.parse(previo) as { estado: EstadoAsistente; fecha: string };
          if (p.estado?.necesidad_tipo || p.estado?.titulo) setRecuperable(p);
        }
      } catch { /* copia dañada: se ignora */ }
      setRevisado(true);
    }, 0);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (recuperable || !revisado) return;
    try { localStorage.setItem(clave, JSON.stringify({ estado: e, fecha: new Date().toISOString() })); } catch { /* sin espacio */ }
  }, [e, clave, recuperable, revisado]);

  const categoria = categorias.find((c) => c.id === e.categoria_id) ?? null;
  const temas = useMemo(() => temasDetectados(e), [e]);
  const fichas = fichasDe(temas);
  const nombresTema = new Map(temas.map((x) => [x.id, x.nombre]));
  const restos = useMemo(() => restosDeOtroTema(e, e.necesidad_tipo ? CRITERIOS_RAPIDOS[e.necesidad_tipo] : []), [e]);
  const ctx: ContextoAutocompletar = { nombre: usuario.nombre, areaNombre: usuario.areaNombre, historial: usuario.historial ?? { ubicaciones: usuario.ubicaciones } };
  const grupos = useMemo(() => preguntasCondicionales(e), [e]);
  const recomendado = tipoRecomendado(e, categoria?.tipo_compra_defecto);
  const licitacion = evaluarLicitacion(e);
  const estudio = recomendarEstudio(e);
  const apoyoSug = apoyoRecomendado(e);
  const total = montoTotal(e);
  const descripcionGenerada = generarDescripcion(e);
  const categoriaSugerida = useMemo(() => {
    const palabras = [...new Set([...temas.flatMap((x) => x.categoria), ...normalizar(e.titulo).split(/\W+/).filter((w) => w.length > 4)])];
    return categorias.find((c) => palabras.some((p) => normalizar(c.nombre).includes(p))) ?? null;
  }, [temas, e.titulo, categorias]);
  const tipoPlazo = e.tipo_compra || recomendado.tipo;
  const dias = diasCompra(plazos, e.urgente ? "URGENTE" : "NORMAL", tipoPlazo, categoria);
  const minima = sumarDiasHabiles(hoy, dias);
  const hallazgos = revisar(e, hoy, minima, adjuntos, tiposAdjuntos);
  // Lo que impide pasar de esta etapa (en la última: lo que impide enviar)
  const bloqueosPaso = bloqueosDelPaso(e, hoy, e.paso, minima, adjuntos, tiposAdjuntos);
  const faltanParaEnviar = hallazgos.filter((h) => h.tipo === "falta");
  const [intento, setIntento] = useState<number | null>(null);
  const errores = new Map(intento === e.paso ? bloqueosPaso.filter((b) => b.campo).map((b) => [b.campo!, b.texto] as const) : []);

  async function guardar(paso: number): Promise<string | undefined> {
    const estado = { ...e, paso };
    if (estado.titulo.trim().length < 3) { setGuardado({ error: undefined }); return e.id; }
    setGuardado({ guardando: true });
    const r = await guardarAsistente(estado);
    if (r.error) { setGuardado({ error: r.error }); return r.id ?? e.id; }
    if (r.id && !e.id) {
      try { localStorage.removeItem(`pcc-asistente:${usuario.id}:nuevo`); } catch { /* nada */ }
      window.history.replaceState(null, "", `/solicitudes/${r.id}/editar`);
    }
    setE((x) => ({ ...x, id: r.id, paso }));
    setGuardado({ cuando: new Date().toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", timeZone: "America/Guayaquil" }) });
    return r.id;
  }

  async function ir(paso: number) {
    if (paso === 5 && !e.apoyo_confirmado && !e.apoyo_compras.length) cambiar({ apoyo_compras: apoyoSug, estudio_mercado: !!estudio });
    const id = await guardar(paso);
    if (paso === 6 && !id) { setGuardado({ error: "Para adjuntar archivos primero indica qué necesitas (etapa 2)." }); return; }
    setE((x) => ({ ...x, paso, id: id ?? x.id }));
    arriba.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /** Lleva al solicitante al campo que falta y lo enfoca. */
  function señalar(campo?: string) {
    setTimeout(() => {
      const el = (campo && document.getElementById(idCampo(campo))) || document.querySelector("[data-error]");
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      (el.querySelector("input:not([type=checkbox]),textarea,select,[role=radio],button") as HTMLElement | null)?.focus({ preventScroll: true });
    }, 80);
  }

  /** Avanza solo si los datos obligatorios de la etapa están completos y claros. */
  async function avanzar(destino = e.paso + 1) {
    const incompleta = primeraEtapaIncompleta(e, hoy, destino, minima, adjuntos, tiposAdjuntos);
    if (incompleta === null) { setIntento(null); await ir(destino); return; }
    if (incompleta !== e.paso) await ir(incompleta);
    else if (e.titulo.trim().length >= 3) void guardar(e.paso); // se guarda el avance aunque no pueda continuar
    setIntento(incompleta);
    señalar(revisar(e, hoy, minima, adjuntos, tiposAdjuntos).find((h) => h.tipo === "falta" && h.paso === incompleta)?.campo);
  }

  /** Desde el resumen: ir a la etapa de un dato pendiente y marcarlo. */
  async function corregir(paso: number, campo?: string) {
    await ir(paso);
    setIntento(paso);
    señalar(campo);
  }

  async function enviar() {
    setEnviando(true);
    const r = await enviarAsistente({ ...e, paso: 7 });
    setEnviando(false);
    if (r.error) { setGuardado({ error: r.error }); if (r.id) setE((x) => ({ ...x, id: r.id })); return; }
    try { localStorage.removeItem(clave); } catch { /* nada */ }
    router.push(`/solicitudes/${r.id}?hecho=ENVIADA`);
  }

  const delPaso = hallazgos.filter((h) => h.paso === e.paso);
  const faltanTotal = hallazgos.filter((h) => h.tipo === "falta").length;

  return (
    <div ref={arriba} className="space-y-5">
      {recuperable && (
        <Aviso tono="alerta">
          <p>Encontramos un registro que no alcanzaste a guardar ({new Date(recuperable.fecha).toLocaleString("es-EC", { timeZone: "America/Guayaquil" })}): <strong>{recuperable.estado.titulo || NOMBRE_NECESIDAD[recuperable.estado.necesidad_tipo as NecesidadTipo] || "sin título"}</strong>.</p>
          <div className="mt-2 flex gap-3">
            <button type="button" className="font-medium text-blue-800 underline" onClick={() => { setE(conTipo({ ...estadoInicial(), ...recuperable.estado, id: undefined })); setRecuperable(null); }}>Recuperar</button>
            <button type="button" className="text-slate-700 underline" onClick={() => { localStorage.removeItem(`pcc-asistente:${usuario.id}:nuevo`); setRecuperable(null); }}>Empezar de nuevo</button>
          </div>
        </Aviso>
      )}

      {/* Indicador de avance */}
      <nav aria-label="Etapas" className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
          <span>Etapa {e.paso} de {ETAPAS.length}: <strong className="text-slate-900">{ETAPAS[e.paso - 1]}</strong></span>
          <span aria-live="polite">{guardado.guardando ? "Guardando…" : guardado.cuando ? `✓ Borrador guardado ${guardado.cuando}` : e.id ? "Borrador guardado" : "Se guardará al avanzar"}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600 transition-all" style={{ width: `${(e.paso / ETAPAS.length) * 100}%` }} /></div>
        <ol className="mt-3 hidden gap-1 md:flex">
          {ETAPAS.map((nombre, i) => {
            const n = i + 1;
            const pendiente = hallazgos.some((h) => h.paso === n && h.tipo === "falta");
            return (
              <li key={nombre} className="flex-1">
                <button type="button" onClick={() => (n < e.paso ? ir(n) : n > e.paso && avanzar(n))} disabled={n > 1 && !e.necesidad_tipo}
                  aria-current={n === e.paso ? "step" : undefined}
                  className={`w-full rounded-lg px-2 py-1.5 text-left text-xs transition disabled:opacity-40 ${n === e.paso ? "bg-blue-50 font-semibold text-blue-800" : "text-slate-600 hover:bg-slate-50"}`}>
                  <span className={`mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${n < e.paso && !pendiente ? "bg-emerald-600 text-white" : n === e.paso ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}>
                    {n < e.paso && !pendiente ? "✓" : n}
                  </span>
                  {nombre}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {guardado.error && <Aviso tono="error">{guardado.error}</Aviso>}
      {intento === e.paso && bloqueosPaso.length > 0 && e.paso < 7 && (
        <div id="faltan-etapa" role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          <p className="font-medium">Para continuar, completa {bloqueosPaso.length === 1 ? "este dato" : `estos ${bloqueosPaso.length} datos`}:</p>
          <ul className="mt-1 space-y-0.5">
            {bloqueosPaso.map((b) => <li key={b.texto}><button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => señalar(b.campo)}>• {b.texto}</button></li>)}
          </ul>
          <p className="mt-1 text-xs">{ayudaFaltantes(bloqueosPaso.map((b) => b.campo))} Tu avance ya está guardado.</p>
        </div>
      )}

      <Errores.Provider value={errores}>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {e.paso === 1 && (
            <Bloque campos={["necesidad"]} titulo="¿Qué necesitas gestionar con el área de Compras?" descripcion="Elige la opción que mejor describa tu necesidad. Cada una te hará preguntas distintas.">
              <div className="grid gap-3 sm:grid-cols-2">
                {NECESIDADES.map((n) => (
                  <button key={n.id} type="button" aria-pressed={e.necesidad_tipo === n.id}
                    onClick={() => { cambiar({ necesidad_tipo: n.id, sin_intencion_compra: n.id === "ESTUDIO_MERCADO" ? e.sin_intencion_compra : false }); setOrientar(false); }}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${e.necesidad_tipo === n.id ? "border-blue-600 bg-blue-50 ring-2 ring-blue-600/20" : "border-slate-200 hover:border-blue-300 hover:bg-slate-50"}`}>
                    <span className="text-2xl" aria-hidden>{n.icono}</span>
                    <span><span className="block text-sm font-semibold text-slate-900">{n.titulo}</span><span className="block text-xs text-slate-600">{n.detalle}</span></span>
                  </button>
                ))}
                <button type="button" aria-pressed={orientar} onClick={() => setOrientar(true)}
                  className={`flex items-start gap-3 rounded-xl border border-dashed p-4 text-left transition ${orientar ? "border-amber-500 bg-amber-50" : "border-slate-300 hover:border-amber-400"}`}>
                  <span className="text-2xl" aria-hidden>🧭</span>
                  <span><span className="block text-sm font-semibold text-slate-900">No estoy seguro, necesito orientación</span><span className="block text-xs text-slate-600">Te haremos 3 preguntas sencillas.</span></span>
                </button>
              </div>
              {orientar && (
                <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                  {ORIENTACION.map((q) => (
                    <div key={q.id} className="space-y-2">
                      <p className="text-sm font-medium text-slate-800">{q.texto}</p>
                      <Chips nombre={q.texto} opciones={q.opciones} valor={e.orientacion[q.id] ?? ""} cambiar={(v) => cambiar({ orientacion: { ...e.orientacion, [q.id]: v } })} />
                    </div>
                  ))}
                  {necesidadSugerida(e.orientacion) && (() => {
                    const s = necesidadSugerida(e.orientacion)!;
                    return (
                      <Aviso tono="exito">
                        Te sugerimos <strong>{NOMBRE_NECESIDAD[s.tipo]}</strong>, porque {s.motivo}.{" "}
                        <button type="button" className="font-medium underline" onClick={() => { cambiar({ necesidad_tipo: s.tipo }); setOrientar(false); }}>Usar esta opción</button>
                        <span className="block text-xs">Puedes cambiarla en cualquier momento.</span>
                      </Aviso>
                    );
                  })()}
                </div>
              )}
            </Bloque>
          )}

          {e.paso === 2 && e.necesidad_tipo && (
            <>
              <Bloque titulo="Cuéntanos qué necesitas" descripcion="Responde con tus palabras. No necesitas conocer términos técnicos de Compras.">
                <p className="text-xs text-slate-500"><Marca /> necesario para enviar (usa las sugerencias de un clic; solo algunos datos permiten «No lo sé todavía») · <Marca recomendado /> ayuda a cotizar mejor · <Marca opcional /> si lo tienes</p>
                <Campo campo="titulo" etiqueta={TITULO_POR_NECESIDAD[e.necesidad_tipo][0]} porque="Es el nombre corto con el que el Analista de Compras identificará tu solicitud.">
                  <input aria-label="Qué necesitas" className={clase} maxLength={150} value={e.titulo} placeholder={TITULO_POR_NECESIDAD[e.necesidad_tipo][1]} onChange={(x) => cambiar({ titulo: x.target.value })} />
                  <Rapidas etiqueta={e.titulo.trim().length < 3 ? "Ejemplos frecuentes:" : productosReconocidos(e.titulo).length ? `Opciones para «${e.titulo.trim()}»:` : ideasConPalabra(e.titulo, e.necesidad_tipo).length ? `Ideas con «${e.titulo.trim()}»:` : "O usa:"} opciones={sugerirTitulo(e)} ocultar={e.titulo} elegir={(v) => cambiar({ titulo: v })} />
                  <GuiaTexto valor={e.titulo} campo="titulo" necesidad={e.necesidad_tipo} aplicar={(v) => cambiar({ titulo: v })} />
                </Campo>
                <Campo campo="problema" etiqueta="¿Qué problema o necesidad buscas resolver?" porque="Ayuda a Compras a proponer alternativas, incluso mejores que la que imaginas.">
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3" data-motivo>
                    <p className="text-xs font-medium text-slate-700">Te ayudo a explicarlo como un especialista. ¿Por qué lo necesitas?</p>
                    <Chips nombre="Motivo de la compra" opciones={MOTIVOS.map((m) => [m.k, m.etiqueta] as const)} valor={e.r.motivo ?? ""}
                      cambiar={(v) => mot({ motivo: v, motivo_situacion: v === e.r.motivo ? e.r.motivo_situacion ?? "" : "" })} />
                    {e.r.motivo && (() => {
                      const m = MOTIVOS.find((x) => x.k === e.r.motivo)!;
                      const elegidas = situacionesElegidas(e);
                      return (
                        <>
                          <p className="text-xs font-medium text-slate-700">¿Qué está pasando? (puedes elegir varias)</p>
                          <div className="flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Qué está pasando">
                            {situacionesDisponibles(e, m.k).map((o) => {
                              const activo = elegidas.includes(o);
                              return (
                                <button key={o} type="button" aria-pressed={activo} onClick={() => mot({ motivo_situacion: (activo ? elegidas.filter((z) => z !== o) : [...elegidas, o]).join("|") })}
                                  className={`rounded-full border px-2 py-0.5 ${activo ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-blue-400"}`}>{o}</button>
                              );
                            })}
                          </div>
                          <p className="text-xs font-medium text-slate-700">¿Qué pasa si no se compra?</p>
                          <Chips nombre="Qué pasa si no se compra" opciones={IMPACTOS.map((o) => [o, o] as const)} valor={e.r.motivo_impacto ?? ""} cambiar={(v) => mot({ motivo_impacto: v })} />
                        </>
                      );
                    })()}
                  </div>
                  <textarea aria-label="Problema o necesidad" rows={3} maxLength={2000} className={clase} value={e.problema} onChange={(x) => cambiar({ problema: x.target.value })}
                    placeholder="Ej.: los equipos actuales tienen más de 6 años y se bloquean al usar el sistema de pedidos." />
                  {!e.r.motivo && <Rapidas etiqueta="Agrega con un clic:" opciones={MULETILLAS.problema} ocultar={e.problema} elegir={(v) => cambiar({ problema: agregarOracion(e.problema, v) })} />}
                  {aviso("problema")}
                  <GuiaTexto valor={e.problema} campo="problema" necesidad={e.necesidad_tipo} aplicar={(v) => cambiar({ problema: v })} />
                </Campo>
                <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <summary className="cursor-pointer font-medium text-blue-800">Ver un ejemplo de buena descripción</summary>
                  <p className="mt-2 text-red-800">✗ “{(ejemploDelTema(e) ?? EJEMPLOS[e.necesidad_tipo]).mal}”</p>
                  <p className="mt-1 text-emerald-800">✓ “{(ejemploDelTema(e) ?? EJEMPLOS[e.necesidad_tipo]).bien}”</p>
                </details>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo etiqueta="¿Para qué se utilizará?" opcional>
                    <input aria-label="Para qué se utilizará" className={clase} maxLength={500} value={e.uso} onChange={(x) => cambiar({ uso: x.target.value })} placeholder="Ej.: trabajo diario en campo" />
                    <Rapidas opciones={sugerirUso(e, ctx)} ocultar={e.uso} elegir={(v) => cambiar({ uso: v })} />
                    <GuiaTexto compacto valor={e.uso} campo="uso" obligatorio={false} aplicar={(v) => cambiar({ uso: v })} />
                  </Campo>
                  {!["ESTUDIO_MERCADO", "COMPARAR_OFERTAS"].includes(e.necesidad_tipo) && (
                    <Campo etiqueta="¿Quién lo utilizará?" opcional>
                      <input aria-label="Quién lo utilizará" className={clase} maxLength={300} value={e.usuarios} onChange={(x) => cambiar({ usuarios: x.target.value })} placeholder="Ej.: 10 asesores comerciales" />
                      <Rapidas opciones={sugerirUsuarios(e, ctx)} ocultar={e.usuarios} elegir={(v) => cambiar({ usuarios: v })} />
                      <GuiaTexto compacto valor={e.usuarios} campo="usuarios" obligatorio={false} aplicar={(v) => cambiar({ usuarios: v })} />
                    </Campo>
                  )}
                </div>
                {CON_VOLUMEN.has(e.necesidad_tipo) && (
                  <Campo campo="volumen" etiqueta="¿Qué cantidad o volumen se necesita?" opcional={!VOLUMEN_OBLIGATORIO.has(e.necesidad_tipo)}
                    porque="Sin la cantidad (equipos, personas, m², visitas…) los proveedores no pueden cotizar lo mismo.">
                    <div className="flex flex-wrap items-center gap-2">
                      <input aria-label="Cantidad del servicio" type="number" min="0" step="any" placeholder="Cant." className={`${clase} max-w-28`} value={e.r.volumen_cantidad ?? ""} onChange={(x) => resp("volumen_cantidad", x.target.value)} />
                      <input aria-label="Medida del servicio" maxLength={40} placeholder="equipos, personas, m²…" className={`${clase} max-w-56`} value={e.r.volumen_unidad ?? ""} onChange={(x) => resp("volumen_unidad", x.target.value)} />
                    </div>
                    <Rapidas etiqueta="Cantidad rápida:" opciones={sugerirCantidad(e)} elegir={(v) => resp("volumen_cantidad", v)} />
                    <Rapidas etiqueta="Se mide en:" opciones={sugerirMedida(e)} ocultar={e.r.volumen_unidad ?? ""} elegir={(v) => resp("volumen_unidad", v)} />
                  </Campo>
                )}
                {CON_ITEMS.has(e.necesidad_tipo) && (
                  <Campo campo="cantidad" etiqueta={e.necesidad_tipo === "ESTUDIO_MERCADO" ? "¿Cuántas unidades quieres cotizar?" : "¿Qué cantidad necesitas?"} porque="Con la cantidad, Compras pide precios por volumen.">
                    <div className="space-y-2">
                      {e.items.map((it, i) => (
                        <div key={i} className="grid grid-cols-6 gap-2">
                          <input aria-label={`Ítem ${i + 1}`} className={`${clase} col-span-6 sm:col-span-3`} maxLength={500} value={it.descripcion} placeholder={i === 0 ? e.titulo || "Producto" : "Otro producto"}
                            onChange={(x) => cambiar({ items: e.items.map((y, j) => (j === i ? { ...y, descripcion: x.target.value } : y)) })} />
                          <input aria-label={`Cantidad ítem ${i + 1}`} type="number" min="0" step="any" placeholder="Cant." className={`${clase} col-span-3 sm:col-span-1`} value={it.cantidad}
                            onChange={(x) => cambiar({ items: e.items.map((y, j) => (j === i ? { ...y, cantidad: x.target.value } : y)) })} />
                          <input aria-label={`Unidad ítem ${i + 1}`} list="unidades-asistente" className={`${clase} col-span-2 sm:col-span-1`} maxLength={20} value={it.unidad}
                            onChange={(x) => cambiar({ items: e.items.map((y, j) => (j === i ? { ...y, unidad: x.target.value } : y)) })} />
                          {e.items.length > 1 && <button type="button" className="text-xs text-red-700" onClick={() => cambiar({ items: e.items.filter((_, j) => j !== i) })}>Quitar</button>}
                        </div>
                      ))}
                      <button type="button" className="text-sm text-blue-700 hover:underline" onClick={() => cambiar({ items: [...e.items, { descripcion: "", cantidad: "", unidad: "UND", precio: "" }] })}>+ Agregar otro producto</button>
                      {(() => {
                        const destino = Math.max(0, e.items.findIndex((y) => !(Number(y.cantidad) > 0)));
                        const it = e.items[destino];
                        return (
                          <div className="space-y-1">
                            <Rapidas etiqueta={e.items.length > 1 ? `Cantidad rápida (ítem ${destino + 1}):` : "Cantidad rápida:"} opciones={sugerirCantidad(e)}
                              elegir={(v) => cambiar({ items: e.items.map((y, j) => (j === destino ? { ...y, cantidad: v } : y)) })} />
                            <Rapidas etiqueta={e.items.length > 1 ? `Unidad (ítem ${destino + 1}):` : "Unidad:"} opciones={sugerirUnidad(e, it?.descripcion)}
                              elegir={(v) => cambiar({ items: e.items.map((y, j) => (j === destino ? { ...y, unidad: v } : y)) })} />
                            {e.items.some((y) => !y.descripcion.trim()) && (
                              <Rapidas etiqueta="Nombre del producto:" opciones={sugerirDescripcionItem(e)}
                                elegir={(v) => { const k = e.items.findIndex((y) => !y.descripcion.trim()); cambiar({ items: e.items.map((y, j) => (j === k ? { ...y, descripcion: v } : y)) }); }} />
                            )}
                          </div>
                        );
                      })()}
                      <datalist id="unidades-asistente">{UNIDADES.map((u) => <option key={u} value={u} />)}</datalist>
                      <p className="text-xs text-slate-500">Unidad: elige de la lista (UND, CAJA, RESMA, LITRO…) o escribe otra.</p>
                    </div>
                  </Campo>
                )}
              </Bloque>

              {grupos.length > 0 && (
                <Bloque titulo="Preguntas del asistente" descripcion={temas.length ? `Las agregamos porque mencionaste: ${temas.map((x) => x.nombre.toLowerCase()).join(", ")}.` : "Preguntas propias de este tipo de requerimiento."}>
                  {grupos.map((g) => (
                    <div key={g.grupo} className="space-y-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{g.grupo}</p>
                      {g.preguntas.map((q) => <PreguntaDinamica key={q.id} q={q} necesidad={e.necesidad_tipo} sugerencias={sugerirPregunta(q.id, e, ctx, hoy)} valor={e.r[q.id] ?? ""} cambiar={(v) => resp(q.id, v)}
                        noSe={q.id === "fecha_vencimiento" ? { activo: e.pendientes.includes("FECHA_VENCIMIENTO"), cambiar: (v) => pend("FECHA_VENCIMIENTO", v) } : undefined} />)}
                    </div>
                  ))}
                </Bloque>
              )}

              <Bloque titulo="Detalles para cotizar" descripcion="Si no conoces alguna respuesta, márcala y Compras te ayudará.">
                {e.necesidad_tipo !== "COMPARAR_OFERTAS" && (
                  <Campo campo="caracteristicas" etiqueta="¿Qué características son indispensables?" porque="Son las condiciones que toda oferta debe cumplir. Sin ellas, los proveedores cotizan cosas distintas."
                    ejemplo="Ej.: 16 GB de RAM, batería de 8 horas, garantía de 3 años en sitio." noSe={{ activo: e.pendientes.includes("ESPECIFICACIONES"), cambiar: (v) => pend("ESPECIFICACIONES", v) }}>
                    <textarea aria-label="Características indispensables" rows={3} maxLength={3000} className={clase} value={e.caracteristicas} onChange={(x) => cambiar({ caracteristicas: x.target.value })} />
                    <EspecificacionesTema fichas={fichas.slice(0, 2)} nombres={nombresTema} valor={e.caracteristicas} cambiar={(v) => cambiar({ caracteristicas: v })} />
                    <Rapidas etiqueta="Agrega con un clic:" opciones={MULETILLAS.caracteristicas[e.necesidad_tipo]} ocultar={e.caracteristicas} elegir={(v) => cambiar({ caracteristicas: agregarFrase(e.caracteristicas, v) })} />
                    <RestosOtroTema restos={restos.find((x) => x.campo === "caracteristicas")} nombres={nombresTema} quitar={() => setE((x) => quitarRestos(x, "caracteristicas", restos.find((y) => y.campo === "caracteristicas")!.lineas))} />
                    <GuiaTexto valor={e.caracteristicas} campo="caracteristicas" necesidad={e.necesidad_tipo} aplicar={(v) => cambiar({ caracteristicas: v })} />
                  </Campo>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo campo="ubicacion" etiqueta="¿En qué ubicación se requiere?" opcional={e.necesidad_tipo === "ESTUDIO_MERCADO"} noSe={{ activo: e.pendientes.includes("LUGAR_ENTREGA"), cambiar: (v) => pend("LUGAR_ENTREGA", v) }}>
                    <input aria-label="Ubicación" className={clase} maxLength={300} value={e.ubicacion} onChange={(x) => cambiar({ ubicacion: x.target.value })} placeholder="Ej.: Oficina matriz, Guayaquil" />
                    <GuiaTexto compacto valor={e.ubicacion} campo="ubicacion" aplicar={(v) => cambiar({ ubicacion: v })} />
                    <Rapidas etiqueta={usuario.ubicaciones.length ? "Usadas antes y frecuentes:" : "Frecuentes:"}
                      opciones={sugerirUbicacion(ctx)} ocultar={e.ubicacion} elegir={(v) => cambiar({ ubicacion: v })} />
                  </Campo>
                  <Campo etiqueta="¿Conoces algún proveedor o lo has usado antes?" opcional porque="Solo como referencia: Compras podrá invitar a otros proveedores.">
                    <input aria-label="Proveedor conocido" className={clase} maxLength={300} value={e.proveedor_conocido} onChange={(x) => cambiar({ proveedor_conocido: x.target.value })} />
                    <Rapidas opciones={sugerirProveedor(e, ctx)} ocultar={e.proveedor_conocido} elegir={(v) => cambiar({ proveedor_conocido: v })} />
                  </Campo>
                </div>
                <Campo campo="criterios_aceptacion" etiqueta="¿Cómo sabrás que lo recibido es correcto?" porque="Son los criterios de aceptación: lo que se revisará al recibir." ejemplo="Ej.: equipos nuevos, en caja sellada, con la configuración solicitada y factura."
                  noSe={{ activo: e.pendientes.includes("CRITERIOS_ACEPTACION"), cambiar: (v) => pend("CRITERIOS_ACEPTACION", v) }}>
                  <textarea aria-label="Criterios de aceptación" rows={2} className={clase} maxLength={2000} value={e.criterios_aceptacion} onChange={(x) => cambiar({ criterios_aceptacion: x.target.value })} />
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-slate-500">Agrega con un clic:</span>
                    {[...new Set([...fichas.flatMap((f) => f.criterios), ...CRITERIOS_RAPIDOS[e.necesidad_tipo]])].filter((c) => !normalizar(e.criterios_aceptacion).includes(normalizar(c))).map((c) => (
                      <button key={c} type="button" onClick={() => cambiar({ criterios_aceptacion: agregarFrase(e.criterios_aceptacion, c) })}
                        className="rounded-full border border-slate-300 px-2 py-0.5 text-slate-700 hover:border-blue-400">+ {c}</button>
                    ))}
                  </div>
                  <RestosOtroTema restos={restos.find((x) => x.campo === "criterios_aceptacion")} nombres={nombresTema} quitar={() => setE((x) => quitarRestos(x, "criterios_aceptacion", restos.find((y) => y.campo === "criterios_aceptacion")!.lineas))} />
                  <GuiaTexto valor={e.criterios_aceptacion} campo="criterios_aceptacion" necesidad={e.necesidad_tipo} aplicar={(v) => cambiar({ criterios_aceptacion: v })} />
                </Campo>
                {e.r.modelo_referencia && (
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={e.acepta_equivalentes} onChange={(x) => cambiar({ acepta_equivalentes: x.target.checked })} />
                    Acepto marcas o modelos equivalentes (recomendado: más ofertas y mejor precio)
                  </label>
                )}
                <Campo campo="categoria" etiqueta="Categoría de compra" porque="Define quién gestiona tu compra y qué reglas de aprobación aplican.">
                  <select aria-label="Categoría de compra" className={clase} value={e.categoria_id} onChange={(x) => cambiar({ categoria_id: x.target.value })}>
                    <option value="">Selecciona…</option>
                    {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                  {categoriaSugerida && categoriaSugerida.id !== e.categoria_id && (
                    <p className="text-xs text-blue-800">💡 Sugerida por lo que escribiste: <button type="button" className="font-medium underline" onClick={() => cambiar({ categoria_id: categoriaSugerida.id })}>{categoriaSugerida.nombre}</button></p>
                  )}
                </Campo>
              </Bloque>
              <RequisitosMinimos e={e} />
            </>
          )}

          {e.paso === 3 && (
            <>
              <Bloque campos={["tipo"]} titulo="Tipo de compra" descripcion="Lo identificamos automáticamente con tus respuestas. No necesitas conocer la terminología.">
                {e.tipo_compra && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm" data-tipo-automatico={!e.tipo_confirmado || undefined}>
                    <p className="text-slate-900">
                      {e.tipo_confirmado ? "Tipo de compra elegido por ti:" : "Tipo de compra identificado:"} <strong>{TIPOS[e.tipo_compra].nombre}</strong>
                      {!e.tipo_confirmado && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] text-emerald-800">Automático</span>}
                    </p>
                    <p className="mt-1 text-xs text-slate-700">{e.tipo_confirmado ? TIPOS[e.tipo_compra].detalle : `Porque ${recomendado.motivo}`} Plazo de Compras: {diasCompra(plazos, "NORMAL", e.tipo_compra, categoria)} días hábiles.</p>
                    <div className="mt-2 flex flex-wrap gap-4 text-xs">
                      <button type="button" className="font-medium text-blue-700 underline" onClick={() => setCambiarTipo((v) => !v)}>{cambiarTipo ? "Ocultar opciones" : "¿No es correcto? Cambiar el tipo"}</button>
                      {e.tipo_confirmado && <button type="button" className="text-slate-700 underline" onClick={() => { cambiar({ tipo_confirmado: false }); setCambiarTipo(false); }}>Volver al tipo automático ({TIPOS[recomendado.tipo].nombre})</button>}
                    </div>
                  </div>
                )}
                {cambiarTipo && (
                  <div className="grid gap-3 md:grid-cols-3" role="radiogroup" aria-label="Tipo de compra">
                    {(Object.keys(TIPOS) as (keyof typeof TIPOS)[]).map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={e.tipo_compra === k} onClick={() => { cambiar({ tipo_compra: k, tipo_confirmado: k !== recomendado.tipo }); setCambiarTipo(false); }}
                        className={`rounded-xl border p-4 text-left text-sm transition ${e.tipo_compra === k ? "border-blue-600 bg-blue-50 ring-2 ring-blue-600/20" : "border-slate-200 hover:border-blue-300"}`}>
                        <span className="flex items-center justify-between font-semibold text-slate-900">{TIPOS[k].nombre}{recomendado.tipo === k && <span className="rounded-full bg-emerald-100 px-2 text-[11px] text-emerald-800">Automático</span>}</span>
                        <span className="mt-1 block text-xs text-slate-700">{TIPOS[k].detalle}</span>
                        <span className="mt-1 block text-xs text-slate-500">Ej.: {TIPOS[k].ejemplos}</span>
                        <span className="mt-2 block text-xs font-medium text-blue-800">{diasCompra(plazos, "NORMAL", k, categoria)} días hábiles de compra</span>
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-slate-500">La licitación no es un tipo de compra: se activa sola cuando el valor total alcanza USD 50.000.</p>
              </Bloque>
              <Bloque titulo="¿Es una urgencia?" descripcion="Solo si hay riesgo para personas, la operación se detiene (o se detendrá en menos de 72 h), una sanción legal inminente o una emergencia. La falta de planificación no la convierte en urgente.">
                <Chips nombre="Es urgente" opciones={[["NO", "No, es una compra planificada"], ["SI", "Sí, es urgente"]]} valor={e.urgente ? "SI" : "NO"} cambiar={(v) => cambiar({ urgente: v === "SI" })} />
                {e.urgente && (
                  <div className="space-y-5">
                    <Aviso tono="alerta"><strong>Aprobación de la alta gerencia:</strong> {MENSAJE_APROBACION_URGENCIA}</Aviso>
                    <Campo campo="urg_aprobacion" etiqueta="¿Ya cuentas con esa aprobación?">
                      <Chips nombre="Aprobación de la gerencia" opciones={APROBACION_URGENCIA} valor={e.r.urg_aprobacion ?? ""} cambiar={(v) => resp("urg_aprobacion", v)} />
                    </Campo>
                    <Campo campo="criterio_urgencia" etiqueta="Criterio que justifica la urgencia">
                      <select aria-label="Criterio de urgencia" className={clase} value={e.criterio_prioridad_id} onChange={(x) => cambiar({ criterio_prioridad_id: x.target.value })}>
                        <option value="">Selecciona el criterio…</option>
                        {criterios.filter((c) => c.prioridad === "URGENTE").map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                      </select>
                    </Campo>
                    <Campo campo="justificacion_urgencia" etiqueta="¿Qué pasó?" porque="Elige las opciones y armamos el texto por ti. Puedes ajustarlo al final.">
                      <Chips nombre="Qué ocurrió" opciones={HECHOS_URGENCIA.map(([k, l]) => [k, l] as const)} valor={e.r.urg_hecho ?? ""} cambiar={(v) => urg("urg_hecho", v)} />
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="text-xs text-slate-700">¿Cuándo ocurrió?
                          <input aria-label="Fecha del hecho" type="date" max={hoy} className={`${clase} mt-1`} value={e.r.urg_fecha ?? ""} onChange={(x) => urg("urg_fecha", x.target.value)} />
                          <Rapidas etiqueta="" opciones={["Hoy", "Ayer"]} elegir={(v) => urg("urg_fecha", v === "Hoy" ? hoy : sumarDias(hoy, -1))} />
                        </label>
                        <label className="text-xs text-slate-700">¿Qué equipo, lugar o insumo?
                          <input aria-label="Detalle del hecho" maxLength={200} className={`${clase} mt-1`} placeholder="Ej.: bomba de agua principal" value={e.r.urg_detalle ?? ""} onChange={(x) => urg("urg_detalle", x.target.value)} />
                          <Rapidas etiqueta="" opciones={sugerirDetalleUrgencia(e)} ocultar={e.r.urg_detalle} elegir={(v) => urg("urg_detalle", v)} />
                        </label>
                        <label className="text-xs text-slate-700">¿Quién lo reportó?
                          <input aria-label="Quién lo reportó" maxLength={150} className={`${clase} mt-1`} placeholder="Ej.: jefe de mantenimiento" value={e.r.urg_detecto ?? ""} onChange={(x) => urg("urg_detecto", x.target.value)} />
                          <Rapidas etiqueta="" opciones={sugerirReporto(ctx)} ocultar={e.r.urg_detecto} elegir={(v) => urg("urg_detecto", v)} />
                        </label>
                      </div>
                      <p className="text-xs text-slate-700">¿Qué lo respalda?</p>
                      <Chips nombre="Respaldo de la urgencia" opciones={RESPALDOS_URGENCIA.map((r) => [r, r] as const)} valor={e.r.urg_respaldo ?? ""} cambiar={(v) => urg("urg_respaldo", v)} />
                      <label className="block text-xs text-slate-700">Texto que verá Compras (puedes ajustarlo)
                        <textarea aria-label="Justificación de la urgencia" rows={2} maxLength={2000} className={`${clase} mt-1`} value={e.justificacion_urgencia} onChange={(x) => cambiar({ justificacion_urgencia: x.target.value })} />
                      </label>
                      {aviso("justificacion_urgencia")}
                      <GuiaTexto compacto valor={e.justificacion_urgencia} campo="justificacion_urgencia" aplicar={(v) => cambiar({ justificacion_urgencia: v })} />
                    </Campo>
                    <Campo campo="impacto_no_compra" etiqueta="¿Qué pasa si no llega a tiempo?">
                      <Chips nombre="Consecuencia de no comprar" opciones={EFECTOS_URGENCIA.map(([k, l]) => [k, l] as const)} valor={e.r.urg_efecto ?? ""} cambiar={(v) => urg("urg_efecto", v)} />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-xs text-slate-700">¿Hasta cuándo puede esperar?
                          <input aria-label="Fecha límite" type="date" min={hoy} className={`${clase} mt-1`} value={e.r.urg_limite ?? ""} onChange={(x) => urg("urg_limite", x.target.value)} />
                          <Rapidas etiqueta="" opciones={["En 3 días", "En 1 semana", ...(e.fecha_requerida ? ["La fecha requerida"] : [])]}
                            elegir={(v) => urg("urg_limite", v === "En 3 días" ? sumarDias(hoy, 3) : v === "En 1 semana" ? sumarDias(hoy, 7) : e.fecha_requerida)} />
                        </label>
                        <label className="text-xs text-slate-700">¿A quién o cuánto afecta?
                          <input aria-label="A quién afecta" maxLength={200} className={`${clase} mt-1`} placeholder="Ej.: 40 operarios de la línea 2" value={e.r.urg_afecta ?? ""} onChange={(x) => urg("urg_afecta", x.target.value)} />
                          <Rapidas etiqueta="" opciones={sugerirAfectados(e, ctx)} ocultar={e.r.urg_afecta} elegir={(v) => urg("urg_afecta", v)} />
                        </label>
                      </div>
                      <label className="block text-xs text-slate-700">Texto que verá Compras (puedes ajustarlo)
                        <textarea aria-label="Impacto de no comprar" rows={2} maxLength={1000} className={`${clase} mt-1`} value={e.impacto_no_compra} onChange={(x) => cambiar({ impacto_no_compra: x.target.value })} />
                      </label>
                      {aviso("impacto_no_compra")}
                      <GuiaTexto compacto valor={e.impacto_no_compra} campo="impacto_no_compra" aplicar={(v) => cambiar({ impacto_no_compra: v })} />
                    </Campo>
                    <Campo campo="correos_informar" etiqueta="¿A quién debemos informar?" porque="En una compra urgente es obligatorio: agrega el correo corporativo de la Gerencia General o Financiera y de tu jefatura. Al enviar la solicitud les llegará automáticamente un resumen.">
                      <CorreosInformar valor={e.correos_informar} cambiar={(v) => cambiar({ correos_informar: v })} />
                    </Campo>
                    <Aviso tono="alerta">Una compra urgente necesita un documento de respaldo. Podrás adjuntarlo en la etapa 6.{declaraAprobacion(e) ? " Como indicaste que la gerencia ya aprobó, adjunta esa aprobación y clasifícala como «Aprobación de la gerencia»: la Jefatura de Compras la verificará antes de gestionar la compra." : ""}</Aviso>
                  </div>
                )}
              </Bloque>
              <Bloque titulo="¿Para cuándo lo necesitas?">
                <Campo campo="fecha" etiqueta="Fecha requerida" porque={`Compras necesita al menos ${dias} días hábiles para cotizar, aprobar y emitir la orden${e.urgente ? " (urgente)" : ""}. El plazo de entrega del proveedor se suma después.`}>
                  <input aria-label="Fecha requerida" type="date" min={minima} className={`${clase} max-w-xs`} value={e.fecha_requerida} onChange={(x) => cambiar({ fecha_requerida: x.target.value })} />
                  <p className="text-xs text-slate-600">Fecha más temprana posible: <strong>{fechaLegible(minima)}</strong> <button type="button" className="ml-2 text-blue-700 underline" onClick={() => cambiar({ fecha_requerida: minima })}>Usar esta fecha</button></p>
                  <FechasRapidas opciones={fechasRapidas(minima).slice(1)} valor={e.fecha_requerida} elegir={(v) => cambiar({ fecha_requerida: v })} />
                </Campo>
                {e.fecha_requerida && e.fecha_requerida < minima && <Aviso tono="error">La fecha {fechaLegible(e.fecha_requerida)} no es alcanzable. Elige desde el {fechaLegible(minima)}.</Aviso>}
              </Bloque>
            </>
          )}

          {e.paso === 4 && (
            <>
              <Aviso tono="info">{MENSAJES_PRESUPUESTO.planificacion}</Aviso>
              <Bloque campos={["planificacion"]} titulo="A. ¿Esta necesidad fue considerada en la planificación anual de tu área?">
                <Chips nombre="Planificación anual" opciones={OPCIONES_PLANIFICACION} valor={e.planificacion_anual} cambiar={(v) => cambiar({ planificacion_anual: v as EstadoAsistente["planificacion_anual"] })} />
              </Bloque>
              <Bloque campos={["conocimiento", "monto"]} titulo="B. ¿Conoces el valor estimado de esta adquisición?">
                <Chips nombre="Valor estimado" opciones={OPCIONES_VALOR} valor={e.conocimiento_valor} cambiar={(v) => cambiar({ conocimiento_valor: v as EstadoAsistente["conocimiento_valor"] })} />
                {(e.conocimiento_valor === "DESCONOCIDO" || e.conocimiento_valor === "EVALUACION") && <Aviso tono="exito">{MENSAJES_PRESUPUESTO.sinCosto}</Aviso>}
                {(e.conocimiento_valor === "CONOCIDO" || e.conocimiento_valor === "REFERENCIAL") && (
                  <div className="space-y-4 rounded-lg border border-slate-200 p-4">
                    <p className="text-xs text-slate-600">Moneda: <strong>USD</strong> (la plataforma registra los montos en dólares).</p>
                    {CON_ITEMS.has(e.necesidad_tipo) ? (
                      <div className="space-y-2">
                        {e.items.map((it, i) => (
                          <div key={i} className="grid grid-cols-6 items-center gap-2 text-sm">
                            <span className="col-span-3 truncate">{it.descripcion || e.titulo} · {it.cantidad} {it.unidad}</span>
                            <input aria-label={`Precio unitario ítem ${i + 1}`} type="number" min="0" step="0.01" placeholder="Precio unitario" className={`${clase} col-span-2`} value={it.precio}
                              onChange={(x) => cambiar({ items: e.items.map((y, j) => (j === i ? { ...y, precio: x.target.value } : y)) })} />
                            <span className="text-right text-xs text-slate-600">{dinero((Number(it.cantidad) || 0) * (Number(it.precio) || 0))}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Campo etiqueta="El valor es">
                          <Chips nombre="Modalidad del valor" opciones={[["TOTAL", "Total"], ["MENSUAL", "Mensual"]]} valor={e.modalidad_valor} cambiar={(v) => cambiar({ modalidad_valor: v as "TOTAL" | "MENSUAL" })} />
                        </Campo>
                        <Campo etiqueta={e.modalidad_valor === "MENSUAL" ? "Monto mensual (USD)" : "Monto estimado (USD)"}>
                          <input aria-label="Monto estimado" type="number" min="0" step="0.01" className={clase} value={e.monto} onChange={(x) => cambiar({ monto: x.target.value })} />
                        </Campo>
                        {e.modalidad_valor === "MENSUAL" && (
                          <Campo etiqueta="¿Cuántos meses?">
                            <input aria-label="Meses" type="number" min="1" max="120" className={clase} value={e.meses} onChange={(x) => cambiar({ meses: x.target.value })} />
                            <Rapidas opciones={MESES_FRECUENTES} elegir={(v) => cambiar({ meses: v })} />
                          </Campo>
                        )}
                      </div>
                    )}
                    <p className="text-sm">Valor total estimado: <strong>{dinero(total)}</strong></p>
                    <Campo etiqueta="Referencia o documento que respalda el monto" opcional ejemplo="Ej.: cotización de Proveedor X del 10/12 (puedes adjuntarla en la etapa 6)">
                      <input aria-label="Referencia del monto" className={clase} maxLength={500} value={e.referencia_monto} onChange={(x) => cambiar({ referencia_monto: x.target.value })} />
                      <Rapidas opciones={REFERENCIAS_MONTO} ocultar={e.referencia_monto} elegir={(v) => cambiar({ referencia_monto: v })} />
                    <GuiaTexto compacto valor={e.referencia_monto} campo="referencia_monto" obligatorio={false} aplicar={(v) => cambiar({ referencia_monto: v })} />
                    </Campo>
                  </div>
                )}
              </Bloque>
              <Bloque campos={["disponibilidad"]} titulo="C. ¿Existe disponibilidad presupuestaria confirmada?" descripcion="No bloquea tu registro: solo ayuda a Compras y a los aprobadores.">
                <Chips nombre="Disponibilidad presupuestaria" opciones={OPCIONES_DISPONIBILIDAD} valor={e.disponibilidad_presupuesto} cambiar={(v) => cambiar({ disponibilidad_presupuesto: v as EstadoAsistente["disponibilidad_presupuesto"] })} />
              </Bloque>
              <Bloque titulo="D. Responsable del gasto">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo campo="centro" etiqueta="Centro de costo o área responsable">
                    <select aria-label="Centro de costo" className={clase} value={e.centro_costo_id} onChange={(x) => cambiar({ centro_costo_id: x.target.value })}>
                      <option value="">Selecciona…</option>
                      {centros.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                    </select>
                  </Campo>
                  <Campo etiqueta="Partida presupuestaria" opcional porque="Si tu área la conoce.">
                    <input aria-label="Partida presupuestaria" className={clase} maxLength={120} value={e.partida_presupuestaria} onChange={(x) => cambiar({ partida_presupuestaria: x.target.value })} />
                    <Rapidas opciones={PARTIDAS} ocultar={e.partida_presupuestaria} elegir={(v) => cambiar({ partida_presupuestaria: v })} />
                  </Campo>
                </div>
                <Campo campo="parte_de_mayor" etiqueta="¿Esta solicitud es parte de una necesidad mayor que se pedirá por partes?" porque="El umbral de licitación se evalúa sobre el valor total de la contratación. No se permite fraccionar una necesidad.">
                  <Chips nombre="Parte de una necesidad mayor" opciones={[["NO", "No, es la necesidad completa"], ["SI", "Sí, es una parte"]]} valor={e.parte_de_mayor} cambiar={(v) => cambiar({ parte_de_mayor: v as "SI" | "NO" })} />
                </Campo>
                {e.parte_de_mayor === "SI" && (
                  <Campo etiqueta="Valor estimado de la necesidad completa (USD)" opcional={false}>
                    <input aria-label="Valor de la necesidad completa" type="number" min="0" step="0.01" className={`${clase} max-w-xs`} value={e.valor_total_necesidad} onChange={(x) => cambiar({ valor_total_necesidad: x.target.value })} />
                  </Campo>
                )}
              </Bloque>
              <Aviso tono="alerta">{MENSAJES_PRESUPUESTO.autorizacion}</Aviso>
            </>
          )}

          {e.paso === 5 && (
            <Bloque campos={["apoyo"]} titulo="¿Qué esperas del área de Compras?" descripcion="Puedes elegir varias. Marcamos lo que recomendamos según tus respuestas.">
              <div className="grid gap-2 sm:grid-cols-2">
                {APOYOS.map(([k, v]) => {
                  const activo = e.apoyo_compras.includes(k);
                  return (
                    <label key={k} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm ${activo ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}>
                      <input type="checkbox" checked={activo} onChange={(x) => cambiar({ apoyo_confirmado: true, apoyo_compras: x.target.checked ? [...e.apoyo_compras, k] : e.apoyo_compras.filter((a) => a !== k) })} />
                      <span>{v}{apoyoSug.includes(k) && <span className="ml-1 rounded-full bg-emerald-100 px-2 text-[11px] text-emerald-800">Recomendado</span>}</span>
                    </label>
                  );
                })}
              </div>
              <button type="button" className="text-sm text-blue-700 underline" onClick={() => cambiar({ apoyo_compras: apoyoSug, apoyo_confirmado: true })}>Usar la recomendación</button>
              {licitacion.estado === "REQUIERE" && !e.apoyo_compras.includes("LICITACION") && <Aviso tono="alerta">El valor alcanza el umbral de licitación: Compras gestionará el proceso que corresponda aunque no lo marques.</Aviso>}
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                <input type="checkbox" checked={e.estudio_mercado} onChange={(x) => cambiar({ estudio_mercado: x.target.checked })} />
                <span>Se requiere un estudio de mercado{estudio && <span className="block text-xs text-emerald-800">💡 Recomendado: {estudio}</span>}</span>
              </label>
              {(e.necesidad_tipo === "ESTUDIO_MERCADO" || e.estudio_mercado) && (
                <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                  <input type="checkbox" checked={e.sin_intencion_compra} onChange={(x) => cambiar({ sin_intencion_compra: x.target.checked })} />
                  <span>Por ahora no hay intención de compra inmediata (solo referencia)<span className="block text-xs text-slate-500">Se registra igual, sujeto a las autorizaciones internas que correspondan.</span></span>
                </label>
              )}
              <p className="text-xs text-slate-500">Seleccionar una opción no significa que el proceso esté autorizado.</p>
            </Bloque>
          )}

          {e.paso === 6 && (
            <Bloque campos={["adjuntos"]} titulo="Adjunta información que nos ayude a entender mejor lo que necesitas"
              descripcion="Cotizaciones de referencia, fichas técnicas, términos de referencia, fotografías de equipos o instalaciones, contratos anteriores…">
              {fichas.length > 0 && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-sm" data-documentos-tema>
                  <p className="font-medium text-blue-900">Para cotizar {fichas.map((f) => nombresTema.get(f.tema)?.toLowerCase()).join(" y ")}, Compras suele necesitar:</p>
                  <ul className="mt-1 list-disc pl-5 text-slate-700">{[...new Set(fichas.flatMap((f) => f.adjuntos))].map((d) => <li key={d}>{d}</li>)}</ul>
                </div>
              )}
              {declaraAprobacion(e) && (
                <Aviso tono={tiposAdjuntos?.includes("APROBACION_GERENCIA") ? "exito" : "alerta"}>
                  {tiposAdjuntos?.includes("APROBACION_GERENCIA")
                    ? "Adjuntaste la aprobación de la gerencia. La Jefatura de Compras la verificará antes de gestionar la compra."
                    : "Indicaste que la gerencia ya aprobó esta compra urgente: adjunta el correo o documento firmado y elige el tipo «Aprobación de la gerencia» en la lista. La Jefatura de Compras lo verificará antes de gestionar la compra."}
                </Aviso>
              )}
              {e.id ? <AdjuntosAsistente solicitudId={e.id} alCambiar={(n, tipos) => { setAdjuntos(n); setTiposAdjuntos(tipos); }} /> : <Aviso tono="alerta">Para adjuntar archivos primero indica qué necesitas en la etapa 2.</Aviso>}
              <p className="text-xs text-slate-500">Los archivos se guardan en el almacenamiento privado de la plataforma, ligados a esta solicitud, con tu nombre y la fecha. Solo los ven quienes pueden ver la solicitud.</p>
            </Bloque>
          )}

          {e.paso === 7 && (
            <Resumen e={e} cambiar={cambiar} ir={ir} corregir={corregir} centros={centros} categorias={categorias} criterios={criterios} usuario={usuario} adjuntos={adjuntos}
              descripcionGenerada={descripcionGenerada} licitacion={licitacion} total={total} hallazgos={hallazgos} />
          )}

          {/* Navegación */}
          <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
            <button type="button" onClick={() => ir(e.paso - 1)} disabled={e.paso === 1} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-40">← Atrás</button>
            <button type="button" onClick={() => guardar(e.paso)} disabled={e.titulo.trim().length < 3 || guardado.guardando} className="text-sm text-slate-700 underline disabled:opacity-40">Guardar<span className="hidden sm:inline"> borrador</span></button>
            {e.paso < 7 ? (
              <div className="flex shrink-0 items-center gap-2">
                {bloqueosPaso.length > 0 && <span className="hidden text-xs text-amber-800 md:inline">{bloqueosPaso.length === 1 ? "Falta 1 dato" : `Faltan ${bloqueosPaso.length} datos`}</span>}
                <button type="button" onClick={() => avanzar()} aria-describedby={bloqueosPaso.length ? "faltan-etapa" : undefined}
                  className={`rounded-lg px-4 py-2 text-sm font-medium text-white shadow-sm ${bloqueosPaso.length ? "bg-slate-500 hover:bg-slate-600" : "bg-blue-700 hover:bg-blue-800"}`}>Siguiente →</button>
              </div>
            ) : (
              <button type="button" onClick={enviar} disabled={enviando || faltanParaEnviar.length > 0} title={faltanParaEnviar.length ? "Completa los datos pendientes antes de enviar" : undefined} className="shrink-0 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50">{enviando ? "Enviando…" : <>Confirmar y enviar<span className="hidden sm:inline"> a aprobación</span></>}</button>
            )}
          </div>
        </div>

        {/* Panel del asistente */}
        <aside className="space-y-4" aria-label="Asistente">
          <div className="rounded-xl border border-blue-200 bg-gradient-to-b from-blue-50 to-white p-4 shadow-sm">
            <p className="flex items-center gap-2 text-sm font-semibold text-blue-900"><span aria-hidden>🤖</span> Asistente de Compras</p>
            <p className="mt-1 text-xs text-slate-600">Reviso tus respuestas y te oriento. No invento datos: tú confirmas todo.</p>
            {e.paso < 7 && (
              <p className={`mt-3 rounded-md px-2 py-1 text-xs font-medium ${bloqueosPaso.length ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
                {bloqueosPaso.length === 1 ? "Falta 1 dato obligatorio para continuar" : bloqueosPaso.length ? `Faltan ${bloqueosPaso.length} datos obligatorios para continuar` : "✓ Puedes continuar a la siguiente etapa"}
              </p>
            )}
            {delPaso.length === 0 ? (
              <p className="mt-3 text-sm text-emerald-800">✓ Esta etapa se ve bien.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {delPaso.map((h, i) => <ItemHallazgo key={i} h={h} />)}
              </ul>
            )}
            {e.paso === 2 && temas.length === 0 && e.titulo.length > 3 && (
              <p className="mt-3 text-xs text-slate-600">Sugerencia: menciona el tipo de producto o servicio (por ejemplo “laptops” o “mantenimiento”) y te haré preguntas más precisas. Reconozco: {TEMAS.map((x) => x.nombre.toLowerCase()).join(", ")}.</p>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
            <p className="font-semibold text-slate-900">Estado del requerimiento</p>
            <dl className="mt-2 space-y-2">
              <div className="flex justify-between gap-2"><dt className="text-slate-500">Necesidad</dt><dd className="text-right">{e.necesidad_tipo ? NOMBRE_NECESIDAD[e.necesidad_tipo] : "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-slate-500">Tipo de compra</dt><dd className="text-right">{e.tipo_compra ? `${TIPOS[e.tipo_compra].nombre}${e.tipo_confirmado ? "" : " (automático)"}` : "Por identificar"}{e.urgente && " · Urgente"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-slate-500">Valor estimado</dt><dd className="text-right">{total > 0 ? dinero(total) : "Por determinar"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-slate-500">Licitación</dt>
                <dd className={`text-right font-medium ${licitacion.estado === "REQUIERE" ? "text-red-700" : licitacion.estado === "NO_REQUIERE" ? "text-emerald-700" : "text-amber-700"}`}>
                  {licitacion.estado === "REQUIERE" ? "Requiere licitación" : licitacion.estado === "NO_REQUIERE" ? "No requiere por valor" : "Por determinar"}
                </dd></div>
              <div className="flex justify-between gap-2"><dt className="text-slate-500">Adjuntos</dt><dd>{adjuntos}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-slate-500">Datos por completar</dt><dd>{faltanTotal}</dd></div>
            </dl>
          </div>
        </aside>
      </div>
      </Errores.Provider>
    </div>
  );
}

function ItemHallazgo({ h }: { h: Hallazgo }) {
  const estilo = { falta: ["○", "text-slate-700"], contradiccion: ["⚠️", "text-red-800"], sugerencia: ["💡", "text-blue-900"], adjunto: ["📎", "text-slate-700"] }[h.tipo];
  return <li className={`flex gap-2 text-sm ${estilo[1]}`}><span aria-hidden>{estilo[0]}</span><span>{h.texto}</span></li>;
}


function PreguntaDinamica({ q, valor, cambiar, noSe, necesidad, sugerencias }: { q: Pregunta; valor: string; cambiar: (v: string) => void; noSe?: { activo: boolean; cambiar: (v: boolean) => void }; necesidad: NecesidadTipo | ""; sugerencias: ReturnType<typeof sugerirPregunta> }) {
  return (
    <Campo campo={`r.${q.id}`} etiqueta={q.texto} opcional={q.opcional} recomendado={!q.opcional && !OBLIGATORIAS.has(q.id)} porque={q.ayuda} ejemplo={q.tipo !== "opciones" ? q.ejemplo : undefined} noSe={noSe}>
      {q.tipo === "opciones" ? <Chips nombre={q.texto} opciones={q.opciones!.map((o) => [o, o] as const)} valor={valor} cambiar={cambiar} />
        : q.tipo === "parrafo" ? <textarea aria-label={q.texto} rows={3} maxLength={3000} className={clase} value={valor} onChange={(x) => cambiar(x.target.value)} />
        : <input aria-label={q.texto} type={q.tipo === "fecha" ? "date" : q.tipo === "numero" ? "number" : "text"} min={q.tipo === "numero" ? 0 : undefined} maxLength={300}
            className={`${clase} ${q.tipo !== "texto" ? "max-w-xs" : ""}`} value={valor} onChange={(x) => cambiar(x.target.value)} />}
      {sugerencias && "fechas" in sugerencias && <FechasRapidas opciones={sugerencias.fechas} valor={valor} elegir={cambiar} />}
      {sugerencias && "opciones" in sugerencias && (
        <Rapidas etiqueta={sugerencias.modo === "agregar" ? "Agrega con un clic:" : "Rápido:"} opciones={sugerencias.opciones} ocultar={valor}
          elegir={(v) => cambiar(sugerencias.modo === "agregar" ? agregarFrase(valor, v) : v)} />
      )}
      {(q.tipo === "texto" || q.tipo === "parrafo") && (
        <GuiaTexto valor={valor} campo={q.id === "alcance" ? "alcance" : q.tipo} necesidad={necesidad} obligatorio={!q.opcional} compacto={q.tipo === "texto"} aplicar={cambiar} />
      )}
    </Campo>
  );
}

function Resumen({ e, cambiar, ir, corregir, centros, categorias, criterios, usuario, adjuntos, descripcionGenerada, licitacion, total, hallazgos }: {
  e: EstadoAsistente; cambiar: (c: Partial<EstadoAsistente>) => void; ir: (p: number) => void; corregir: (p: number, campo?: string) => void; centros: Centro[]; categorias: CategoriaFicha[];
  criterios: CriterioPrioridad[]; usuario: { nombre: string; areaNombre: string | null }; adjuntos: number; descripcionGenerada: string;
  licitacion: ReturnType<typeof evaluarLicitacion>; total: number; hallazgos: Hallazgo[];
}) {
  const P = <span className="rounded bg-amber-100 px-1.5 text-xs font-medium text-amber-900">Pendiente de confirmar</span>;
  const v = (x: string | null | undefined) => (x && x.trim() ? x : P);
  const centro = centros.find((c) => c.id === e.centro_costo_id);
  const pendientes = pendientesDeConfirmar(e, adjuntos);
  const especificaciones = generarEspecificaciones(e);
  const cantidad = [textoCantidad(e), !CON_ITEMS.has(e.necesidad_tipo) && e.r.alcance, e.r.duracion && `Duración: ${e.r.duracion}`, e.r.vigencia && `Renovación por: ${e.r.vigencia}`].filter(Boolean).join(" · ") || null;
  const filas: [string, ReactNode, number][] = [
    ["Empresa", EMPRESA, 0],
    ["Área solicitante", centro?.nombre ?? usuario.areaNombre ?? P, 4],
    ["Responsable", usuario.nombre, 0],
    ["Necesidad", e.necesidad_tipo ? NOMBRE_NECESIDAD[e.necesidad_tipo] : P, 1],
    ["Tipo de compra", <>{e.tipo_compra ? TIPOS[e.tipo_compra].nombre : P}{e.urgente && <span className="ml-2 rounded bg-red-100 px-1.5 text-xs text-red-800">Urgente · {criterios.find((c) => c.id === e.criterio_prioridad_id)?.nombre ?? "sin criterio"}</span>}</>, 3],
    ...(e.urgente ? [["Aprobación de la alta gerencia", nombreAprobacionUrgencia(e.r.urg_aprobacion) ?? P, 3] as [string, ReactNode, number]] : []),
    ["Producto o servicio requerido", v(e.titulo), 2],
    ["Categoría", categorias.find((c) => c.id === e.categoria_id)?.nombre ?? P, 2],
    ["Justificación", v(e.justificacion || e.problema), 2],
    ["Cantidad y alcance", v(cantidad), 2],
    ["Características indispensables", e.pendientes.includes("ESPECIFICACIONES") ? P : v(especificaciones), 2],
    ["Ubicación / lugar de entrega", e.pendientes.includes("LUGAR_ENTREGA") ? P : v(e.ubicacion), 2],
    ["Criterios de aceptación", e.pendientes.includes("CRITERIOS_ACEPTACION") ? P : v(e.criterios_aceptacion), 2],
    ["Fecha requerida", e.fecha_requerida ? fechaLegible(e.fecha_requerida) : P, 3],
    ["Planificación anual", e.planificacion_anual ? OPCIONES_PLANIFICACION.find(([k]) => k === e.planificacion_anual)![1] : P, 4],
    ["Estimación económica", <>{OPCIONES_VALOR.find(([k]) => k === e.conocimiento_valor)?.[1] ?? P}{total > 0 && <> · <strong>{dinero(total)}</strong></>}{e.referencia_monto && <span className="block text-xs text-slate-500">Respaldo: {e.referencia_monto}</span>}</>, 4],
    ["Disponibilidad presupuestaria", OPCIONES_DISPONIBILIDAD.find(([k]) => k === e.disponibilidad_presupuesto)?.[1] ?? P, 4],
    ["Partida presupuestaria", e.partida_presupuestaria || "No indicada", 4],
    ["Autorización del gasto", "Pendiente: la otorga el Analista de Compras al aprobarla (este registro no autoriza la contratación)", 0],
    ["Licitación", <span key="l" className={licitacion.estado === "REQUIERE" ? "font-medium text-red-700" : ""}>{licitacion.motivo}</span>, 4],
    ["Expectativa de apoyo de Compras", e.apoyo_compras.length ? e.apoyo_compras.map((a) => NOMBRE_APOYO[a]).join(" · ") : P, 5],
    ["Estudio de mercado", e.estudio_mercado ? `Sí${e.sin_intencion_compra ? " (sin intención de compra inmediata)" : ""}` : "No", 5],
    ["Archivos adjuntos", adjuntos ? `${adjuntos} archivo${adjuntos > 1 ? "s" : ""}` : "Ninguno", 6],
  ];
  const contradicciones = hallazgos.filter((h) => h.tipo === "contradiccion");
  const faltan = hallazgos.filter((h) => h.tipo === "falta");
  return (
    <>
      <Bloque titulo="Resumen de tu requerimiento" descripcion="Revisa la ficha. Puedes editar cualquier sección antes de confirmar.">
        <dl className="divide-y divide-slate-100 text-sm">
          {filas.map(([t, val, paso]) => (
            <div key={t} className="grid gap-1 py-2 sm:grid-cols-[200px_1fr_auto]">
              <dt className="text-slate-500">{t}</dt><dd className="whitespace-pre-line">{val}</dd>
              {paso > 0 ? <button type="button" onClick={() => ir(paso)} className="text-left text-xs text-blue-700 hover:underline sm:text-right">Editar</button> : <span />}
            </div>
          ))}
        </dl>
      </Bloque>
      <RequisitosMinimos e={e} titulo="Requisitos mínimos (así lo recibirá Compras)" />
      <Bloque campos={["descripcion_editada"]} titulo="Descripción estructurada del requerimiento" descripcion="La armamos solo con tus respuestas. Puedes ajustarla con tus palabras.">
        <textarea aria-label="Descripción estructurada" rows={8} maxLength={4000} className={clase} value={e.descripcion_editada ?? descripcionGenerada} onChange={(x) => cambiar({ descripcion_editada: x.target.value })} />
        {e.descripcion_editada !== null && <GuiaTexto valor={e.descripcion_editada} campo="descripcion" necesidad={e.necesidad_tipo} compacto aplicar={(v) => cambiar({ descripcion_editada: v })} />}
        {e.descripcion_editada !== null && <button type="button" className="text-xs text-blue-700 underline" onClick={() => cambiar({ descripcion_editada: null })}>Volver a la descripción generada</button>}
      </Bloque>
      <Bloque campos={["correos_informar"]} titulo="Personas a informar por correo" descripcion={e.urgente ? "Obligatorio en compras urgentes. Al confirmar y enviar, les llegará automáticamente un resumen de esta solicitud." : "Opcional. Al confirmar y enviar, les llegará automáticamente un resumen de esta solicitud."}>
        <CorreosInformar valor={e.correos_informar} cambiar={(v) => cambiar({ correos_informar: v })} />
        <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-blue-800">Ver el resumen que recibirán</summary>
          {(() => {
            const informe = informeSolicitud(e, {
              codigo: null, empresa: EMPRESA, solicitante: usuario.nombre, area: usuario.areaNombre,
              categoria: categorias.find((c) => c.id === e.categoria_id)?.nombre ?? null,
              criterioUrgencia: criterios.find((c) => c.id === e.criterio_prioridad_id)?.nombre ?? null,
              licitacion: licitacion.motivo, total, adjuntos, url: null, fechaEnvio: "día del envío",
            });
            return (
              <div className="mt-2 space-y-1">
                <p className="text-xs text-slate-600"><span className="font-medium">Asunto:</span> {informe.asunto}</p>
                <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800">{informe.texto}</pre>
              </div>
            );
          })()}
        </details>
      </Bloque>
      {faltan.length > 0 && (
        <Aviso tono="error">
          <p className="font-medium">Todavía no puedes enviar: completa o aclara {faltan.length === 1 ? "1 dato" : `${faltan.length} datos`}.</p>
          <ul className="mt-1 space-y-1">
            {faltan.map((h, i) => <li key={i}><button type="button" className="text-left underline" onClick={() => corregir(h.paso, h.campo)}>{h.texto}</button></li>)}
          </ul>
          <p className="mt-1 text-xs">{ayudaFaltantes(faltan.map((h) => h.campo))}</p>
        </Aviso>
      )}
      {(contradicciones.length > 0 || pendientes.length > 0) && (
        <Bloque titulo="Información pendiente o por confirmar">
          {contradicciones.length > 0 && <ul className="space-y-1">{contradicciones.map((h, i) => <ItemHallazgo key={i} h={h} />)}</ul>}
          {pendientes.length > 0 && <p className="text-sm text-slate-700"><span className="font-medium">Compras confirmará contigo:</span> {pendientes.join(" · ")}.</p>}
        </Bloque>
      )}
      <Aviso tono="alerta">{MENSAJES_PRESUPUESTO.autorizacion} Tampoco se adjudica ni se emite una orden de compra automáticamente.</Aviso>
    </>
  );
}
