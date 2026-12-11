import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obtenerSesion, requiereMfa } from "@/lib/auth";
import { Aviso, Tarjeta } from "@/components/ui";
import { PantallaAcceso } from "@/components/PantallaAcceso";
import { InscripcionMfa } from "./InscripcionMfa";

export const metadata: Metadata = { title: "Mi seguridad" };

export default async function PaginaSeguridad({ searchParams }: PageProps<"/cuenta/seguridad">) {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const { obligatorio, activado } = await searchParams;
  // Si ya tiene factor pero la sesión no está verificada, primero debe verificar
  if (sesion.tieneFactorMfa && sesion.nivelMfa !== "aal2") redirect("/mfa");

  return (
    <PantallaAcceso titulo="Verificación en dos pasos (MFA)">
      <div className="space-y-4">
        {obligatorio && requiereMfa(sesion) && !sesion.tieneFactorMfa && (
          <Aviso tipo="info">Su perfil requiere verificación en dos pasos. Actívela para continuar.</Aviso>
        )}
        {activado && <Aviso tipo="exito">Verificación en dos pasos activada correctamente.</Aviso>}
        {sesion.tieneFactorMfa ? (
          <Tarjeta>
            <p className="text-sm text-slate-700">La verificación en dos pasos está <strong>activa</strong> en su cuenta.</p>
          </Tarjeta>
        ) : (
          <InscripcionMfa />
        )}
        <p className="text-center text-sm">
          <Link href="/" className="text-blue-700 hover:underline">Volver al inicio</Link>
        </p>
      </div>
    </PantallaAcceso>
  );
}
