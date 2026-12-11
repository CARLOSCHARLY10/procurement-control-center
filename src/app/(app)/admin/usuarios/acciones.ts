"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { exigirRol } from "@/lib/auth";
import { ROLES } from "@/lib/roles";
import { crearClienteServidor } from "@/lib/supabase/server";
import { crearClienteAdminAuth } from "@/lib/supabase/admin";
import { mensajeError, type EstadoFormulario } from "@/lib/formulario";

const uuidOpcional = z.union([z.uuid(), z.literal("").transform(() => null)]);

const esquemaInvitacion = z.object({
  email: z.email("Correo no válido").max(200).transform((v) => v.toLowerCase()),
  nombre_completo: z.string().trim().min(2, "Nombre requerido").max(120),
  cargo: z.string().trim().max(120).optional(),
  area_id: uuidOpcional,
  rol: z.enum(ROLES, "Seleccione un rol"),
});

/** Invita a un usuario: Supabase le envía un correo para que defina su contraseña. */
export async function invitarUsuario(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["ADMIN"]);
  const datos = esquemaInvitacion.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const { email, nombre_completo, cargo, area_id, rol } = datos.data;

  // La llave secreta solo se usa aquí, después de verificar que quien invita es administrador.
  const { data: invitado, error } = await crearClienteAdminAuth().inviteUserByEmail(email, {
    data: { nombre_completo, cargo: cargo ?? "", area_id: area_id ?? "" },
    redirectTo: `${await origen()}/login`,
  });
  if (error || !invitado.user) {
    if (error?.code === "email_exists" || error?.status === 422) return { mensaje: "Ya existe un usuario con ese correo." };
    return { mensaje: "No se pudo enviar la invitación. Intente de nuevo." };
  }

  // El rol se asigna con la sesión del administrador: aplica RLS y reglas de separación de funciones.
  const supabase = await crearClienteServidor();
  const { error: errorRol } = await supabase.from("usuario_roles").insert({ usuario_id: invitado.user.id, rol, area_id: null });
  revalidatePath("/admin/usuarios");
  if (errorRol) return { ok: true, mensaje: `Invitación enviada, pero no se pudo asignar el rol: ${mensajeError(errorRol)}` };
  return { ok: true, mensaje: `Invitación enviada a ${email}.` };
}

const esquemaPerfil = z.object({
  id: z.uuid(),
  nombre_completo: z.string().trim().min(2).max(120),
  cargo: z.string().trim().max(120).transform((v) => (v === "" ? null : v)),
  area_id: uuidOpcional,
});

export async function actualizarUsuario(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["ADMIN"]);
  const datos = esquemaPerfil.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Revise los datos ingresados." };
  const { id, ...valores } = datos.data;
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("perfiles").update(valores).eq("id", id).select("id");
  if (error) return { mensaje: mensajeError(error) };
  if (!data?.length) return { mensaje: "No tiene permiso para realizar esta acción." };
  revalidatePath(`/admin/usuarios/${id}`);
  return { ok: true, mensaje: "Datos actualizados." };
}

/** Activa o desactiva a un usuario. Al desactivar, además se bloquea su acceso en Auth. */
export async function cambiarEstadoUsuario(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["ADMIN"]);
  const datos = z.object({ id: z.uuid(), activo: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Solicitud no válida." };
  const activo = datos.data.activo === "true";

  // 1) Base de datos (valida reglas: no auto-desactivarse, último administrador…)
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.from("perfiles").update({ activo }).eq("id", datos.data.id).select("id");
  if (error) return { mensaje: mensajeError(error) };
  if (!data?.length) return { mensaje: "No tiene permiso para realizar esta acción." };

  // 2) Bloqueo o desbloqueo del inicio de sesión
  const { error: errorAuth } = await crearClienteAdminAuth().updateUserById(datos.data.id, {
    ban_duration: activo ? "none" : "876000h",
  });
  revalidatePath(`/admin/usuarios/${datos.data.id}`);
  revalidatePath("/admin/usuarios");
  if (errorAuth) return { mensaje: "El usuario quedó sin permisos, pero no se pudo bloquear su inicio de sesión. Reintente." };
  return { ok: true, mensaje: activo ? "Usuario activado." : "Usuario desactivado y acceso bloqueado." };
}

const esquemaRol = z.object({
  usuario_id: z.uuid(),
  rol: z.enum(ROLES, "Seleccione un rol"),
  area_id: uuidOpcional,
  vigente_hasta: z.union([z.iso.date(), z.literal("").transform(() => null)]),
});

export async function asignarRol(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  await exigirRol(["ADMIN"]);
  const datos = esquemaRol.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: datos.error.issues[0].message };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("usuario_roles").insert(datos.data);
  if (error) return { mensaje: mensajeError(error) };
  revalidatePath(`/admin/usuarios/${datos.data.usuario_id}`);
  return { ok: true, mensaje: "Rol asignado." };
}

export async function revocarRol(formData: FormData) {
  await exigirRol(["ADMIN"]);
  const datos = z.object({ id: z.uuid(), usuario_id: z.uuid() }).safeParse(Object.fromEntries(formData));
  if (!datos.success) return;
  const supabase = await crearClienteServidor();
  await supabase.from("usuario_roles").update({ activo: false }).eq("id", datos.data.id);
  revalidatePath(`/admin/usuarios/${datos.data.usuario_id}`);
}

/** URL pública de la aplicación (debe estar en "Redirect URLs" de Supabase). */
async function origen() {
  const h = await headers();
  return process.env.NEXT_PUBLIC_SITE_URL || h.get("origin") || `https://${h.get("host")}`;
}
