import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/server";
import { esRol, ROLES_CON_MFA, type Rol } from "@/lib/roles";

export type Perfil = {
  id: string;
  nombre_completo: string;
  email: string;
  cargo: string | null;
  area_id: string | null;
  activo: boolean;
};

export type Sesion = {
  usuarioId: string;
  perfil: Perfil;
  roles: Rol[];
  nivelMfa: "aal1" | "aal2";
  tieneFactorMfa: boolean;
};

/**
 * Obtiene la sesión verificada del usuario (una vez por petición).
 * getUser() valida el token contra Supabase Auth; no se confía en la cookie.
 */
export const obtenerSesion = cache(async (): Promise<Sesion | null> => {
  const supabase = await crearClienteServidor();
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData.user) return null;

  const [{ data: perfil }, { data: roles }, { data: aal }] = await Promise.all([
    supabase
      .from("perfiles")
      .select("id, nombre_completo, email, cargo, area_id, activo")
      .eq("id", userData.user.id)
      .maybeSingle(),
    supabase.rpc("mis_roles"),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  if (!perfil) return null;

  return {
    usuarioId: userData.user.id,
    perfil: perfil as Perfil,
    roles: ((roles ?? []) as { rol: string }[]).map((r) => r.rol).filter(esRol),
    nivelMfa: aal?.currentLevel === "aal2" ? "aal2" : "aal1",
    tieneFactorMfa: aal?.nextLevel === "aal2",
  };
});

/** Exige sesión activa (y MFA cuando el rol lo requiere). Úsese en páginas y acciones. */
export async function exigirSesion(opciones: { omitirMfa?: boolean } = {}): Promise<Sesion> {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  if (!sesion.perfil.activo) redirect("/login?error=inactivo");
  if (!opciones.omitirMfa && requiereMfa(sesion) && sesion.nivelMfa !== "aal2") {
    redirect(sesion.tieneFactorMfa ? "/mfa" : "/cuenta/seguridad?obligatorio=1");
  }
  return sesion;
}

export function requiereMfa(sesion: Sesion): boolean {
  return sesion.roles.some((r) => ROLES_CON_MFA.includes(r));
}

export function tieneAlguno(sesion: Sesion, roles: Rol[]): boolean {
  return sesion.roles.some((r) => roles.includes(r));
}

/** Exige al menos uno de los roles indicados; si no, error (no se revela información). */
export async function exigirRol(roles: Rol[]): Promise<Sesion> {
  const sesion = await exigirSesion();
  if (!tieneAlguno(sesion, roles)) redirect("/?error=sin-permiso");
  return sesion;
}
