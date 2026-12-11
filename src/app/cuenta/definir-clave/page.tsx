"use client";
import { useActionState } from "react";
import { definirClave } from "./acciones";
import { PantallaAcceso } from "@/components/PantallaAcceso";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

export default function PaginaDefinirClave() {
  const [estado, accion] = useActionState(definirClave, null);
  return (
    <PantallaAcceso titulo="Defina su contraseña personal">
      <form action={accion} className="space-y-4">
        {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
        <Campo etiqueta="Nueva contraseña" ayuda="Mínimo 10 caracteres, con mayúscula, minúscula y número.">
          <Entrada name="password" type="password" autoComplete="new-password" required minLength={10} />
        </Campo>
        <Campo etiqueta="Repita la contraseña">
          <Entrada name="confirmacion" type="password" autoComplete="new-password" required minLength={10} />
        </Campo>
        <BotonEnvio className="w-full">Guardar contraseña</BotonEnvio>
      </form>
    </PantallaAcceso>
  );
}
