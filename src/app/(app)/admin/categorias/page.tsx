import type { Metadata } from "next";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Campo, Celda, Entrada, Etiqueta, Selector, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { BotonEstado } from "@/components/BotonEstado";
import { cambiarEstadoCatalogo, guardarCatalogo } from "../acciones-catalogos";

export const metadata: Metadata = { title: "Categorías de compra" };

type Categoria = {
  id: string; nombre: string; descripcion: string | null; dias_atencion: number | null; guia_ficha: string | null; tipo_compra_defecto: string | null; activo: boolean;
  comprador_defecto_id: string | null; comprador: { nombre_completo: string } | null;
};

export default async function PaginaCategorias() {
  const sesion = await exigirSesion();
  const esAdmin = tieneAlguno(sesion, ["ADMIN"]);
  const supabase = await crearClienteServidor();
  const [{ data }, { data: compradores }] = await Promise.all([
    supabase
      .from("categorias_compra")
      .select("id, nombre, descripcion, dias_atencion, guia_ficha, tipo_compra_defecto, activo, comprador_defecto_id, comprador:perfiles!categorias_compra_comprador_defecto_id_fkey(nombre_completo)")
      .order("activo", { ascending: false })
      .order("nombre"),
    // Usuarios activos con rol Analista de Compras (vista permitida al administrador por RLS)
    supabase.from("usuario_roles").select("usuario_id, perfiles!inner(nombre_completo, activo)").eq("rol", "COMPRADOR").eq("activo", true).eq("perfiles.activo", true),
  ]);
  const categorias = (data ?? []) as unknown as Categoria[];
  const listaCompradores = Array.from(
    new Map(((compradores ?? []) as unknown as { usuario_id: string; perfiles: { nombre_completo: string } }[]).map((c) => [c.usuario_id, c.perfiles.nombre_completo])),
  );
  const opciones = [<option key="" value="">Sin analista por defecto</option>, ...listaCompradores.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)];

  const guardar = guardarCatalogo.bind(null, "categorias_compra");
  const cambiarEstado = cambiarEstadoCatalogo.bind(null, "categorias_compra");

  return (
    <>
      <Encabezado titulo="Categorías de compra" descripcion="Clasifican los requerimientos y permiten proponer un analista de compras y un plazo de atención." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Tabla columnas={esAdmin ? ["Nombre", "Analista por defecto", "Tipo sugerido", "Días hábiles propios", "Estado", ""] : ["Nombre", "Analista por defecto", "Tipo sugerido", "Días hábiles propios", "Estado"]} vacio={!categorias.length}>
            {categorias.map((c) => (
              <tr key={c.id}>
                <Celda>
                  {esAdmin ? (
                    <details>
                      <summary className="cursor-pointer text-blue-800">{c.nombre}</summary>
                      <div className="mt-3 w-72">
                        <FormularioCatalogo accion={guardar}>
                          <input type="hidden" name="id" value={c.id} />
                          <Campo etiqueta="Nombre"><Entrada name="nombre" defaultValue={c.nombre} required /></Campo>
                          <Campo etiqueta="Descripción"><Entrada name="descripcion" defaultValue={c.descripcion ?? ""} /></Campo>
                          <Campo etiqueta="Analista por defecto"><Selector name="comprador_defecto_id" defaultValue={c.comprador_defecto_id ?? ""}>{opciones}</Selector></Campo>
                          <Campo etiqueta="Tipo de compra sugerido" ayuda="Se propone al solicitante; él puede cambiarlo. Define el plazo (recurrente o no recurrente)."><Selector name="tipo_compra_defecto" defaultValue={c.tipo_compra_defecto ?? ""}><option value="">Sin sugerencia</option><option value="RECURRENTE">Recurrente</option><option value="NO_RECURRENTE">No recurrente</option><option value="PROYECTO_INVERSION">Proyecto / inversión</option></Selector></Campo>
                          <Campo etiqueta="Días hábiles de compra" ayuda="Solo si esta categoría tarda más que el plazo estándar (p. ej. importaciones)."><Entrada name="dias_atencion" type="number" min={1} max={365} defaultValue={c.dias_atencion ?? ""} /></Campo>
                          <Campo etiqueta="Guía para la ficha técnica" ayuda="Qué debe detallar el solicitante en esta categoría."><Entrada name="guia_ficha" maxLength={1000} defaultValue={c.guia_ficha ?? ""} /></Campo>
                        </FormularioCatalogo>
                      </div>
                    </details>
                  ) : c.nombre}
                  {c.descripcion && <p className="text-xs text-slate-500">{c.descripcion}</p>}
                </Celda>
                <Celda>{c.comprador?.nombre_completo ?? "—"}</Celda>
                <Celda>{c.tipo_compra_defecto === "RECURRENTE" ? "Recurrente" : c.tipo_compra_defecto === "NO_RECURRENTE" ? "No recurrente" : c.tipo_compra_defecto === "PROYECTO_INVERSION" ? "Proyecto / inversión" : "—"}</Celda>
                <Celda>{c.dias_atencion ?? "—"}</Celda>
                <Celda>{c.activo ? <Etiqueta color="verde">Activa</Etiqueta> : <Etiqueta>Inactiva</Etiqueta>}</Celda>
                {esAdmin && <Celda><BotonEstado id={c.id} activo={c.activo} accion={cambiarEstado} /></Celda>}
              </tr>
            ))}
          </Tabla>
        </div>
        {esAdmin && (
          <Tarjeta titulo="Nueva categoría">
            <FormularioCatalogo accion={guardar} textoBoton="Crear categoría" limpiarAlGuardar>
              <Campo etiqueta="Nombre" ayuda="Ejemplo: Tecnología, Servicios generales"><Entrada name="nombre" required maxLength={120} /></Campo>
              <Campo etiqueta="Descripción"><Entrada name="descripcion" maxLength={500} /></Campo>
              <Campo etiqueta="Analista por defecto"><Selector name="comprador_defecto_id" defaultValue="">{opciones}</Selector></Campo>
              <Campo etiqueta="Tipo de compra sugerido" ayuda="Se propone al solicitante; él puede cambiarlo. Define el plazo (recurrente o no recurrente)."><Selector name="tipo_compra_defecto" defaultValue=""><option value="">Sin sugerencia</option><option value="RECURRENTE">Recurrente</option><option value="NO_RECURRENTE">No recurrente</option><option value="PROYECTO_INVERSION">Proyecto / inversión</option></Selector></Campo>
              <Campo etiqueta="Días hábiles de compra" ayuda="Solo si tarda más que el plazo estándar."><Entrada name="dias_atencion" type="number" min={1} max={365} /></Campo>
              <Campo etiqueta="Guía para la ficha técnica" ayuda="Ej.: Tecnología: procesador, memoria, almacenamiento, sistema operativo, garantía en sitio."><Entrada name="guia_ficha" maxLength={1000} /></Campo>
            </FormularioCatalogo>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
