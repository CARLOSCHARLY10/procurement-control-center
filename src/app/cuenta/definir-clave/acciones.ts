"use server";
import { redirect } from "next/navigation";
import { esquemaClave } from "@/lib/clave";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/formulario";

export async function definirClave(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const clave = String(formData.get("password") ?? "");
  const confirmacion = String(formData.get("confirmacion") ?? "");
  const valida = esquemaClave.safeParse(clave);
  if (!valida.success) return { mensaje: valida.error.issues[0].message };
  if (clave !== confirmacion) return { mensaje: "Las contraseñas no coinciden." };

  const supabase = await crearClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?error=enlace");

  const { error } = await supabase.auth.updateUser({ password: clave });
  if (error) {
    if (error.code === "same_password") return { mensaje: "La nueva contraseña debe ser distinta de la anterior." };
    if (error.code === "weak_password") return { mensaje: "La contraseña es demasiado débil." };
    return { mensaje: "No se pudo actualizar la contraseña. Solicite un nuevo enlace." };
  }
  await supabase.rpc("registrar_evento", { p_evento: "CAMBIO_CLAVE" });
  await supabase.auth.signOut();
  redirect("/login?ok=clave");
}
