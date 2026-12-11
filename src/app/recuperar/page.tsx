"use client";
import { useActionState } from "react";
import Link from "next/link";
import { solicitarRecuperacion } from "./acciones";
import { PantallaAcceso } from "@/components/PantallaAcceso";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

export default function PaginaRecuperar() {
  const [estado, accion] = useActionState(solicitarRecuperacion, null);
  return (
    <PantallaAcceso titulo="Recuperar el acceso">
      {estado?.ok ? (
        <Aviso tipo="exito">{estado.mensaje}</Aviso>
      ) : (
        <form action={accion} className="space-y-4">
          {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
          <Campo etiqueta="Correo corporativo">
            <Entrada name="email" type="email" autoComplete="username" required />
          </Campo>
          <BotonEnvio className="w-full" textoEnviando="Enviando…">Enviar enlace</BotonEnvio>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/login" className="text-blue-700 hover:underline">Volver a ingresar</Link>
      </p>
    </PantallaAcceso>
  );
}
