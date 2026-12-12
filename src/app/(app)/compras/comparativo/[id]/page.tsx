import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { cargarComparativo, filasComparativo } from "@/lib/comparativo";
import { dinero } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { Adjudicar, Matriz, Pesos, RetirarAdjudicacion } from "../Formularios";

export const metadata: Metadata = { title: "Cuadro comparativo" };

export default async function CuadroComparativo({ params }: PageProps<"/compras/comparativo/[id]">) {
  const sesion = await exigirRol(["COMPRADOR", "JEFATURA", "AUDITOR"]);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await crearClienteServidor();
  const datos = await cargarComparativo(supabase, id);
  if (!datos) notFound();
  const { solicitud: s, ofertas, criterios, puntaje } = datos;

  const gestiona = s.comprador_id === sesion.usuarioId && s.estado === "EN_GESTION" && tieneAlguno(sesion, ["COMPRADOR"]);
  const hayAdjudicada = ofertas.some((o) => o.adjudicada);
  const editable = gestiona && !hayAdjudicada;
  const criteriosConPeso = criterios.filter((c) => c.peso > 0);
  const validas = ofertas.filter((o) => o.validacion !== "NO_CUMPLE");
  const mejorPrecio = validas.length ? Math.min(...validas.map((o) => o.monto)) : null;
  const primera = ofertas.find((o) => o.posicion === 1);
  const pendientes = ofertas.filter((o) => o.validacion === "PENDIENTE").length;

  return (
    <>
      <p className="mb-2 text-sm"><Link href={`/solicitudes/${id}`} className="text-blue-700 hover:underline">← Volver a la solicitud</Link></p>
      <Encabezado
        titulo={`Cuadro comparativo · ${s.codigo}`}
        descripcion={`${s.titulo} · Aprobado ${dinero(s.monto_estimado, s.moneda)}`}
        acciones={ofertas.length > 0 && (
          <a href={`/compras/comparativo/${id}/excel`} className="inline-flex rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-800">
            ⬇ Descargar cuadro (.xlsx)
          </a>
        )}
      />

      {!ofertas.length ? (
        <Aviso>Aún no hay cotizaciones activas para comparar. Regístrelas en la ficha de la solicitud.</Aviso>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Indicador titulo="Ofertas comparadas" valor={String(ofertas.length)} detalle={`${validas.length} cumplen o están por validar`} />
            <Indicador titulo="Mejor precio" valor={mejorPrecio != null ? dinero(mejorPrecio, s.moneda) : "—"}
              detalle={mejorPrecio != null ? `${(((Number(s.monto_estimado) - mejorPrecio) / Number(s.monto_estimado)) * 100).toFixed(1)} % bajo lo aprobado` : ""} />
            <Indicador titulo="Mayor puntaje" valor={primera?.proveedor ?? "—"} detalle={primera?.total != null ? `${primera.total.toLocaleString("es-EC")} de 10` : ""} />
            <Indicador titulo="Validación técnica" valor={pendientes ? `${pendientes} pendiente${pendientes > 1 ? "s" : ""}` : "Completa"}
              detalle="La hace el área solicitante" />
          </div>

          {pendientes > 0 && (
            <Aviso>El área solicitante aún no valida {pendientes === 1 ? "una oferta" : `${pendientes} ofertas`}. Solo se adjudican ofertas que el área marca como “Cumple”.</Aviso>
          )}

          <Tarjeta titulo="Comparación de ofertas">
            <Matriz
              solicitudId={id}
              editable={editable}
              ofertas={ofertas.map((o) => ({ id: o.id, proveedor: o.proveedor, total: o.total, posicion: o.posicion, noCumple: o.validacion === "NO_CUMPLE", adjudicada: o.adjudicada }))}
              filas={filasComparativo(datos)}
              criterios={criteriosConPeso.map((c) => ({
                id: c.id, nombre: c.nombre, peso: c.peso, manual: c.tipo === "MANUAL",
                puntajes: ofertas.map((o) => puntaje(o.id, c.id)),
              }))}
            />
            <p className="mt-3 text-xs text-slate-500">
              En verde, el mejor valor de cada fila. Precio y plazo se puntúan solos (la mejor oferta obtiene 10). El puntaje ayuda a decidir, pero no reemplaza la validación técnica del área ni la decisión de adjudicación.
            </p>
          </Tarjeta>

          <div className="grid gap-6 lg:grid-cols-2">
            <Tarjeta titulo="Criterios y pesos">
              <Pesos
                solicitudId={id}
                editable={editable}
                criterios={criterios.map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, peso: c.peso }))}
              />
              {!datos.conPesosPropios && <p className="mt-2 text-xs text-slate-500">Se usan los pesos por defecto definidos por la Jefatura.</p>}
              {tieneAlguno(sesion, ["JEFATURA"]) && (
                <p className="mt-2 text-xs"><Link href="/compras/criterios" className="text-blue-700 hover:underline">Administrar criterios</Link></p>
              )}
            </Tarjeta>

            <Tarjeta titulo="Adjudicación">
              <div className="space-y-3">
                {ofertas.filter((o) => o.adjudicada).map((o) => (
                  <div key={o.id} className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{o.proveedor}</span>
                      <Etiqueta color="azul">Adjudicada</Etiqueta>
                    </div>
                    <p className="mt-1 text-slate-700">{o.justificacion}</p>
                    {o.posicion_adjudicacion != null && <p className="mt-1 text-xs text-slate-500">Al adjudicar estaba en el puesto {o.posicion_adjudicacion} del ranking.</p>}
                    {gestiona && <RetirarAdjudicacion id={o.id} solicitudId={id} />}
                    {gestiona && (
                      <Link href={`/ordenes/nueva?solicitud=${id}`} className="mt-2 inline-flex text-sm font-medium text-blue-800 hover:underline">Crear orden de compra →</Link>
                    )}
                  </div>
                ))}
                {gestiona && ofertas.filter((o) => !o.adjudicada && o.validacion === "CUMPLE").map((o) => (
                  <Adjudicar key={o.id} id={o.id} solicitudId={id} proveedor={o.proveedor} esPrimera={o.posicion === 1} />
                ))}
                {!hayAdjudicada && !(gestiona && ofertas.some((o) => o.validacion === "CUMPLE")) && (
                  <p className="text-sm text-slate-500">
                    {gestiona ? "Cuando el área valide alguna oferta como “Cumple”, podrá adjudicarla aquí." : "Aún no hay oferta adjudicada."}
                  </p>
                )}
              </div>
            </Tarjeta>
          </div>
        </div>
      )}
    </>
  );
}

function Indicador({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{titulo}</p>
      <p className="mt-1 truncate text-xl font-semibold text-slate-900" title={valor}>{valor}</p>
      {detalle && <p className="mt-1 text-xs text-slate-500">{detalle}</p>}
    </div>
  );
}
