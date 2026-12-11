"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/formulario";

export type EstadoInscripcion = { factorId: string; qr: string; secreto: string } | { error: string } | null;

/** Inicia el registro de la app autenticadora (TOTP) y devuelve el código QR. */
export async function iniciarInscripcion(): Promise<EstadoInscripcion> {
  const supabase = await crearClienteServidor();
  const { data: usuario } = await supabase.auth.getUser();
  if (!usuario.user) redirect("/login");

  // Limpia intentos previos sin verificar
  const { data: factores } = await supabase.auth.mfa.listFactors();
  for (const f of factores?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `PCC ${new Date().toISOString().slice(0, 10)}`,
    issuer: "Procurement Control Center",
  });
  if (error || !data) return { error: "No se pudo iniciar el registro. Intente de nuevo." };
  return { factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret };
}

const esquema = z.object({ factorId: z.string().uuid(), codigo: z.string().regex(/^\d{6}$/) });

export async function confirmarInscripcion(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const datos = esquema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return { mensaje: "Ingrese el código de 6 dígitos." };
  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: datos.data.factorId, code: datos.data.codigo });
  if (error) return { mensaje: "Código incorrecto. Revise la hora de su teléfono e intente de nuevo." };
  redirect("/cuenta/seguridad?activado=1");
}
