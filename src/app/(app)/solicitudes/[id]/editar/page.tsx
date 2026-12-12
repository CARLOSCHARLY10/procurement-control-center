import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { hoyEcuador } from "@/lib/solicitudes";
import { FormularioSolicitud, type DatosSolicitud } from "../../FormularioSolicitud";
import { CAMPOS_FICHA, catalogosSolicitud } from "@/lib/ficha";

export const metadata: Metadata = { title: "Editar solicitud" };

export default async function EditarSolicitud({ params }: PageProps<"/solicitudes/[id]/editar">) {
  const sesion = await exigirSesion();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await crearClienteServidor();
  const [{ data: s }, { data: lineas }, cat] = await Promise.all([
    supabase.from("solicitudes").select(`id, codigo, solicitante_id, estado, titulo, descripcion, centro_costo_id, categoria_id, fecha_requerida, prioridad, ${CAMPOS_FICHA}`).eq("id", id).maybeSingle(),
    supabase.from("solicitud_lineas").select("descripcion, cantidad, unidad, precio_estimado").eq("solicitud_id", id).order("orden"),
    catalogosSolicitud(supabase),
  ]);
  if (!s) notFound();
  if (s.estado !== "BORRADOR" || s.solicitante_id !== sesion.usuarioId) redirect(`/solicitudes/${id}`);

  return (
    <>
      <Encabezado titulo={`Editar ${s.codigo ?? "borrador"}`} />
      <FormularioSolicitud
        {...cat}
        hoy={hoyEcuador()}
        inicial={{
          ...(s as unknown as Omit<DatosSolicitud, "lineas">),
          lineas: (lineas ?? []).map((l) => ({
            descripcion: l.descripcion, cantidad: String(l.cantidad), unidad: l.unidad, precio_estimado: String(l.precio_estimado),
          })),
        }}
      />
    </>
  );
}
