"use client";
import { useFormStatus } from "react-dom";
import { Boton } from "@/components/ui";
import type { ComponentProps } from "react";

export function BotonEnvio({ children, textoEnviando = "Guardando…", ...props }: ComponentProps<typeof Boton> & { textoEnviando?: string }) {
  const { pending } = useFormStatus();
  return (
    <Boton type="submit" disabled={pending || props.disabled} {...props}>
      {pending ? textoEnviando : children}
    </Boton>
  );
}
