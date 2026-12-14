"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { esquemaClave } from "@/lib/clave";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/formulario";

const esquema = z.object({
  nombre_completo: z.string().trim().min(2, "Ingrese su nombre y apellido").max(120),
  email: z.email("Correo no válido").max(200).transform((v) => v.toLowerCase()),
  password: esquemaClave,
  confirmacion: z.string(),
});

/**
 * Autorregistro (etapa de pruebas): crea la cuenta con el rol Solicitante.
 * La base de datos asigna el rol y, si se configuraron dominios en registro_dominios, rechaza los correos externos.
 */
export async function registrarse(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  if (datos.data.password !== datos.data.confirmacion) return { mensaje: "Las contraseñas no coinciden." };

  const supabase = await crearClienteServidor();
  const { data: permitido } = await supabase.rpc("registro_permitido", { p_email: datos.data.email });
  if (permitido === false) return { mensaje: "Use su correo de la empresa para registrarse." };
  const { data, error } = await supabase.auth.signUp({
    email: datos.data.email,
    password: datos.data.password,
    options: {
      data: { nombre_completo: datos.data.nombre_completo, autorregistro: "true" },
      emailRedirectTo: `${await origen()}/auth/confirmar?flujo=registro`,
    },
  });
  if (error) {
    if (error.code === "signup_disabled") return { mensaje: "El registro está desactivado. Pida al administrador que lo active o que lo invite." };
    if (error.code === "weak_password") return { mensaje: "La contraseña es demasiado débil." };
    if (error.code === "user_already_exists" || error.code === "email_exists") return { mensaje: "Ya existe una cuenta con ese correo. Ingrese o recupere su contraseña." };
    return { mensaje: "No se pudo crear la cuenta. Intente de nuevo." };
  }
  // Con «Confirm email» desactivado la sesión queda abierta; si está activado, llega un correo de confirmación
  if (data.session) {
    await supabase.rpc("registrar_evento", { p_evento: "INICIO_SESION", p_detalle: { autorregistro: true } });
    redirect("/solicitudes/nueva");
  }
  return { ok: true, mensaje: `Cuenta creada. Revise ${datos.data.email} y abra el enlace de confirmación para ingresar.` };
}

/** URL pública de la aplicación (debe estar en "Redirect URLs" de Supabase). */
async function origen() {
  const h = await headers();
  return process.env.NEXT_PUBLIC_SITE_URL || h.get("origin") || `https://${h.get("host")}`;
}
