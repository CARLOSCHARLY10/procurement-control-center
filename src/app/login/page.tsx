import type { Metadata } from "next";
import { PantallaAcceso } from "@/components/PantallaAcceso";
import { Aviso } from "@/components/ui";
import { FormularioLogin } from "./FormularioLogin";
import { ProcesarEnlace } from "./ProcesarEnlace";
import { InstalarApp } from "@/components/InstalarApp";

export const metadata: Metadata = { title: "Ingresar" };

const MENSAJES: Record<string, string> = {
  inactivo: "Su usuario está desactivado. Contacte al administrador.",
  enlace: "El enlace no es válido o ya expiró. Solicite uno nuevo.",
  clave: "Contraseña actualizada. Ingrese con su nueva contraseña.",
};

export default async function PaginaLogin({ searchParams }: PageProps<"/login">) {
  const { next, error, ok } = await searchParams;
  const msj = typeof error === "string" ? MENSAJES[error] : undefined;
  const ok_ = typeof ok === "string" ? MENSAJES[ok] : undefined;
  return (
    <PantallaAcceso titulo="Ingrese con su usuario personal">
      <div className="space-y-4">
        <ProcesarEnlace />
        {msj && <Aviso tipo="error">{msj}</Aviso>}
        {ok_ && <Aviso tipo="exito">{ok_}</Aviso>}
        <FormularioLogin next={typeof next === "string" ? next : undefined} />
        <InstalarApp />
      </div>
    </PantallaAcceso>
  );
}
