import type { Metadata } from "next";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Campo, Celda, Entrada, Etiqueta, Selector, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { BotonEstado } from "@/components/BotonEstado";
import { cambiarEstadoCatalogo, guardarCatalogo } from "../acciones-catalogos";

export const metadata: Metadata = { title: "Centros de costo" };

export default async function PaginaCentrosCosto() {
  const sesion = await exigirSesion();
  const esAdmin = tieneAlguno(sesion, ["ADMIN"]);
  const supabase = await crearClienteServidor();
  const [{ data: centros }, { data: areas }] = await Promise.all([
    supabase.from("centros_costo").select("id, codigo, nombre, activo, area_id, areas(nombre)").order("activo", { ascending: false }).order("codigo"),
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
  ]);

  const guardar = guardarCatalogo.bind(null, "centros_costo");
  const cambiarEstado = cambiarEstadoCatalogo.bind(null, "centros_costo");
  const opcionesArea = (areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>);

  return (
    <>
      <Encabezado titulo="Centros de costo" descripcion="Cada centro de costo pertenece a un área." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Tabla columnas={esAdmin ? ["Código", "Nombre", "Área", "Estado", ""] : ["Código", "Nombre", "Área", "Estado"]} vacio={!centros?.length}>
            {centros?.map((c) => (
              <tr key={c.id}>
                <Celda className="font-mono text-xs">{c.codigo}</Celda>
                <Celda>
                  {esAdmin ? (
                    <details>
                      <summary className="cursor-pointer text-blue-800">{c.nombre}</summary>
                      <div className="mt-3 w-72">
                        <FormularioCatalogo accion={guardar}>
                          <input type="hidden" name="id" value={c.id} />
                          <Campo etiqueta="Código"><Entrada name="codigo" defaultValue={c.codigo} required /></Campo>
                          <Campo etiqueta="Nombre"><Entrada name="nombre" defaultValue={c.nombre} required /></Campo>
                          <Campo etiqueta="Área"><Selector name="area_id" defaultValue={c.area_id} required>{opcionesArea}</Selector></Campo>
                        </FormularioCatalogo>
                      </div>
                    </details>
                  ) : c.nombre}
                </Celda>
                <Celda>{(c.areas as unknown as { nombre: string } | null)?.nombre ?? "—"}</Celda>
                <Celda>{c.activo ? <Etiqueta color="verde">Activo</Etiqueta> : <Etiqueta>Inactivo</Etiqueta>}</Celda>
                {esAdmin && <Celda><BotonEstado id={c.id} activo={c.activo} accion={cambiarEstado} /></Celda>}
              </tr>
            ))}
          </Tabla>
        </div>
        {esAdmin && (
          <Tarjeta titulo="Nuevo centro de costo">
            {areas?.length ? (
              <FormularioCatalogo accion={guardar} textoBoton="Crear centro de costo" limpiarAlGuardar>
                <Campo etiqueta="Código"><Entrada name="codigo" required maxLength={30} /></Campo>
                <Campo etiqueta="Nombre"><Entrada name="nombre" required maxLength={120} /></Campo>
                <Campo etiqueta="Área">
                  <Selector name="area_id" required defaultValue=""><option value="" disabled>Seleccione…</option>{opcionesArea}</Selector>
                </Campo>
              </FormularioCatalogo>
            ) : <p className="text-sm text-slate-600">Primero cree al menos un área.</p>}
          </Tarjeta>
        )}
      </div>
    </>
  );
}
