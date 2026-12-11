"use client";
import { useActionState } from "react";
import { verificarMfa } from "./acciones";
import { Aviso, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

export function FormularioMfa() {
  const [estado, accion] = useActionState(verificarMfa, null);
  return (
    <form action={accion} className="space-y-4">
      {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <Campo etiqueta="Código de 6 dígitos de su app autenticadora">
        <Entrada name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus />
      </Campo>
      <BotonEnvio className="w-full" textoEnviando="Verificando…">Verificar</BotonEnvio>
    </form>
  );
}
