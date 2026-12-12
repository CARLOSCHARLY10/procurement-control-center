import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion, requiereMfa, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { periodo } from "@/lib/periodo";
import { generarReporte, REPORTES, type TipoReporte } from "@/lib/reportes";

export const runtime = "nodejs";

/**
 * Reportes en Excel (.xlsx). Usan la sesión del usuario: la base de datos solo
 * entrega lo que sus permisos le dejan ver. Cada descarga queda en auditoría.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/reportes/[tipo]">) {
  const { tipo } = await params;
  const sesion = await obtenerSesion();
  if (!sesion || !sesion.perfil.activo || (requiereMfa(sesion) && sesion.nivelMfa !== "aal2")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (!tieneAlguno(sesion, ["JEFATURA", "AUDITOR", "COMPRADOR"])) return new NextResponse("No autorizado", { status: 403 });
  if (!(REPORTES as readonly string[]).includes(tipo)) return new NextResponse("Reporte no encontrado", { status: 404 });

  const { desde, hasta } = periodo(request.nextUrl.searchParams.get("desde"), request.nextUrl.searchParams.get("hasta"));
  const supabase = await crearClienteServidor();
  let resultado: Awaited<ReturnType<typeof generarReporte>>;
  try {
    resultado = await generarReporte(supabase, tipo as TipoReporte, desde, hasta, sesion.perfil.nombre_completo);
  } catch {
    return new NextResponse("No se pudo generar el reporte", { status: 500 });
  }

  await supabase.rpc("registrar_evento", { p_evento: "EXPORTACION", p_detalle: { reporte: tipo, formato: "xlsx", desde, hasta, filas: resultado.filas } });
  const nombre = tipo === "proveedores" ? `proveedores_${hasta}.xlsx` : `${tipo === "completo" ? "reporte_compras" : tipo}_${desde}_a_${hasta}.xlsx`;
  return new NextResponse(new Uint8Array(resultado.buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}"`,
      "Cache-Control": "no-store",
    },
  });
}
