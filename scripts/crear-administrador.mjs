// Crea (invita) el PRIMER administrador de la plataforma.
// Uso: node --env-file=.env.local scripts/crear-administrador.mjs correo@empresa.com "Nombre Apellido"
// Requiere SUPABASE_SECRET_KEY: ejecútelo solo en un equipo de confianza, nunca desde el navegador.
import { createClient } from "@supabase/supabase-js";

const [email, nombre] = process.argv.slice(2);
if (!email || !nombre) {
  console.error('Uso: node --env-file=.env.local scripts/crear-administrador.mjs correo@empresa.com "Nombre Apellido"');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY");
  process.exit(1);
}
const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: existentes } = await supabase.from("usuario_roles").select("id").eq("rol", "ADMIN").eq("activo", true).limit(1);
if (existentes?.length) {
  console.error("Ya existe un administrador activo. Los siguientes se invitan desde la aplicación.");
  process.exit(1);
}

const { data, error } = await supabase.auth.admin.inviteUserByEmail(email.toLowerCase(), {
  data: { nombre_completo: nombre },
});
if (error) {
  console.error("No se pudo invitar:", error.message);
  process.exit(1);
}
const { error: errorRol } = await supabase.from("usuario_roles").insert({ usuario_id: data.user.id, rol: "ADMIN" });
if (errorRol) {
  console.error("Usuario invitado, pero no se pudo asignar el rol ADMIN:", errorRol.message);
  process.exit(1);
}
console.log(`Administrador invitado: ${email}. Revise su correo para definir la contraseña.`);
