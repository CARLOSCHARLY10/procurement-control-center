import type { Metadata } from "next";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado } from "@/components/Encabezado";
import { Aviso } from "@/components/ui";
import { hoyEcuador } from "@/lib/solicitudes";
import { FormularioSolicitud } from "../FormularioSolicitud";

export const metadata: Metadata = { title: "Nueva solicitud" };

export default async function NuevaSolicitud() {
  await exigirRol(["SOLICITANTE", "JEFATURA", "APROBADOR"]);
  const supabase = await crearClienteServidor();
  const [{ data: centros }, { data: categorias }] = await Promise.all([
    supabase.from("centros_costo").select("id, codigo, nombre, areas(nombre)").eq("activo", true).order("codigo"),
    supabase.from("categorias_compra").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  const opcionesCentros = (centros ?? []).map((c) => ({
    id: c.id,
    nombre: `${c.codigo} · ${c.nombre} (${(c.areas as unknown as { nombre: string } | null)?.nombre ?? ""})`,
  }));

  return (
    <>
      <Encabezado titulo="Nueva solicitud de compra" descripcion="El código SOL se asigna al enviarla a aprobación." />
      {!opcionesCentros.length || !categorias?.length ? (
        <Aviso>Aún no hay centros de costo o categorías activas. Pida al administrador que los configure.</Aviso>
      ) : (
        <FormularioSolicitud centros={opcionesCentros} categorias={categorias ?? []} fechaMinima={hoyEcuador()} />
      )}
    </>
  );
}
