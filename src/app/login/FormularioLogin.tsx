"use client";
import { useActionState } from "react";
import Link from "next/link";
import { iniciarSesion } from "./acciones";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

export function FormularioLogin({ next }: { next?: string }) {
  const [estado, accion] = useActionState(iniciarSesion, null);
  return (
    <form action={accion} className="space-y-4">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Campo etiqueta="Correo corporativo">
        <Entrada name="email" type="email" autoComplete="username" required />
      </Campo>
      <Campo etiqueta="Contraseña">
        <Entrada name="password" type="password" autoComplete="current-password" required />
      </Campo>
      <BotonEnvio className="w-full" textoEnviando="Ingresando…">Ingresar</BotonEnvio>
      <p className="text-center text-sm">
        <Link href="/recuperar" className="text-blue-700 hover:underline">¿Olvidó su contraseña?</Link>
      </p>
      <p className="border-t border-slate-200 pt-4 text-center text-sm text-slate-600">
        ¿Necesita pedir una compra y no tiene usuario? <Link href="/registro" className="font-medium text-blue-700 hover:underline">Crear cuenta</Link>
      </p>
    </form>
  );
}
