"use client";
import { useActionState, useState, type ReactNode } from "react";
import { guardarSolicitud } from "./acciones";
import { GuiaTexto } from "./asistente/GuiaTexto";
import { textosBloqueantes, textosFormulario } from "@/lib/asistente/calidad";
import { Aviso, Boton, Campo, Entrada, Selector } from "@/components/ui";
import { dinero } from "@/lib/solicitudes";
import { diasCompra, fechaLegible, GUIA_PRIORIDAD, GUIA_TIPO_COMPRA, OPCIONES_COMPRA, sumarDiasHabiles, tipoEfectivo, TIPOS_COMPRA, type CategoriaFicha, type CriterioPrioridad, type Plazo } from "@/lib/plazos";

type Linea = { descripcion: string; cantidad: string; unidad: string; precio_estimado: string };
type Opcion = { id: string; nombre: string };

export type DatosSolicitud = {
  id?: string;
  titulo: string;
  descripcion: string;
  centro_costo_id: string;
  categoria_id: string;
  fecha_requerida: string;
  prioridad: string;
  alcance?: string | null;
  especificaciones?: string | null;
  criterios_aceptacion?: string | null;
  lugar_entrega?: string | null;
  marca_referencia?: string | null;
  acepta_equivalentes?: boolean;
  garantia_requerida?: string | null;
  requiere_instalacion?: boolean;
  requiere_capacitacion?: boolean;
  normas_requisitos?: string | null;
  contacto_tecnico?: string | null;
  tipo_compra?: string | null;
  criterio_prioridad_id?: string | null;
  justificacion_urgencia?: string | null;
  impacto_no_compra?: string | null;
  lineas: Linea[];
};

const lineaVacia: Linea = { descripcion: "", cantidad: "1", unidad: "UND", precio_estimado: "" };
const claseTexto = "block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20";

function Seccion({ titulo, descripcion, children, paso }: { titulo: string; descripcion?: string; children: ReactNode; paso: number }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-semibold text-white">{paso}</span>
        <div>
          <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>
          {descripcion && <p className="text-sm text-slate-600">{descripcion}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function FormularioSolicitud({ inicial, centros, categorias, plazos, criterios, hoy }: {
  inicial?: DatosSolicitud; centros: Opcion[]; categorias: CategoriaFicha[]; plazos: Plazo[]; criterios: CriterioPrioridad[]; hoy: string;
}) {
  const [estado, accion, pendiente] = useActionState(guardarSolicitud, null);
  const [lineas, setLineas] = useState<Linea[]>(inicial?.lineas.length ? inicial.lineas : [{ ...lineaVacia }]);
  // Todo controlado: si el servidor rechaza el envío, no se pierde lo escrito
  const [d, setD] = useState({
    titulo: inicial?.titulo ?? "", descripcion: inicial?.descripcion ?? "", centro_costo_id: inicial?.centro_costo_id ?? "",
    categoria_id: inicial?.categoria_id ?? "", fecha_requerida: inicial?.fecha_requerida ?? "", prioridad: inicial?.prioridad ?? "NORMAL",
    alcance: inicial?.alcance ?? "", especificaciones: inicial?.especificaciones ?? "", criterios_aceptacion: inicial?.criterios_aceptacion ?? "",
    lugar_entrega: inicial?.lugar_entrega ?? "", marca_referencia: inicial?.marca_referencia ?? "", garantia_requerida: inicial?.garantia_requerida ?? "",
    normas_requisitos: inicial?.normas_requisitos ?? "", contacto_tecnico: inicial?.contacto_tecnico ?? "",
    tipo_compra: inicial?.tipo_compra ?? "", criterio_prioridad_id: inicial?.criterio_prioridad_id ?? "", justificacion_urgencia: inicial?.justificacion_urgencia ?? "",
    impacto_no_compra: inicial?.impacto_no_compra ?? "",
  });
  const [marcas, setMarcas] = useState({
    acepta_equivalentes: inicial?.acepta_equivalentes ?? true,
    requiere_instalacion: inicial?.requiere_instalacion ?? false,
    requiere_capacitacion: inicial?.requiere_capacitacion ?? false,
  });
  const c = (k: keyof typeof d) => ({ name: k, value: d[k], onChange: (e: { target: { value: string } }) => setD((x) => ({ ...x, [k]: e.target.value })) });

  const categoria = categorias.find((x) => x.id === d.categoria_id) ?? null;
  const tipo = tipoEfectivo(d.tipo_compra, categoria);
  const dias = diasCompra(plazos, d.prioridad, tipo, categoria);
  const opcion = d.prioridad === "URGENTE" ? "URGENTE" : tipo;
  const minima = sumarDiasHabiles(hoy, dias);
  const fechaCorta = d.fecha_requerida !== "" && d.fecha_requerida < minima;
  const esUrgente = d.prioridad === "URGENTE";
  const criteriosNivel = criterios.filter((x) => x.prioridad === d.prioridad);
  const fichaLista = [d.descripcion.trim().length >= 20, d.especificaciones.trim().length >= 20, d.criterios_aceptacion.trim().length >= 10, d.lugar_entrega.trim().length >= 3];
  const bloqueos = textosBloqueantes(textosFormulario(d), "");
  const total = lineas.reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio_estimado) || 0), 0);
  const cambiar = (i: number, campo: keyof Linea, valor: string) => setLineas((ls) => ls.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));

  return (
    <form action={accion} className="space-y-6">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="id" value={inicial?.id ?? ""} />
      <input type="hidden" name="lineas" value={JSON.stringify(lineas)} />
      {Object.entries(marcas).map(([k, v]) => <input key={k} type="hidden" name={k} value={v ? "1" : "0"} />)}

      <Seccion paso={1} titulo="Datos generales">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Campo etiqueta="Título" ayuda="Resumen corto de lo que necesita.">
              <Entrada required maxLength={150} placeholder="Ej.: Guantes de nitrilo para bodega" {...c("titulo")} />
              <GuiaTexto valor={d.titulo} campo="titulo" aplicar={(v) => setD((x) => ({ ...x, titulo: v }))} />
            </Campo>
          </div>
          <Campo etiqueta="Centro de costo">
            <Selector required {...c("centro_costo_id")}>
              <option value="" disabled>Seleccione…</option>
              {centros.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </Selector>
          </Campo>
          <Campo etiqueta="Categoría de compra">
            <Selector required {...c("categoria_id")}>
              <option value="" disabled>Seleccione…</option>
              {categorias.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </Selector>
          </Campo>
        </div>
      </Seccion>

      <Seccion paso={2} titulo="Ficha técnica" descripcion="Deje clara la necesidad: con una buena ficha, Compras cotiza bien a la primera y no tiene que volver a preguntarle.">
        {categoria?.guia_ficha && (
          <div className="mb-4"><Aviso>Para <strong>{categoria.nombre}</strong> detalle: {categoria.guia_ficha}</Aviso></div>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Campo etiqueta="1. Necesidad *" ayuda="¿Qué necesita, para qué se usará y qué problema resuelve? ¿Es reposición, reemplazo o algo nuevo?">
              <textarea rows={3} required maxLength={4000} className={claseTexto} placeholder="Ej.: Guantes para el personal de bodega que manipula químicos de limpieza; los actuales se rompen con el uso." {...c("descripcion")} />
              <GuiaTexto valor={d.descripcion} campo="problema" aplicar={(v) => setD((x) => ({ ...x, descripcion: v }))} />
            </Campo>
          </div>
          <div className="md:col-span-2">
            <Campo etiqueta="2. Especificaciones técnicas *" ayuda="Características medibles: material, medidas, capacidad, potencia, versión, compatibilidad, presentación. Para servicios: requisitos del proveedor.">
              <textarea rows={3} maxLength={4000} className={claseTexto} placeholder="Ej.: Nitrilo de 8 mil, sin polvo, tallas M y L, resistencia química norma EN 374, caja de 100 unidades." {...c("especificaciones")} />
              <GuiaTexto valor={d.especificaciones} campo="caracteristicas" aplicar={(v) => setD((x) => ({ ...x, especificaciones: v }))} />
            </Campo>
          </div>
          <div className="md:col-span-2">
            <Campo etiqueta="3. Alcance (servicios, obras o proyectos)" ayuda="Actividades, entregables, horarios, duración y qué pone su área.">
              <textarea rows={2} maxLength={3000} className={claseTexto} {...c("alcance")} />
              <GuiaTexto valor={d.alcance} campo="alcance" obligatorio={false} aplicar={(v) => setD((x) => ({ ...x, alcance: v }))} />
            </Campo>
          </div>
          <Campo etiqueta="4. Marca o modelo de referencia" ayuda="Solo como referencia, salvo que sea indispensable.">
            <Entrada maxLength={300} placeholder="Ej.: Ansell TouchNTuff 92-600" {...c("marca_referencia")} />
          </Campo>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={marcas.acepta_equivalentes} onChange={(e) => setMarcas((m) => ({ ...m, acepta_equivalentes: e.target.checked }))} />
              Acepta marcas equivalentes (recomendado: más ofertas y mejor precio)
            </label>
          </div>
          <div className="md:col-span-2">
            <Campo etiqueta="5. Criterios de aceptación *" ayuda="¿Cómo sabrá que lo recibido es correcto? Pruebas, certificados, muestras o conformidad requerida.">
              <textarea rows={2} maxLength={2000} className={claseTexto} placeholder="Ej.: Certificado EN 374 del fabricante y muestra aprobada por Seguridad Industrial." {...c("criterios_aceptacion")} />
              <GuiaTexto valor={d.criterios_aceptacion} campo="criterios_aceptacion" aplicar={(v) => setD((x) => ({ ...x, criterios_aceptacion: v }))} />
            </Campo>
          </div>
          <Campo etiqueta="6. Garantía requerida"><Entrada maxLength={300} placeholder="Ej.: 12 meses contra defectos" {...c("garantia_requerida")} /></Campo>
          <Campo etiqueta="7. Normas, permisos o requisitos" ayuda="Certificaciones, seguridad, ambiente, documentos del proveedor.">
            <Entrada maxLength={1000} {...c("normas_requisitos")} />
          </Campo>
          <div className="flex flex-wrap gap-6 md:col-span-2">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={marcas.requiere_instalacion} onChange={(e) => setMarcas((m) => ({ ...m, requiere_instalacion: e.target.checked }))} />
              Requiere instalación o puesta en marcha
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={marcas.requiere_capacitacion} onChange={(e) => setMarcas((m) => ({ ...m, requiere_capacitacion: e.target.checked }))} />
              Requiere capacitación
            </label>
          </div>
          <Campo etiqueta="8. Lugar de entrega *"><Entrada maxLength={300} placeholder="Ej.: Bodega central, km 10 vía Daule" {...c("lugar_entrega")} /></Campo>
          <Campo etiqueta="9. Contacto técnico" ayuda="Quién puede resolver dudas técnicas del proveedor."><Entrada maxLength={200} {...c("contacto_tecnico")} /></Campo>
        </div>
        <p className={`mt-4 text-sm ${fichaLista.every(Boolean) ? "text-emerald-700" : "text-slate-600"}`}>
          Ficha técnica: {fichaLista.filter(Boolean).length} de 4 campos obligatorios completos{fichaLista.every(Boolean) ? " ✓" : " (*)"}
        </p>
      </Seccion>

      <Seccion paso={3} titulo="Tipo de compra y fecha requerida" descripcion="El tipo de compra define cuánto toma comprar. Marque Urgente solo si cumple uno de sus criterios.">
        <fieldset className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="mb-2 text-sm font-medium text-slate-700">Tipo de compra *</legend>
          {(Object.keys(OPCIONES_COMPRA) as (keyof typeof OPCIONES_COMPRA)[]).map((t) => {
            const activo = opcion === t;
            const rojo = t === "URGENTE";
            return (
              <label key={t} className={`cursor-pointer rounded-lg border p-3 text-sm ${activo ? (rojo ? "border-red-600 bg-red-50 ring-2 ring-red-600/20" : "border-blue-600 bg-blue-50 ring-2 ring-blue-600/20") : "border-slate-200 hover:border-slate-300"}`}>
                <span className="flex items-center gap-2 font-semibold">
                  <input type="radio" name="tipo_compra" value={t} checked={activo} required
                    onChange={() => setD((x) => ({ ...x, prioridad: t === "URGENTE" ? "URGENTE" : "NORMAL", tipo_compra: t === "URGENTE" ? x.tipo_compra : t, criterio_prioridad_id: t === "URGENTE" ? x.criterio_prioridad_id : "" }))} />
                  {OPCIONES_COMPRA[t]}
                </span>
                <span className={`mt-1 block text-xs font-medium ${rojo ? "text-red-800" : "text-blue-800"}`}>{diasCompra(plazos, t === "URGENTE" ? "URGENTE" : "NORMAL", t, categoria)} días hábiles de compra</span>
                <span className="mt-1 block text-xs text-slate-600">{rojo ? GUIA_PRIORIDAD.URGENTE : GUIA_TIPO_COMPRA[t]}</span>
              </label>
            );
          })}
          {!esUrgente && !d.tipo_compra && categoria?.tipo_compra_defecto && (
            <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">Sugerido por la categoría {categoria.nombre}. Cámbielo si no corresponde.</p>
          )}
        </fieldset>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {esUrgente && <div className="md:col-span-2">
            <Campo etiqueta="Criterio que justifica la urgencia *">
              <Selector {...c("criterio_prioridad_id")} required={esUrgente}>
                <option value="">{esUrgente ? "Seleccione el criterio…" : "Sin criterio específico"}</option>
                {criteriosNivel.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </Selector>
            </Campo>
            {d.criterio_prioridad_id && (
              <p className="mt-1 text-xs text-slate-500">{criterios.find((x) => x.id === d.criterio_prioridad_id)?.descripcion}</p>
            )}
          </div>}
          {esUrgente && (
            <>
              <Campo etiqueta="Justificación de la urgencia *" ayuda="Hechos concretos: qué pasó, desde cuándo, quién lo detectó. Reemplaza el correo de urgencia.">
                <textarea rows={3} maxLength={2000} className={claseTexto} {...c("justificacion_urgencia")} />
              <GuiaTexto valor={d.justificacion_urgencia} campo="justificacion_urgencia" aplicar={(v) => setD((x) => ({ ...x, justificacion_urgencia: v }))} />
              </Campo>
              <Campo etiqueta="¿Qué pasa si no llega a tiempo? *" ayuda="Impacto en la operación, las personas, clientes o en lo legal.">
                <textarea rows={3} maxLength={1000} className={claseTexto} {...c("impacto_no_compra")} />
              <GuiaTexto valor={d.impacto_no_compra} campo="impacto_no_compra" aplicar={(v) => setD((x) => ({ ...x, impacto_no_compra: v }))} />
              </Campo>
            </>
          )}
          {d.prioridad === "URGENTE" && (
            <div className="md:col-span-2">
              <Aviso>Una compra Urgente necesita un documento de respaldo (foto, informe técnico, notificación). Guarde el borrador, adjúntelo en la ficha y luego envíe.</Aviso>
            </div>
          )}
          <Campo etiqueta="Fecha requerida *" ayuda={`Fecha más temprana posible: ${fechaLegible(minima)} (${dias} días hábiles para cotizar, aprobar y emitir la OC${d.prioridad === "URGENTE" ? ", por ser urgente" : categoria?.dias_atencion && categoria.dias_atencion >= dias ? `; la categoría ${categoria.nombre} lo requiere` : tipo ? `; compra ${TIPOS_COMPRA[tipo as keyof typeof TIPOS_COMPRA].toLowerCase()}` : "; elija el tipo de compra"}). El tiempo de entrega del proveedor se suma después.`}>
            <Entrada type="date" min={minima} required {...c("fecha_requerida")} />
          </Campo>
          {fechaCorta && (
            <div className="md:col-span-2">
              <Aviso tipo="error">
                La fecha {fechaLegible(d.fecha_requerida)} no es alcanzable{d.prioridad === "URGENTE" ? " ni siendo urgente" : ""}. Elija desde el {fechaLegible(minima)}
                {d.prioridad !== "URGENTE" ? ". Solo una compra Urgente acorta el plazo, y exige cumplir uno de sus criterios con respaldo." : "."}
              </Aviso>
            </div>
          )}
        </div>
      </Seccion>

      <Seccion paso={4} titulo="Líneas" descripcion="Qué se compra, cuánto y a qué precio estimado.">
        <div className="space-y-3">
          <div className="hidden grid-cols-12 gap-2 text-xs font-medium text-slate-500 md:grid">
            <span className="col-span-5">Descripción del bien o servicio</span>
            <span className="col-span-2">Cantidad</span>
            <span className="col-span-1">Unidad</span>
            <span className="col-span-2">Precio unit. estimado (USD)</span>
            <span className="col-span-2 text-right">Subtotal</span>
          </div>
          {lineas.map((l, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 border-b border-slate-100 pb-3 md:grid-cols-12 md:border-0 md:pb-0">
              <Entrada aria-label="Descripción" className="col-span-2 md:col-span-5" value={l.descripcion} onChange={(e) => cambiar(i, "descripcion", e.target.value)} required maxLength={500} placeholder="Ej.: Laptop 16 GB RAM" />
              <Entrada aria-label="Cantidad" className="md:col-span-2" type="number" min="0.001" step="any" value={l.cantidad} onChange={(e) => cambiar(i, "cantidad", e.target.value)} required />
              <Entrada aria-label="Unidad" className="md:col-span-1" value={l.unidad} onChange={(e) => cambiar(i, "unidad", e.target.value)} required maxLength={20} />
              <Entrada aria-label="Precio unitario estimado" className="md:col-span-2" type="number" min="0" step="0.01" value={l.precio_estimado} onChange={(e) => cambiar(i, "precio_estimado", e.target.value)} required />
              <div className="flex items-center justify-end gap-2 md:col-span-2">
                <span className="text-sm text-slate-700">{dinero((Number(l.cantidad) || 0) * (Number(l.precio_estimado) || 0))}</span>
                {lineas.length > 1 && (
                  <button type="button" onClick={() => setLineas((ls) => ls.filter((_, j) => j !== i))} className="text-xs text-red-700 hover:underline" aria-label={`Quitar línea ${i + 1}`}>
                    Quitar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <Boton type="button" variante="secundario" onClick={() => setLineas((ls) => [...ls, { ...lineaVacia }])} disabled={lineas.length >= 100}>
            + Agregar línea
          </Boton>
          <p className="text-sm">Monto estimado: <strong>{dinero(total)}</strong></p>
        </div>
      </Seccion>

      <div className="flex flex-wrap gap-3">
        <Boton type="submit" name="enviar" value="1" disabled={pendiente || bloqueos.length > 0}>{pendiente ? "Guardando…" : "Guardar y enviar a aprobación"}</Boton>
        <Boton type="submit" name="enviar" value="0" variante="secundario" disabled={pendiente} formNoValidate>Guardar borrador</Boton>
      </div>
      {bloqueos.length > 0 && <p className="text-xs text-red-800">Para enviar, corrige: {bloqueos.map((b) => b.nombre).join(", ")}. Puedes guardar el borrador mientras tanto.</p>}
      <p className="text-xs text-slate-500">* Obligatorio para enviar. Puede guardar el borrador incompleto y terminarlo después.</p>
    </form>
  );
}
