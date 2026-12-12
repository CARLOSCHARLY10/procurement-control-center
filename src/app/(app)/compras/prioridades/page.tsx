import type { Metadata } from "next";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { PRIORIDADES } from "@/lib/solicitudes";
import { GUIA_PRIORIDAD } from "@/lib/plazos";
import { Encabezado } from "@/components/Encabezado";
import { Etiqueta, Tarjeta } from "@/components/ui";
import { cambiarCriterioPrioridad } from "./acciones";
import { NuevoCriterio, Plazos } from "./Formularios";

export const metadata: Metadata = { title: "Prioridades y tiempos de compra" };

const ORDEN = ["URGENTE", "ALTA", "MEDIA", "BAJA"];

export default async function PaginaPrioridades() {
  const sesion = await exigirSesion();
  const esJefatura = tieneAlguno(sesion, ["JEFATURA"]);
  const supabase = await crearClienteServidor();
  const [{ data: plazos }, { data: criterios }] = await Promise.all([
    supabase.from("plazos_compra").select("prioridad, dias_habiles, descripcion"),
    supabase.from("criterios_prioridad").select("id, prioridad, nombre, descripcion, activo").order("orden").order("nombre"),
  ]);
  const lista = (plazos ?? []).sort((a, b) => ORDEN.indexOf(a.prioridad) - ORDEN.indexOf(b.prioridad));

  return (
    <>
      <Encabezado
        titulo="Prioridades y tiempos de compra"
        descripcion="Cómo se clasifica cada solicitud y cuánto toma comprar bien. La fecha requerida no puede ser anterior a estos plazos."
      />
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {lista.map((p) => (
            <Tarjeta key={p.prioridad}>
              <div className="flex items-baseline justify-between">
                <Etiqueta color={p.prioridad === "URGENTE" ? "rojo" : p.prioridad === "ALTA" ? "azul" : "gris"}>{PRIORIDADES[p.prioridad as keyof typeof PRIORIDADES]}</Etiqueta>
                <span className="text-2xl font-bold text-slate-900">{p.dias_habiles} <span className="text-sm font-normal text-slate-500">días hábiles</span></span>
              </div>
              <p className="mt-2 text-sm text-slate-700">{GUIA_PRIORIDAD[p.prioridad]}</p>
              {p.descripcion && <p className="mt-2 text-xs text-slate-500">Proceso: {p.descripcion}</p>}
              <ul className="mt-3 space-y-1 text-sm">
                {(criterios ?? []).filter((c) => c.prioridad === p.prioridad).map((c) => (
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
          ))}
        </div>
        <Tarjeta titulo="Reglas">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Prioridad Alta o Urgente: el solicitante elige el criterio que aplica, justifica con hechos y explica qué pasa si no llega a tiempo. Urgente exige además un documento de respaldo.</li>
            <li>La falta de planificación no convierte una compra en urgente.</li>
            <li>Los días son hábiles (lunes a viernes) y cubren cotizar, aprobar y emitir la OC. El tiempo de entrega del proveedor se suma después.</li>
            <li>En prioridad Media y Baja, si la categoría tiene un plazo propio mayor (p. ej. importaciones), se usa ese.</li>
          </ul>
        </Tarjeta>
        {esJefatura && (
          <>
            <Tarjeta titulo="Ajustar tiempos de compra"><Plazos plazos={lista} /></Tarjeta>
            <Tarjeta titulo="Agregar criterio de prioridad"><NuevoCriterio /></Tarjeta>
          </>
        )}
      </div>
    </>
  );
}
