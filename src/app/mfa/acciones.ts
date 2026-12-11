"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearClienteServidor } from "@/lib/supabase/server";
import type { EstadoFormulario } from "@/lib/formulario";

const codigo = z.string().regex(/^\d{6}$/, "El código tiene 6 dígitos");

/** Verifica el código de la app autenticadora para elevar la sesión a doble factor (aal2). */
export async function verificarMfa(_: EstadoFormulario, formData: FormData): Promise<EstadoFormulario> {
  const valido = codigo.safeParse(String(formData.get("codigo") ?? "").trim());
  if (!valido.success) return { mensaje: valido.error.issues[0].message };

  const supabase = await crearClienteServidor();
  const { data: factores } = await supabase.auth.mfa.listFactors();
  const factor = factores?.totp?.[0];
  if (!factor) redirect("/cuenta/seguridad?obligatorio=1");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: valido.data });
  if (error) return { mensaje: "Código incorrecto o vencido." };
  redirect("/");
}
