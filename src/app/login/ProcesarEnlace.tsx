"use client";
import { useEffect, useState } from "react";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { Aviso } from "@/components/ui";

/**
 * Procesa los enlaces de invitación y recuperación que envía Supabase con su
 * plantilla de correo estándar: llegan con la sesión en el fragmento de la URL
 * (#access_token=…&type=invite). Se abre la sesión y se lleva al usuario a
 * definir su contraseña.
 */
export function ProcesarEnlace() {
  const [estado, setEstado] = useState<"nada" | "procesando" | "error">("nada");

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error") || hash.get("error_code")) {
      history.replaceState(null, "", window.location.pathname);
      queueMicrotask(() => setEstado("error"));
      return;
    }
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    const tipo = hash.get("type");
    if (!access_token || !refresh_token || !tipo) return;

    queueMicrotask(() => setEstado("procesando"));
    // Se quita el token de la barra de direcciones de inmediato
    history.replaceState(null, "", window.location.pathname);
    crearClienteNavegador()
      .auth.setSession({ access_token, refresh_token })
      .then(({ error }) => {
        if (error) return setEstado("error");
        window.location.replace(tipo === "invite" || tipo === "recovery" ? "/cuenta/definir-clave" : "/");
      });
  }, []);

  if (estado === "procesando") return <Aviso>Validando su enlace…</Aviso>;
  if (estado === "error") return <Aviso tipo="error">El enlace no es válido o ya expiró. Solicite uno nuevo.</Aviso>;
  return null;
}
