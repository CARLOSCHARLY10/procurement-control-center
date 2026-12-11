import type { Metadata } from "next";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Campo, Celda, Entrada, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { BotonEstado } from "@/components/BotonEstado";
import { cambiarEstadoCatalogo, guardarCatalogo } from "../acciones-catalogos";

export const metadata: Metadata = { title: "Áreas" };

export default async function PaginaAreas() {
  const sesion = await exigirSesion();
  const esAdmin = tieneAlguno(sesion, ["ADMIN"]);
  const supabase = await crearClienteServidor();
  const { data: areas } = await supabase
    .from("areas")
    .select("id, codigo, nombre, gerencia_responsable, activo")
    .order("activo", { ascending: false })
    .order("nombre");

  const guardar = guardarCatalogo.bind(null, "areas");
  const cambiarEstado = cambiarEstadoCatalogo.bind(null, "areas");

  return (
    <>
      <Encabezado titulo="Áreas" descripcion="Áreas de la organización que originan requerimientos de compra." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Tabla columnas={esAdmin ? ["Código", "Nombre", "Gerencia responsable", "Estado", ""] : ["Código", "Nombre", "Gerencia responsable", "Estado"]} vacio={!areas?.length}>
            {areas?.map((a) => (
              <tr key={a.id}>
                <Celda className="font-mono text-xs">{a.codigo}</Celda>
                <Celda>
                  {esAdmin ? (
                    <details>
                      <summary className="cursor-pointer text-blue-800">{a.nombre}</summary>
                      <div className="mt-3 w-72">
                        <FormularioCatalogo accion={guardar}>
                          <input type="hidden" name="id" value={a.id} />
                          <Campo etiqueta="Código"><Entrada name="codigo" defaultValue={a.codigo} required /></Campo>
                          <Campo etiqueta="Nombre"><Entrada name="nombre" defaultValue={a.nombre} required /></Campo>
                          <Campo etiqueta="Gerencia responsable"><Entrada name="gerencia_responsable" defaultValue={a.gerencia_responsable ?? ""} /></Campo>
                        </FormularioCatalogo>
                      </div>
                    </details>
                  ) : a.nombre}
                </Celda>
                <Celda>{a.gerencia_responsable ?? "—"}</Celda>
                <Celda>{a.activo ? <Etiqueta color="verde">Activa</Etiqueta> : <Etiqueta>Inactiva</Etiqueta>}</Celda>
                {esAdmin && <Celda><BotonEstado id={a.id} activo={a.activo} accion={cambiarEstado} /></Celda>}
              </tr>
            ))}
          </Tabla>
        </div>
        {esAdmin && (
          <Tarjeta titulo="Nueva área">
            <FormularioCatalogo accion={guardar} textoBoton="Crear área" limpiarAlGuardar>
              <Campo etiqueta="Código" ayuda="Ejemplo: FIN, OPS, RRHH"><Entrada name="codigo" required maxLength={20} /></Campo>
              <Campo etiqueta="Nombre"><Entrada name="nombre" required maxLength={120} /></Campo>
              <Campo etiqueta="Gerencia responsable"><Entrada name="gerencia_responsable" maxLength={120} /></Campo>
            </FormularioCatalogo>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
