import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Boton, Celda, Entrada, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { CamposProveedor } from "./CamposProveedor";
import { guardarProveedor } from "./acciones";

export const metadata: Metadata = { title: "Proveedores" };

export default async function PaginaProveedores({ searchParams }: PageProps<"/proveedores">) {
  const sesion = await exigirRol(["COMPRADOR", "JEFATURA", "AUDITOR"]);
  const puedeEditar = tieneAlguno(sesion, ["COMPRADOR", "JEFATURA"]);
  const { q } = await searchParams;
  const busqueda = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("proveedores")
    .select("id, identificacion, razon_social, nombre_comercial, contacto, email, telefono, ciudad, activo")
    .order("activo", { ascending: false })
    .order("razon_social")
    .limit(200);
  if (busqueda) {
    const patron = `%${busqueda.replace(/[%_,()]/g, " ")}%`;
    consulta = consulta.or(`razon_social.ilike.${patron},nombre_comercial.ilike.${patron},identificacion.ilike.${patron}`);
  }
  const { data: proveedores } = await consulta;

  return (
    <>
      <Encabezado titulo="Proveedores" descripcion="Registro de proveedores para cotizaciones y órdenes de compra." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <form className="flex gap-2">
            <Entrada name="q" defaultValue={busqueda} placeholder="Buscar por nombre o RUC" aria-label="Buscar proveedor" />
            <Boton variante="secundario">Buscar</Boton>
          </form>
          <Tabla columnas={["Proveedor", "Identificación", "Contacto", "Estado"]} vacio={!proveedores?.length}>
            {proveedores?.map((p) => (
              <tr key={p.id}>
                <Celda>
                  <Link href={`/proveedores/${p.id}`} className="font-medium text-blue-800 hover:underline">{p.razon_social}</Link>
                  {p.nombre_comercial && <p className="text-xs text-slate-500">{p.nombre_comercial}</p>}
                </Celda>
                <Celda className="font-mono text-xs">{p.identificacion}</Celda>
                <Celda>
                  {p.contacto ?? "—"}
                  <p className="text-xs text-slate-500">{[p.email, p.telefono, p.ciudad].filter(Boolean).join(" · ")}</p>
                </Celda>
                <Celda>{p.activo ? <Etiqueta color="verde">Activo</Etiqueta> : <Etiqueta>Inactivo</Etiqueta>}</Celda>
              </tr>
            ))}
          </Tabla>
        </div>
        {puedeEditar && (
          <Tarjeta titulo="Nuevo proveedor">
            <FormularioCatalogo accion={guardarProveedor} textoBoton="Crear proveedor">
              <CamposProveedor />
            </FormularioCatalogo>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
