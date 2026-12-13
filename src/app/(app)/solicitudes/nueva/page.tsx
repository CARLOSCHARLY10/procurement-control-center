import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Aviso } from "@/components/ui";
import { hoyEcuador } from "@/lib/solicitudes";
import { fechaHora } from "@/lib/fechas";
import { catalogosSolicitud } from "@/lib/ficha";
import { FormularioSolicitud } from "../FormularioSolicitud";
import { Asistente } from "../asistente/Asistente";
import { usuarioAsistente } from "../asistente/datos";

export const metadata: Metadata = { title: "Nueva solicitud" };

export default async function NuevaSolicitud({ searchParams }: PageProps<"/solicitudes/nueva">) {
  const sesion = await exigirRol(["SOLICITANTE", "JEFATURA", "APROBADOR"]);
  const { modo } = await searchParams;
  const formulario = modo === "formulario";
  const supabase = await crearClienteServidor();
  const [cat, usuario, { data: borradores }] = await Promise.all([
    catalogosSolicitud(supabase),
    usuarioAsistente(supabase, sesion),
    supabase.from("solicitudes").select("id, titulo, asistente_paso, actualizado_en")
      .eq("solicitante_id", sesion.usuarioId).eq("estado", "BORRADOR").eq("origen", "ASISTENTE").order("actualizado_en", { ascending: false }).limit(3),
  ]);
  const sinCatalogos = !cat.centros.length || !cat.categorias.length;

  return (
    <>
      <Encabezado
        titulo="Nueva solicitud de compra"
        descripcion={formulario
          ? "Formulario completo: para quienes ya conocen la ficha técnica. El código SOL se asigna al enviarla a aprobación."
          : "Te acompañamos paso a paso para que Compras entienda lo que necesitas. Puedes avanzar, retroceder y continuar después: el borrador se guarda solo."}
        acciones={
          <Link href={formulario ? "/solicitudes/nueva" : "/solicitudes/nueva?modo=formulario"} className="text-sm text-blue-700 hover:underline">
            {formulario ? "← Usar el asistente guiado" : "Usar el formulario completo"}
          </Link>
        }
      />
      {sinCatalogos ? (
        <Aviso>Aún no hay centros de costo o categorías activas. Pida al administrador que los configure.</Aviso>
      ) : formulario ? (
        <FormularioSolicitud {...cat} hoy={hoyEcuador()} />
      ) : (
        <>
          {!!borradores?.length && (
            <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
              <p className="font-medium text-amber-900">Tienes solicitudes sin terminar. ¿Quieres continuar donde lo dejaste?</p>
              <ul className="mt-2 space-y-1">
                {borradores.map((b) => (
                  <li key={b.id}>
                    <Link href={`/solicitudes/${b.id}/editar`} className="font-medium text-blue-800 hover:underline">{b.titulo}</Link>
                    <span className="text-xs text-slate-600"> · etapa {b.asistente_paso ?? 1} de 7 · guardado {fechaHora(b.actualizado_en)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Asistente {...cat} hoy={hoyEcuador()} usuario={usuario} adjuntosIniciales={0} />
        </>
      )}
    </>
  );
}
