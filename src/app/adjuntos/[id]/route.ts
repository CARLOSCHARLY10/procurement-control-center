import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { obtenerSesion, requiereMfa } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";

/**
 * Descarga protegida: verifica sesión y permiso (RLS) y entrega un enlace firmado
 * que vence en 60 segundos. Cada descarga queda registrada en auditoría.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/adjuntos/[id]">) {
  const { id } = await params;
  const sesion = await obtenerSesion();
  if (!sesion || !sesion.perfil.activo || (requiereMfa(sesion) && sesion.nivelMfa !== "aal2")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!z.uuid().safeParse(id).success) return new NextResponse("No encontrado", { status: 404 });

  const supabase = await crearClienteServidor();
  const { data: adjunto } = await supabase
    .from("adjuntos")
    .select("id, entidad, registro_id, nombre_archivo, ruta")
    .eq("id", id)
    .eq("activo", true)
    .maybeSingle();
  if (!adjunto) return new NextResponse("No encontrado", { status: 404 });

  const { data: firmado, error } = await supabase.storage
    .from("adjuntos")
    .createSignedUrl(adjunto.ruta, 60, { download: adjunto.nombre_archivo });
  if (error || !firmado) return new NextResponse("No disponible", { status: 404 });

  await supabase.rpc("registrar_evento", {
    p_evento: "DESCARGA_ADJUNTO",
    p_detalle: { adjunto_id: adjunto.id, entidad: adjunto.entidad, registro_id: adjunto.registro_id, archivo: adjunto.nombre_archivo },
  });
  return NextResponse.redirect(firmado.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
