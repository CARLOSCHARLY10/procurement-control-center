import type { Metadata } from "next";
import Link from "next/link";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { dinero, ESTADOS_SOLICITUD } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { EstadoSolicitud } from "@/components/EstadoSolicitud";
import { Boton, Campo, Celda, Entrada, Selector, Tabla } from "@/components/ui";

export const metadata: Metadata = { title: "Solicitudes" };

const POR_PAGINA = 50;
const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 60) : "");

type Fila = {
  id: string; codigo: string | null; titulo: string; estado: string; monto_estimado: number; moneda: string;
  fecha_requerida: string; creado_en: string; enviada_en: string | null; solicitante_id: string;
  solicitante: { nombre_completo: string } | null; area: { nombre: string } | null;
};

export default async function PaginaSolicitudes({ searchParams }: PageProps<"/solicitudes">) {
  const sesion = await exigirSesion();
  const sp = await searchParams;
  const estado = texto(sp.estado);
  const q = texto(sp.q);
  const pagina = Math.max(1, Math.min(1000, Number(texto(sp.pagina)) || 1));
  const puedeCrear = tieneAlguno(sesion, ["SOLICITANTE", "JEFATURA", "APROBADOR"]);
  const veOtras = tieneAlguno(sesion, ["ADMIN", "JEFATURA", "AUDITOR", "APROBADOR", "COMPRADOR"]);
  // Jefatura, analistas y demás perfiles que revisan entran por defecto a todas las que pueden ver
  const pedida = texto(sp.vista);
  const vista = pedida === "todas" || pedida === "mias" ? pedida : veOtras && !tieneAlguno(sesion, ["SOLICITANTE"]) ? "todas" : "mias";

  const supabase = await crearClienteServidor();
  // RLS limita las filas a lo que el perfil puede ver; aquí solo se filtra la vista
  let consulta = supabase
    .from("solicitudes")
    .select("id, codigo, titulo, estado, monto_estimado, moneda, fecha_requerida, creado_en, enviada_en, solicitante_id, solicitante:perfiles!solicitudes_solicitante_id_fkey(nombre_completo), area:areas(nombre)", { count: "exact" })
    .order("creado_en", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (vista === "mias" || !veOtras) consulta = consulta.eq("solicitante_id", sesion.usuarioId);
  if (estado in ESTADOS_SOLICITUD) consulta = consulta.eq("estado", estado);
  if (q) {
    const limpio = q.replace(/[%_,()*]/g, "");
    consulta = consulta.or(`codigo.ilike.%${limpio}%,titulo.ilike.%${limpio}%`);
  }
  const { data, count } = await consulta;
  const filas = (data ?? []) as unknown as Fila[];
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (cambios: Record<string, string>) =>
    `/solicitudes?${new URLSearchParams({ vista, ...(estado && { estado }), ...(q && { q }), ...cambios })}`;

  return (
    <>
      <Encabezado
        titulo="Solicitudes de compra"
        descripcion="Cada solicitud recibe un código único SOL al enviarse a aprobación."
        acciones={puedeCrear && (
          <Link href="/solicitudes/nueva" className="inline-flex rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-800">
            + Nueva solicitud
          </Link>
        )}
      />
      {veOtras && (
        <div className="mb-4 flex gap-2 text-sm">
          <Link href={enlace({ vista: "mias", pagina: "1" })} className={`rounded-lg px-3 py-1.5 ${vista === "mias" ? "bg-blue-100 font-medium text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}>Mis solicitudes</Link>
          <Link href={enlace({ vista: "todas", pagina: "1" })} className={`rounded-lg px-3 py-1.5 ${vista === "todas" ? "bg-blue-100 font-medium text-blue-800" : "text-slate-600 hover:bg-slate-100"}`}>Todas las que puedo ver</Link>
        </div>
      )}
      <form className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <input type="hidden" name="vista" value={vista} />
        <div className="sm:col-span-2"><Campo etiqueta="Buscar por código o título"><Entrada name="q" defaultValue={q} placeholder="SOL-2026-000123" /></Campo></div>
        <Campo etiqueta="Estado">
          <Selector name="estado" defaultValue={estado}>
            <option value="">Todos</option>
            {Object.entries(ESTADOS_SOLICITUD).map(([k, v]) => <option key={k} value={k}>{v.etiqueta}</option>)}
          </Selector>
        </Campo>
        <div className="flex items-end"><Boton type="submit" className="w-full">Filtrar</Boton></div>
      </form>
      <Tabla columnas={["Código", "Título", "Solicitante", "Área", "Monto estimado", "Fecha requerida", "Estado"]} vacio={!filas.length}>
        {filas.map((f) => (
          <tr key={f.id}>
            <Celda className="whitespace-nowrap font-mono text-xs"><Link href={`/solicitudes/${f.id}`} className="text-blue-800 hover:underline">{f.codigo ?? "Borrador"}</Link></Celda>
            <Celda><Link href={`/solicitudes/${f.id}`} className="hover:underline">{f.titulo}</Link><p className="text-xs text-slate-500">{fechaHora(f.enviada_en ?? f.creado_en)}</p></Celda>
            <Celda>{f.solicitante?.nombre_completo}</Celda>
            <Celda>{f.area?.nombre}</Celda>
            <Celda className="whitespace-nowrap text-right">{dinero(f.monto_estimado, f.moneda)}</Celda>
            <Celda className="whitespace-nowrap">{f.fecha_requerida}</Celda>
            <Celda><EstadoSolicitud estado={f.estado} /></Celda>
          </tr>
        ))}
      </Tabla>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{total} solicitudes · página {pagina} de {paginas}</span>
        <div className="flex gap-3">
          {pagina > 1 && <Link className="text-blue-700 hover:underline" href={enlace({ pagina: String(pagina - 1) })}>← Anterior</Link>}
          {pagina < paginas && <Link className="text-blue-700 hover:underline" href={enlace({ pagina: String(pagina + 1) })}>Siguiente →</Link>}
        </div>
      </div>
    </>
  );
}
