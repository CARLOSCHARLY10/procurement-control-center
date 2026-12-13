import type { Metadata } from "next";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { GUIA_PRIORIDAD, GUIA_TIPO_COMPRA, NOMBRE_PLAZO } from "@/lib/plazos";
import { Encabezado } from "@/components/Encabezado";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { cambiarCriterioPrioridad } from "./acciones";
import { NuevoCriterio, Plazos } from "./Formularios";

export const metadata: Metadata = { title: "Tipos y tiempos de compra" };

const ORDEN_PLAZO = ["RECURRENTE", "NO_RECURRENTE", "PROYECTO_INVERSION", "URGENTE"];
const GUIA_PLAZO: Record<string, string> = { ...GUIA_TIPO_COMPRA, URGENTE: "Solo con un criterio de urgencia, justificación y documento de respaldo. No espera el plazo propio de la categoría." };

export default async function PaginaPrioridades() {
  const sesion = await exigirSesion();
  const esJefatura = tieneAlguno(sesion, ["JEFATURA"]);
  const supabase = await crearClienteServidor();
  const [{ data: plazos }, { data: criterios }] = await Promise.all([
    supabase.from("plazos_compra").select("prioridad, dias_habiles, descripcion"),
    supabase.from("criterios_prioridad").select("id, prioridad, nombre, descripcion, activo").order("orden").order("nombre"),
  ]);
  const lista = (plazos ?? []).filter((p) => ORDEN_PLAZO.includes(p.prioridad)).sort((a, b) => ORDEN_PLAZO.indexOf(a.prioridad) - ORDEN_PLAZO.indexOf(b.prioridad));

  return (
    <>
      <Encabezado
        titulo="Tipos y tiempos de compra"
        descripcion="Cuánto toma comprar según el tipo de compra y cuándo una compra es urgente. La fecha requerida no puede ser anterior a estos plazos."
      />
      <div className="space-y-6">
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Tipos de compra</h2>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {lista.map((p) => (
              <Tarjeta key={p.prioridad}>
                <div className="flex items-baseline justify-between gap-2">
                  <Etiqueta color={p.prioridad === "URGENTE" ? "rojo" : p.prioridad === "RECURRENTE" ? "verde" : "azul"}>{NOMBRE_PLAZO[p.prioridad]}</Etiqueta>
                  <span className="text-2xl font-bold text-slate-900">{p.dias_habiles} <span className="text-sm font-normal text-slate-500">días hábiles</span></span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{GUIA_PLAZO[p.prioridad]}</p>
                {p.prioridad === "URGENTE" && p.descripcion && <p className="mt-2 text-xs text-slate-500">Proceso: {p.descripcion}</p>}
              </Tarjeta>
            ))}
          </div>
        </div>
        <Tarjeta titulo="Criterios para marcar una compra como Urgente">
          <p className="text-sm text-slate-700">{GUIA_PRIORIDAD.URGENTE}</p>
          <ul className="mt-3 space-y-1 text-sm">
            {(criterios ?? []).filter((c) => c.prioridad === "URGENTE").map((c) => (
              <li key={c.id} className={c.activo ? "" : "text-slate-400 line-through"}>
                • {c.nombre}
                {esJefatura && (
                  <form action={cambiarCriterioPrioridad} className="inline">
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="activo" value={String(!c.activo)} />
                    <button className="ml-2 text-xs text-blue-700 hover:underline">{c.activo ? "Desactivar" : "Activar"}</button>
                  </form>
                )}
                {c.descripcion && <span className="block pl-3 text-xs text-slate-500">{c.descripcion}</span>}
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta titulo="Reglas">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>El solicitante elige una sola opción: Recurrente, No recurrente o Urgente. La categoría puede sugerir si es recurrente o no.</li>
            <li>Urgente: el solicitante elige el criterio que aplica, justifica con hechos, explica qué pasa si no llega a tiempo y adjunta un documento de respaldo.</li>
            <li>La falta de planificación no convierte una compra en urgente.</li>
            <li>Los días son hábiles (lunes a viernes) y cubren cotizar, aprobar y emitir la OC. El tiempo de entrega del proveedor se suma después.</li>
            <li>Si la categoría tiene un plazo propio mayor (p. ej. importaciones), se usa ese, salvo en Urgente.</li>
          </ul>
        </Tarjeta>
        {esJefatura && (
          <>
            <Tarjeta titulo="Ajustar tiempos de compra"><Plazos plazos={lista} /></Tarjeta>
            <Tarjeta titulo="Agregar criterio de urgencia"><NuevoCriterio /></Tarjeta>
          </>
        )}
      </div>
    </>
  );
}
