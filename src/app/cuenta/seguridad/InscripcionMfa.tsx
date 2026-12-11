"use client";
import { useActionState, useState, useTransition } from "react";
import { confirmarInscripcion, iniciarInscripcion, type EstadoInscripcion } from "./acciones";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import { BotonEnvio } from "@/components/BotonEnvio";

export function InscripcionMfa() {
  const [inscripcion, setInscripcion] = useState<EstadoInscripcion>(null);
  const [pendiente, iniciar] = useTransition();
  const [estado, accion] = useActionState(confirmarInscripcion, null);

  if (!inscripcion || "error" in inscripcion) {
    return (
      <div className="space-y-3">
        {inscripcion && "error" in inscripcion && <Aviso tipo="error">{inscripcion.error}</Aviso>}
        <Boton disabled={pendiente} onClick={() => iniciar(async () => setInscripcion(await iniciarInscripcion()))}>
          {pendiente ? "Preparando…" : "Activar verificación en dos pasos"}
        </Boton>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>Abra Google Authenticator, Microsoft Authenticator u otra app similar.</li>
        <li>Escanee este código QR (o ingrese la clave manualmente).</li>
        <li>Escriba el código de 6 dígitos que muestra la app.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={inscripcion.qr} alt="Código QR para la app autenticadora" className="h-48 w-48 rounded border border-slate-200 bg-white p-2" />
      <p className="text-xs text-slate-500">Clave manual: <code className="break-all font-mono">{inscripcion.secreto}</code></p>
      <form action={accion} className="space-y-3">
        {estado?.mensaje && <Aviso tipo="error">{estado.mensaje}</Aviso>}
        <input type="hidden" name="factorId" value={inscripcion.factorId} />
        <Campo etiqueta="Código de 6 dígitos">
          <Entrada name="codigo" inputMode="numeric" pattern="\d{6}" maxLength={6} required autoComplete="one-time-code" />
        </Campo>
        <BotonEnvio textoEnviando="Verificando…">Confirmar</BotonEnvio>
      </form>
    </div>
  );
}
