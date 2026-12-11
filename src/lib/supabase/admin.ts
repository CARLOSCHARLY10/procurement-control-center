import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";

/**
 * Cliente con la llave SECRETA. Solo se usa en el servidor y únicamente para la
 * API de administración de Auth (invitar, bloquear o desbloquear accesos).
 * Nunca se usa para leer o escribir datos de negocio: eso va siempre con la
 * sesión del usuario para que se apliquen las reglas RLS.
 * Quien lo llame DEBE haber verificado antes que el usuario es administrador.
 */
export function crearClienteAdminAuth() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Falta SUPABASE_SECRET_KEY en el servidor");
  return createClient(SUPABASE_URL, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin;
}
