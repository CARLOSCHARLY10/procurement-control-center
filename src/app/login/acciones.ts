"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/formulario";

const esquema = z.object({
  email: z.email("Correo no válido").max(200),
  password: z.string().min(1, "Ingrese su contraseña").max(200),
  next: z.string().optional(),
});

/** Solo se permite volver a rutas internas (evita redirecciones a sitios externos). */
function rutaSegura(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function iniciarSesion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Revise el correo y la contraseña." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: datos.data.email.toLowerCase(),
    password: datos.data.password,
  });
  // Mensaje genérico: no revela si el correo existe
  if (error) return { mensaje: "Correo o contraseña incorrectos, o el acceso está bloqueado." };

  await supabase.rpc("registrar_evento", { p_evento: "INICIO_SESION" });
  redirect(rutaSegura(datos.data.next));
}

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.rpc("registrar_evento", { p_evento: "CIERRE_SESION" });
  await supabase.auth.signOut();
  redirect("/login");
}
