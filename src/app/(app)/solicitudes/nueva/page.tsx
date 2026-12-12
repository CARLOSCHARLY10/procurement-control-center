import type { Metadata } from "next";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Aviso } from "@/components/ui";
import { hoyEcuador } from "@/lib/solicitudes";
import { catalogosSolicitud } from "@/lib/ficha";
import { FormularioSolicitud } from "../FormularioSolicitud";

export const metadata: Metadata = { title: "Nueva solicitud" };

export default async function NuevaSolicitud() {
  await exigirRol(["SOLICITANTE", "JEFATURA", "APROBADOR"]);
  const supabase = await crearClienteServidor();
  const cat = await catalogosSolicitud(supabase);

  return (
    <>
      <Encabezado titulo="Nueva solicitud de compra" descripcion="Complete la ficha técnica para que Compras pueda cotizar sin volver a preguntarle. El código SOL se asigna al enviarla a aprobación." />
      {!cat.centros.length || !cat.categorias.length ? (
        <Aviso>Aún no hay centros de costo o categorías activas. Pida al administrador que los configure.</Aviso>
      ) : (
        <FormularioSolicitud {...cat} hoy={hoyEcuador()} />
      )}
    </>
  );
}
