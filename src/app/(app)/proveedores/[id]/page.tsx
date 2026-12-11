import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero } from "@/lib/solicitudes";
import { ESTADOS_OC, TIPOS_IDENTIFICACION, type EstadoOC, type TipoIdentificacion } from "@/lib/compras";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Celda, Etiqueta, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { BotonEstado } from "@/components/BotonEstado";
import { CamposProveedor, type DatosProveedor } from "../CamposProveedor";
import { cambiarEstadoProveedor, guardarProveedor } from "../acciones";

export const metadata: Metadata = { title: "Proveedor" };

export default async function FichaProveedor({ params, searchParams }: PageProps<"/proveedores/[id]">) {
  const sesion = await exigirRol(["COMPRADOR", "JEFATURA", "AUDITOR"]);
  const puedeEditar = tieneAlguno(sesion, ["COMPRADOR", "JEFATURA"]);
  const { id } = await params;
  const { creado } = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await crearClienteServidor();
  const [{ data: p }, { data: ordenes }] = await Promise.all([
    supabase.from("proveedores").select("*").eq("id", id).maybeSingle(),
    supabase.from("ordenes_compra").select("id, codigo, estado, monto_total, moneda, creado_en").eq("proveedor_id", id).order("creado_en", { ascending: false }).limit(50),
  ]);
  if (!p) notFound();

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/proveedores" className="text-blue-700 hover:underline">← Proveedores</Link></p>
      <Encabezado
        titulo={p.razon_social}
        descripcion={`${TIPOS_IDENTIFICACION[p.tipo_identificacion as TipoIdentificacion]} · ${p.identificacion}`}
        acciones={
          <div className="flex items-center gap-3">
            {p.activo ? <Etiqueta color="verde">Activo</Etiqueta> : <Etiqueta>Inactivo</Etiqueta>}
            {puedeEditar && <BotonEstado id={p.id} activo={p.activo} accion={cambiarEstadoProveedor} />}
          </div>
        }
      />
      {creado && <div className="mb-4"><Aviso tipo="exito">Proveedor creado.</Aviso></div>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Tarjeta titulo={puedeEditar ? "Datos del proveedor" : "Datos"}>
            {puedeEditar ? (
              <FormularioCatalogo accion={guardarProveedor} textoBoton="Guardar cambios">
                <input type="hidden" name="id" value={p.id} />
                <CamposProveedor p={p as DatosProveedor} />
              </FormularioCatalogo>
            ) : (
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[["Nombre comercial", p.nombre_comercial], ["Contacto", p.contacto], ["Correo", p.email], ["Teléfono", p.telefono], ["Ciudad", p.ciudad], ["Dirección", p.direccion], ["Observaciones", p.observaciones]].map(([k, v]) => (
                  <div key={k}><dt className="text-slate-500">{k}</dt><dd>{v || "—"}</dd></div>
                ))}
              </dl>
            )}
          </Tarjeta>
        </div>
        <Tarjeta titulo="Órdenes de compra">
          <Tabla columnas={["OC", "Monto", "Estado"]} vacio={!ordenes?.length}>
            {ordenes?.map((o) => (
              <tr key={o.id}>
                <Celda className="font-mono text-xs"><Link href={`/ordenes/${o.id}`} className="text-blue-800 hover:underline">{o.codigo ?? "Borrador"}</Link></Celda>
                <Celda>{dinero(o.monto_total, o.moneda)}</Celda>
                <Celda><Etiqueta color={ESTADOS_OC[o.estado as EstadoOC].color}>{ESTADOS_OC[o.estado as EstadoOC].etiqueta}</Etiqueta></Celda>
              </tr>
            ))}
          </Tabla>
        </Tarjeta>
      </div>
    </>
  );
}
