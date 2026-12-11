"use server";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/formulario";

export async function solicitarRecuperacion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const email = z.email().max(200).safeParse(formData.get("email"));
  if (!email.success) return { mensaje: "Ingrese un correo válido." };
  const supabase = await crearClienteServidor();
  await supabase.auth.resetPasswordForEmail(email.data.toLowerCase());
  // Respuesta idéntica exista o no el correo (no se revela quién tiene cuenta)
  return { ok: true, mensaje: "Si el correo pertenece a un usuario activo, recibirá un enlace para definir una nueva contraseña." };
}
