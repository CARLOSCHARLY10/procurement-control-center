import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { hoyEcuador } from "@/lib/solicitudes";
import { FormularioSolicitud } from "../../FormularioSolicitud";

export const metadata: Metadata = { title: "Editar solicitud" };

export default async function EditarSolicitud({ params }: PageProps<"/solicitudes/[id]/editar">) {
  const sesion = await exigirSesion();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await crearClienteServidor();
  const [{ data: s }, { data: lineas }, { data: centros }, { data: categorias }] = await Promise.all([
    supabase.from("solicitudes").select("id, codigo, solicitante_id, estado, titulo, descripcion, centro_costo_id, categoria_id, fecha_requerida, prioridad").eq("id", id).maybeSingle(),
    supabase.from("solicitud_lineas").select("descripcion, cantidad, unidad, precio_estimado").eq("solicitud_id", id).order("orden"),
    supabase.from("centros_costo").select("id, codigo, nombre").eq("activo", true).order("codigo"),
    supabase.from("categorias_compra").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  if (!s) notFound();
  if (s.estado !== "BORRADOR" || s.solicitante_id !== sesion.usuarioId) redirect(`/solicitudes/${id}`);

  return (
    <>
      <Encabezado titulo={`Editar ${s.codigo ?? "borrador"}`} />
      <FormularioSolicitud
        fechaMinima={hoyEcuador()}
        centros={(centros ?? []).map((c) => ({ id: c.id, nombre: `${c.codigo} · ${c.nombre}` }))}
        categorias={categorias ?? []}
        inicial={{
          ...s,
          lineas: (lineas ?? []).map((l) => ({
            descripcion: l.descripcion, cantidad: String(l.cantidad), unidad: l.unidad, precio_estimado: String(l.precio_estimado),
          })),
        }}
      />
    </>
  );
}
