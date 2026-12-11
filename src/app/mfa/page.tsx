import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PantallaAcceso } from "@/components/PantallaAcceso";
import { obtenerSesion } from "@/lib/auth";
import { FormularioMfa } from "./FormularioMfa";
import { cerrarSesion } from "@/app/login/acciones";

export const metadata: Metadata = { title: "Verificación en dos pasos" };

export default async function PaginaMfa() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  if (sesion.nivelMfa === "aal2") redirect("/");
  if (!sesion.tieneFactorMfa) redirect("/cuenta/seguridad?obligatorio=1");
  return (
    <PantallaAcceso titulo="Verificación en dos pasos">
      <FormularioMfa />
      <form action={cerrarSesion} className="mt-4 text-center">
        <button className="text-sm text-slate-600 hover:underline">Salir</button>
      </form>
    </PantallaAcceso>
  );
}
