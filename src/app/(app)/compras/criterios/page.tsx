import type { Metadata } from "next";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { TIPOS_CRITERIO, type TipoCriterio } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { FormCriterio } from "../comparativo/Formularios";

export const metadata: Metadata = { title: "Criterios de evaluación" };

type Criterio = { id: string; nombre: string; descripcion: string | null; tipo: TipoCriterio; peso_defecto: number; orden: number; activo: boolean };

export default async function PaginaCriterios() {
  const sesion = await exigirRol(["JEFATURA", "COMPRADOR", "AUDITOR"]);
  const esJefatura = tieneAlguno(sesion, ["JEFATURA"]);
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("criterios_evaluacion").select("id, nombre, descripcion, tipo, peso_defecto, orden, activo").order("orden").order("nombre");
  const criterios = (data ?? []) as Criterio[];
  const suma = criterios.filter((c) => c.activo).reduce((t, c) => t + c.peso_defecto, 0);

  return (
    <>
      <Encabezado
        titulo="Criterios de evaluación de ofertas"
        descripcion="Pesos por defecto del cuadro comparativo. En cada solicitud, el comprador puede ajustarlos antes de adjudicar."
      />
      <div className="space-y-6">
        <Tarjeta titulo="Criterios">
          <Tabla columnas={["Orden", "Criterio", "Tipo", "Peso por defecto", "Estado"]} vacio={!criterios.length}>
            {criterios.map((c) => (
              <tr key={c.id}>
                <Celda>{c.orden}</Celda>
                <Celda><span className="font-medium">{c.nombre}</span>{c.descripcion && <span className="block text-xs text-slate-500">{c.descripcion}</span>}</Celda>
                <Celda>{TIPOS_CRITERIO[c.tipo]}</Celda>
                <Celda>{c.peso_defecto} %</Celda>
                <Celda><Etiqueta color={c.activo ? "verde" : "gris"}>{c.activo ? "Activo" : "Inactivo"}</Etiqueta></Celda>
              </tr>
            ))}
          </Tabla>
          <p className={`mt-3 text-sm ${suma === 100 ? "text-emerald-700" : "text-red-700"}`}>
            Suma de pesos activos: {suma} %{suma !== 100 && " (debe sumar 100 para que los cuadros nuevos queden bien ponderados)"}
          </p>
        </Tarjeta>
        {esJefatura && (
          <>
            <Tarjeta titulo="Nuevo criterio (puntaje manual 0-10)"><FormCriterio /></Tarjeta>
            <Tarjeta titulo="Editar criterios">
              <div className="space-y-4">
                {criterios.map((c) => (
                  <details key={c.id} className="rounded-lg border border-slate-200 p-3">
                    <summary className="cursor-pointer text-sm font-medium">{c.nombre}</summary>
                    <div className="mt-3"><FormCriterio criterio={c} /></div>
                  </details>
                ))}
              </div>
            </Tarjeta>
          </>
        )}
      </div>
    </>
  );
}
