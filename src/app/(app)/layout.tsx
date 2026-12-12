import Link from "next/link";
import { exigirSesion } from "@/lib/auth";
import { menuPara, NOMBRE_ROL } from "@/lib/roles";
import { cerrarSesion } from "@/app/login/acciones";
import { MenuLateral } from "@/components/MenuLateral";
import { crearClienteServidor } from "@/lib/supabase/server";
import { hoyEcuador } from "@/lib/solicitudes";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const sesion = await exigirSesion();
  const supabase = await crearClienteServidor();
  const esJefatura = sesion.roles.includes("JEFATURA");
  const esComprador = sesion.roles.includes("COMPRADOR");
  const recibe = sesion.roles.some((r) => r === "SOLICITANTE" || r === "APROBADOR");
  const hoy = hoyEcuador();
  const [{ count: noLeidas }, { data: pendientes }, { count: porAsignar }, { count: asignadas }, { data: ocPorAprobar }, { data: porRecibir }, { count: atrasadas }] = await Promise.all([
    supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("leida", false),
    supabase.rpc("mis_aprobaciones_pendientes"),
    esJefatura ? supabase.from("solicitudes").select("id", { count: "exact", head: true }).eq("estado", "APROBADA") : Promise.resolve({ count: 0 }),
    esComprador ? supabase.from("solicitudes").select("id", { count: "exact", head: true }).eq("estado", "EN_GESTION").eq("comprador_id", sesion.usuarioId) : Promise.resolve({ count: 0 }),
    esJefatura ? supabase.rpc("mis_oc_por_aprobar") : Promise.resolve({ data: [] }),
    recibe ? supabase.rpc("mis_recepciones_pendientes") : Promise.resolve({ data: [] }),
    esJefatura || esComprador
      ? (() => {
          const q = supabase.from("ordenes_compra").select("id", { count: "exact", head: true }).in("estado", ["EMITIDA", "RECEPCION_PARCIAL"]).lt("fecha_entrega", hoy);
          return esJefatura ? q : q.eq("comprador_id", sesion.usuarioId);
        })()
      : Promise.resolve({ count: 0 }),
  ]);
  const contadores: Record<string, number> = {
    "/notificaciones": noLeidas ?? 0,
    "/aprobaciones": (pendientes ?? []).length,
    "/compras": (porAsignar ?? 0) + (asignadas ?? 0) + (ocPorAprobar ?? []).length,
    "/recepciones": (porRecibir ?? []).length,
    "/seguimiento": atrasadas ?? 0,
  };
  const menu = menuPara(sesion.roles).map(({ href, etiqueta }) => ({ href, etiqueta, contador: contadores[href] ?? 0 }));

  return (
    <div className="flex min-h-screen">
      <aside className="hidden print:!hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="border-b border-slate-200 px-5 py-4">
          <Link href="/" className="block">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-700">Grupo Consenso</p>
            <p className="text-sm font-bold text-slate-900">Procurement Control Center</p>
          </Link>
        </div>
        <MenuLateral items={menu} />
        <div className="border-t border-slate-200 px-5 py-4 text-sm">
          <p className="font-medium text-slate-900">{sesion.perfil.nombre_completo}</p>
          <p className="text-xs text-slate-500">{sesion.roles.map((r) => NOMBRE_ROL[r]).join(" · ") || "Sin rol asignado"}</p>
          <form action={cerrarSesion} className="mt-3">
            <button className="text-sm text-slate-600 hover:text-slate-900 hover:underline">Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden print:hidden">
          <span className="text-sm font-bold">Procurement Control Center</span>
          <form action={cerrarSesion}><button className="text-sm text-slate-600">Salir</button></form>
        </header>
        <nav className="flex gap-3 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 text-sm md:hidden print:hidden">
          {menu.map((i) => <Link key={i.href} href={i.href} className="whitespace-nowrap text-slate-700">{i.etiqueta}</Link>)}
        </nav>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
