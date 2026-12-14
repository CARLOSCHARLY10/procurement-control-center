"use client";
import { startTransition, useActionState } from "react";
import Link from "next/link";
import { registrarse } from "./acciones";
import { PantallaAcceso } from "@/components/PantallaAcceso";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

export default function PaginaRegistro() {
  const [estado, accion] = useActionState(registrarse, null);
  return (
    <PantallaAcceso titulo="Crear cuenta de solicitante">
      {estado?.ok ? (
        <Aviso tipo="exito">{estado.mensaje}</Aviso>
      ) : (
        // Se envía sin reiniciar el formulario: si hay un error, el nombre y el correo no se pierden
        <form className="space-y-4" onSubmit={(ev) => { ev.preventDefault(); const datos = new FormData(ev.currentTarget); startTransition(() => accion(datos)); }}>
          <p className="text-sm text-slate-600">Cualquier colaborador puede registrarse para pedir compras. Si necesita aprobar o gestionar compras, el administrador le asignará ese rol.</p>
          {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
          <Campo etiqueta="Nombre y apellido">
            <Entrada name="nombre_completo" autoComplete="name" required minLength={2} maxLength={120} />
          </Campo>
          <Campo etiqueta="Correo corporativo">
            <Entrada name="email" type="email" autoComplete="username" required />
          </Campo>
          <Campo etiqueta="Contraseña" ayuda="Mínimo 10 caracteres, con mayúscula, minúscula y número.">
            <Entrada name="password" type="password" autoComplete="new-password" required minLength={10} />
          </Campo>
          <Campo etiqueta="Repita la contraseña">
            <Entrada name="confirmacion" type="password" autoComplete="new-password" required minLength={10} />
          </Campo>
          <BotonEnvio className="w-full" textoEnviando="Creando cuenta…">Crear cuenta</BotonEnvio>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        ¿Ya tiene cuenta? <Link href="/login" className="text-blue-700 hover:underline">Ingresar</Link>
      </p>
    </PantallaAcceso>
  );
}
