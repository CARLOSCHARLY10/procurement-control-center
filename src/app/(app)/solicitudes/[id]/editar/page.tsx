import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { hoyEcuador } from "@/lib/solicitudes";
import { FormularioSolicitud, type DatosSolicitud } from "../../FormularioSolicitud";
import { CAMPOS_FICHA, catalogosSolicitud } from "@/lib/ficha";
import { Asistente } from "../../asistente/Asistente";
import { usuarioAsistente } from "../../asistente/datos";
import { estadoInicial, type EstadoAsistente } from "@/lib/asistente/motor";

export const metadata: Metadata = { title: "Editar solicitud" };

export default async function EditarSolicitud({ params }: PageProps<"/solicitudes/[id]/editar">) {
  const sesion = await exigirSesion();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await crearClienteServidor();
  const [{ data: s }, { data: lineas }, cat] = await Promise.all([
    supabase.from("solicitudes").select(`id, codigo, solicitante_id, estado, titulo, descripcion, centro_costo_id, categoria_id, fecha_requerida, prioridad, origen, asistente_paso, respuestas_asistente, ${CAMPOS_FICHA}`).eq("id", id).maybeSingle(),
    supabase.from("solicitud_lineas").select("descripcion, cantidad, unidad, precio_estimado").eq("solicitud_id", id).order("orden"),
    catalogosSolicitud(supabase),
  ]);
  if (!s) notFound();
  if (s.estado !== "BORRADOR" || s.solicitante_id !== sesion.usuarioId) redirect(`/solicitudes/${id}`);

  // Los borradores del asistente se continúan en el asistente; los creados antes con el formulario clásico
  // (o duplicados de ellos) se siguen editando en ese formulario para no perder su información.
  if (s.origen === "ASISTENTE") {
    const guardado = (s.respuestas_asistente as { estado?: Partial<EstadoAsistente> } | null)?.estado ?? {};
    const [usuario, { count }] = await Promise.all([
      usuarioAsistente(supabase, sesion),
      supabase.from("adjuntos").select("id", { count: "exact", head: true }).eq("entidad", "SOLICITUD").eq("registro_id", id).eq("activo", true),
    ]);
    return (
      <>
        <Encabezado titulo={`Continuar ${s.codigo ?? "borrador"}: ${s.titulo}`} descripcion="Retomas donde lo dejaste. El borrador se guarda en cada etapa." />
        <Asistente {...cat} hoy={hoyEcuador()} usuario={usuario} adjuntosIniciales={count ?? 0}
          inicial={{ ...estadoInicial(), ...guardado, id, paso: s.asistente_paso ?? guardado.paso ?? 1 }} />
      </>
    );
  }

  return (
    <>
      <Encabezado titulo={`Editar ${s.codigo ?? "borrador"}`} descripcion="Este borrador se creó con el formulario anterior. Las solicitudes nuevas se registran con el asistente guiado." />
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
