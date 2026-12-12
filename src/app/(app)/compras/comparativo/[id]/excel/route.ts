import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { obtenerSesion, requiereMfa, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { cargarComparativo } from "@/lib/comparativo";
import { generarComparativo } from "@/lib/reportes";

export const runtime = "nodejs";

/** Cuadro comparativo en Excel, con la sesión del usuario (RLS) y registro en auditoría. */
export async function GET(request: NextRequest, { params }: RouteContext<"/compras/comparativo/[id]/excel">) {
  const { id } = await params;
  const sesion = await obtenerSesion();
  if (!sesion || !sesion.perfil.activo || (requiereMfa(sesion) && sesion.nivelMfa !== "aal2")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!tieneAlguno(sesion, ["JEFATURA", "AUDITOR", "COMPRADOR"])) return new NextResponse("No autorizado", { status: 403 });
  if (!z.uuid().safeParse(id).success) return new NextResponse("No encontrado", { status: 404 });
  const supabase = await crearClienteServidor();
  const datos = await cargarComparativo(supabase, id);
  if (!datos || !datos.ofertas.length) return new NextResponse("No encontrado", { status: 404 });
  const buffer = await generarComparativo(datos, sesion.perfil.nombre_completo);
  await supabase.rpc("registrar_evento", {
    p_evento: "EXPORTACION", p_detalle: { reporte: "cuadro_comparativo", formato: "xlsx", solicitud: datos.solicitud.codigo, ofertas: datos.ofertas.length },
  });
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="cuadro_comparativo_${datos.solicitud.codigo}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
