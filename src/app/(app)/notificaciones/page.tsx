import type { Metadata } from "next";
import Link from "next/link";
import { exigirSesion } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { Encabezado } from "@/components/Encabezado";
import { Boton } from "@/components/ui";
import { marcarTodasLeidas } from "./acciones";

export const metadata: Metadata = { title: "Notificaciones" };

export default async function PaginaNotificaciones() {
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const { data } = await supabase.from("notificaciones").select("id, titulo, mensaje, enlace, leida, creado_en").order("creado_en", { ascending: false }).limit(100);
  const lista = data ?? [];
  return (
    <>
      <Encabezado
        titulo="Notificaciones"
        acciones={lista.some((n) => !n.leida) && <form action={marcarTodasLeidas}><Boton variante="secundario">Marcar todas como leídas</Boton></form>}
      />
      {lista.length ? (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {lista.map((n) => (
            <li key={n.id} className={`px-4 py-3 text-sm ${n.leida ? "" : "bg-blue-50/60"}`}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  {n.enlace?.startsWith("/") ? (
                    <Link href={n.enlace} className={`text-blue-800 hover:underline ${n.leida ? "" : "font-semibold"}`}>{n.titulo}</Link>
                  ) : <span className={n.leida ? "" : "font-semibold"}>{n.titulo}</span>}
                  {n.mensaje && <p className="text-slate-600">{n.mensaje}</p>}
                </div>
                <span className="whitespace-nowrap text-xs text-slate-500">{fechaHora(n.creado_en)}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-slate-500">No tiene notificaciones.</p>}
    </>
  );
}
