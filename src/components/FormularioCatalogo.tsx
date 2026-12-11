"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Aviso } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";
import type { EstadoFormulario } from "@/lib/formulario";

/** Formulario genérico que llama a una acción de servidor y muestra el resultado. */
export function FormularioCatalogo({
  accion,
  children,
  textoBoton = "Guardar",
  limpiarAlGuardar = false,
}: {
  accion: (estado: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;
  children: ReactNode;
  textoBoton?: string;
  limpiarAlGuardar?: boolean;
}) {
  const [estado, ejecutar] = useActionState(accion, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && limpiarAlGuardar) ref.current?.reset();
  }, [estado, limpiarAlGuardar]);
  return (
    <form ref={ref} action={ejecutar} className="space-y-3">
      {estado?.mensaje && <Aviso tipo={estado.ok ? "exito" : "error"}>{estado.mensaje}</Aviso>}
      {children}
      <BotonEnvio>{textoBoton}</BotonEnvio>
    </form>
  );
}
