import { type NextRequest, NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { crearClienteServidor } from "@/lib/supabase/server";

const TIPOS_PERMITIDOS: EmailOtpType[] = ["invite", "recovery", "signup", "email"];

/** Recibe el enlace de invitación o recuperación enviado por correo y abre la sesión. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const tipo = searchParams.get("type") as EmailOtpType | null;
  // Confirmación del autorregistro: ya definió su contraseña, entra directo a pedir una compra
  const registro = searchParams.get("flujo") === "registro" || tipo === "signup" || tipo === "email";
  const destino = registro ? "/solicitudes/nueva" : "/cuenta/definir-clave";
  const code = searchParams.get("code");

  // Enlace de recuperación con el flujo PKCE (plantilla estándar de Supabase)
  if (code) {
    const supabase = await crearClienteServidor();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destino, request.url));
    return NextResponse.redirect(new URL("/login?error=enlace", request.url));
  }

  if (tokenHash && tipo && TIPOS_PERMITIDOS.includes(tipo)) {
    const supabase = await crearClienteServidor();
    const { error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(destino, request.url));
  }
  return NextResponse.redirect(new URL("/login?error=enlace", request.url));
}
