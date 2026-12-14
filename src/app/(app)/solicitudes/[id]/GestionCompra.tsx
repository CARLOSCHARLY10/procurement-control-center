import Link from "next/link";
import { tieneAlguno, type Sesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero, hoyEcuador } from "@/lib/solicitudes";
import { ESTADOS_COMPROMETIDOS, ESTADOS_OC, VALIDACION_TECNICA, type EstadoOC, type ValidacionTecnica } from "@/lib/compras";
import { Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { Adjuntos } from "@/components/Adjuntos";
import { descartarCotizacion } from "@/app/(app)/compras/acciones";
import { AsignarComprador, CerrarSolicitud, NuevaCotizacion } from "./FormulariosCompra";

type Solicitud = { id: string; estado: string; aprobacion_gerencia_requiere_verificar?: boolean; aprobacion_gerencia_verificada_en?: string | null; comprador_id: string | null; solicitante_id: string; monto_estimado: number; moneda: string; categoria_id: string };
type Cotizacion = {
  id: string; numero_proveedor: string | null; fecha: string; validez_hasta: string | null; monto: number; moneda: string;
  plazo_entrega_dias: number | null; condiciones_pago: string | null; observaciones: string | null; seleccionada: boolean; activo: boolean;
  precio_inicial: number | null; garantia: string | null; especificaciones: string | null; exclusiones: string | null;
  validacion_tecnica: ValidacionTecnica; adjudicada: boolean;
  proveedor: { razon_social: string } | null;
};

/** Sección de compra de la ficha de solicitud: comprador, cotizaciones y órdenes de compra. */
export async function GestionCompra({ s, sesion, enRevisionAnalista = false }: { s: Solicitud; sesion: Sesion; enRevisionAnalista?: boolean }) {
  if (!["APROBADA", "EN_GESTION"].includes(s.estado) && !s.comprador_id && !enRevisionAnalista) return null;
  const supabase = await crearClienteServidor();
  const esJefatura = tieneAlguno(sesion, ["JEFATURA"]);
  const esComprador = s.comprador_id === sesion.usuarioId && tieneAlguno(sesion, ["COMPRADOR"]);
  const gestiona = esComprador && s.estado === "EN_GESTION";
  const veCotizaciones = esComprador || tieneAlguno(sesion, ["JEFATURA", "AUDITOR"]);
  const pagina = `/solicitudes/${s.id}`;

  const [{ data: comprador }, { data: compradores }, { data: categoria }, { data: cotizaciones }, { data: ordenes }, { data: proveedores }] = await Promise.all([
    s.comprador_id ? supabase.from("perfiles").select("nombre_completo").eq("id", s.comprador_id).maybeSingle() : Promise.resolve({ data: null }),
    esJefatura ? supabase.rpc("compradores_disponibles") : Promise.resolve({ data: [] }),
    esJefatura ? supabase.from("categorias_compra").select("comprador_defecto_id").eq("id", s.categoria_id).maybeSingle() : Promise.resolve({ data: null }),
    veCotizaciones
      ? supabase.from("cotizaciones").select("id, numero_proveedor, fecha, validez_hasta, monto, moneda, plazo_entrega_dias, condiciones_pago, observaciones, seleccionada, activo, precio_inicial, garantia, especificaciones, exclusiones, validacion_tecnica, adjudicada, proveedor:proveedores(razon_social)").eq("solicitud_id", s.id).order("monto")
      : Promise.resolve({ data: [] }),
    supabase.from("ordenes_compra").select("id, codigo, estado, monto_total, moneda, proveedor:proveedores(razon_social)").eq("solicitud_id", s.id).order("creado_en"),
    gestiona ? supabase.from("proveedores").select("id, razon_social, identificacion").eq("activo", true).order("razon_social") : Promise.resolve({ data: [] }),
  ]);
  const listaCompradores = ((compradores ?? []) as { id: string; nombre_completo: string }[])
    .filter((c) => c.id !== s.solicitante_id)
    .map((c) => ({ id: c.id, nombre: c.nombre_completo }));
  const sugerido = (categoria as { comprador_defecto_id: string | null } | null)?.comprador_defecto_id ?? "";
  const cots = (cotizaciones ?? []) as unknown as Cotizacion[];
  const ocs = (ordenes ?? []) as unknown as { id: string; codigo: string | null; estado: EstadoOC; monto_total: number; moneda: string; proveedor: { razon_social: string } | null }[];
  const puedeCerrar = s.estado === "EN_GESTION" && (esComprador || esJefatura)
    && ocs.length > 0 && ocs.every((o) => o.estado === "CERRADA" || o.estado === "ANULADA") && ocs.some((o) => o.estado === "CERRADA");
  const comprometido = ocs.filter((o) => ESTADOS_COMPROMETIDOS.includes(o.estado)).reduce((t, o) => t + Number(o.monto_total), 0);

  return (
    <>
      <Tarjeta titulo="Analista de Compras">
        <p className="mb-3 text-sm">
          {comprador ? <strong>{(comprador as { nombre_completo: string }).nombre_completo}</strong> : <span className="text-slate-500">Sin asignar</span>}
        </p>
        {enRevisionAnalista && (
          <p className="mb-3 text-xs text-slate-600">
            {s.comprador_id ? "Revisa la solicitud con la ayuda de Compras y decide si la aprueba, la devuelve con preguntas o la rechaza." : "La categoría no tiene un analista por defecto: la Jefatura de Compras debe asignar quién la revisa y aprueba."}
          </p>
        )}
        {esJefatura && s.estado === "APROBADA" && s.comprador_id && s.aprobacion_gerencia_requiere_verificar && !s.aprobacion_gerencia_verificada_en ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-falta-verificar>
            Compra urgente aprobada por el analista: verifique la aprobación de la gerencia (tarjeta «Aprobación de la gerencia») y pasará a gestión de compra.
          </p>
        ) : esJefatura && s.estado === "APROBADA" && s.aprobacion_gerencia_requiere_verificar && !s.aprobacion_gerencia_verificada_en ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" data-falta-verificar>
            Compra urgente: primero verifique la aprobación de la gerencia (tarjeta «Aprobación de la gerencia»). Después podrá asignar el analista de compras.
          </p>
        ) : esJefatura && (["APROBADA", "EN_GESTION"].includes(s.estado) || enRevisionAnalista) && (
          <AsignarComprador
            id={s.id}
            compradores={listaCompradores}
            actual={s.comprador_id ?? (listaCompradores.some((c) => c.id === sugerido) ? sugerido : "")}
          />
        )}
      </Tarjeta>

      {veCotizaciones && !["APROBADA", "EN_APROBACION"].includes(s.estado) && (
        <Tarjeta
          titulo="Cotizaciones"
          acciones={cots.some((c) => c.activo) && (
            <Link href={`/compras/comparativo/${s.id}`} className="inline-flex rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-100">Cuadro comparativo</Link>
          )}
        >
          <div className="space-y-4">
            {cots.length ? cots.map((c) => (
              <div key={c.id} className={`rounded-lg border p-3 text-sm ${c.activo ? "border-slate-200" : "border-slate-100 bg-slate-50 opacity-70"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{c.proveedor?.razon_social}</p>
                    <p className="text-xs text-slate-500">
                      {[c.numero_proveedor && `N.º ${c.numero_proveedor}`, `Fecha ${c.fecha}`, c.validez_hasta && `válida hasta ${c.validez_hasta}`,
                        c.plazo_entrega_dias != null && `entrega en ${c.plazo_entrega_dias} días`, c.condiciones_pago, c.garantia && `garantía ${c.garantia}`].filter(Boolean).join(" · ")}
                    </p>
                    {c.especificaciones && <p className="mt-1 text-slate-700"><span className="text-slate-500">Especificaciones:</span> {c.especificaciones}</p>}
                    {c.exclusiones && <p className="mt-1 text-slate-700"><span className="text-slate-500">Exclusiones:</span> {c.exclusiones}</p>}
                    {c.observaciones && <p className="mt-1 text-slate-700">{c.observaciones}</p>}
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{dinero(c.monto, c.moneda)}</p>
                    {c.precio_inicial != null && Number(c.precio_inicial) !== Number(c.monto) && (
                      <p className="text-xs text-slate-500">Oferta inicial {dinero(c.precio_inicial, c.moneda)}</p>
                    )}
                    <div className="mt-1 flex flex-wrap justify-end gap-1">
                      {c.activo && <Etiqueta color={VALIDACION_TECNICA[c.validacion_tecnica].color}>{VALIDACION_TECNICA[c.validacion_tecnica].etiqueta}</Etiqueta>}
                      {c.adjudicada && <Etiqueta color="azul">Adjudicada</Etiqueta>}
                    </div>
                    {c.seleccionada && <Etiqueta color="verde">Seleccionada</Etiqueta>}
                    {!c.activo && <Etiqueta>Descartada</Etiqueta>}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-end justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Adjuntos entidad="COTIZACION" registroId={c.id} pagina={pagina} usuarioId={sesion.usuarioId} puedeAdjuntar={gestiona && c.activo} compacto />
                  </div>
                  {gestiona && c.activo && !c.seleccionada && (
                    <form action={descartarCotizacion}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="solicitud_id" value={s.id} />
                      <button className="text-xs text-red-700 hover:underline">Descartar</button>
                    </form>
                  )}
                </div>
              </div>
            )) : <p className="text-sm text-slate-500">Aún no hay cotizaciones.</p>}
            {gestiona && (
              <details className="rounded-lg border border-dashed border-slate-300 p-3" open={!cots.length}>
                <summary className="cursor-pointer text-sm font-medium text-blue-800">+ Registrar cotización</summary>
                <div className="mt-3">
                  {proveedores?.length
                    ? <NuevaCotizacion solicitudId={s.id} proveedores={proveedores.map((p) => ({ id: p.id, nombre: `${p.razon_social} (${p.identificacion})` }))} hoy={hoyEcuador()} />
                    : <p className="text-sm text-slate-600">Primero registre el proveedor en <Link href="/proveedores" className="text-blue-700 underline">Proveedores</Link>.</p>}
                </div>
              </details>
            )}
          </div>
        </Tarjeta>
      )}

      {(ocs.length > 0 || gestiona) && (
        <Tarjeta
          titulo="Órdenes de compra"
          acciones={gestiona && (
            <Link href={`/ordenes/nueva?solicitud=${s.id}`} className="inline-flex rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800">Nueva orden de compra</Link>
          )}
        >
          <Tabla columnas={["OC", "Proveedor", "Monto", "Estado"]} vacio={!ocs.length}>
            {ocs.map((o) => (
              <tr key={o.id}>
                <Celda className="font-mono text-xs"><Link href={`/ordenes/${o.id}`} className="text-blue-800 hover:underline">{o.codigo ?? "Borrador"}</Link></Celda>
                <Celda>{o.proveedor?.razon_social}</Celda>
                <Celda>{dinero(o.monto_total, o.moneda)}</Celda>
                <Celda><Etiqueta color={ESTADOS_OC[o.estado].color}>{ESTADOS_OC[o.estado].etiqueta}</Etiqueta></Celda>
              </tr>
            ))}
          </Tabla>
          <p className="mt-3 text-xs text-slate-500">
            Aprobado: {dinero(s.monto_estimado, s.moneda)} · Comprometido en OC: {dinero(comprometido, s.moneda)}. Si una OC supera lo aprobado, pasa a aprobación de la Jefatura.
          </p>
        </Tarjeta>
      )}
      {puedeCerrar && <Tarjeta titulo="Cerrar solicitud"><CerrarSolicitud id={s.id} /></Tarjeta>}
    </>
  );
}
