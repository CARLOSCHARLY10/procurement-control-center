import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaHora } from "@/lib/fechas";
import { Encabezado } from "@/components/Encabezado";
import { Boton, Campo, Celda, Entrada, Selector, Tabla } from "@/components/ui";
import { describir, type RegistroAuditoria } from "@/components/HistorialAuditoria";

export const metadata: Metadata = { title: "Auditoría" };

const POR_PAGINA = 50;
const TABLAS: Record<string, string> = {
  perfiles: "Usuarios", usuario_roles: "Roles", areas: "Áreas", centros_costo: "Centros de costo",
  categorias_compra: "Categorías", sesion: "Sesiones",
};

const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim().slice(0, 100) : "");
const fecha = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export default async function PaginaAuditoria({ searchParams }: PageProps<"/auditoria">) {
  await exigirRol(["ADMIN", "JEFATURA", "AUDITOR"]);
  const sp = await searchParams;
  const tabla = texto(sp.tabla);
  const usuario = texto(sp.usuario);
  const desde = fecha(texto(sp.desde));
  const hasta = fecha(texto(sp.hasta));
  const pagina = Math.max(1, Math.min(1000, Number(texto(sp.pagina)) || 1));

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("auditoria")
    .select("id, ocurrido_en, usuario_email, tabla, accion, evento, campos_cambiados, datos_antes, datos_despues", { count: "exact" })
    .order("ocurrido_en", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (tabla && tabla in TABLAS) consulta = consulta.eq("tabla", tabla);
  if (usuario) consulta = consulta.ilike("usuario_email", `%${usuario.replace(/[%_]/g, "")}%`);
  if (desde) consulta = consulta.gte("ocurrido_en", `${desde}T00:00:00`);
  if (hasta) consulta = consulta.lte("ocurrido_en", `${hasta}T23:59:59`);
  const { data, count } = await consulta;
  const registros = (data ?? []) as RegistroAuditoria[];
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));

  const enlace = (p: number) => {
    const q = new URLSearchParams({ ...(tabla && { tabla }), ...(usuario && { usuario }), ...(desde && { desde }), ...(hasta && { hasta }), pagina: String(p) });
    return `/auditoria?${q}`;
  };

  return (
    <>
      <Encabezado titulo="Auditoría" descripcion="Registro inalterable de cambios y eventos de seguridad. Lo escribe la base de datos automáticamente." />
      <form className="mb-4 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <Campo etiqueta="Tipo">
          <Selector name="tabla" defaultValue={tabla}>
            <option value="">Todos</option>
            {Object.entries(TABLAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selector>
        </Campo>
        <Campo etiqueta="Usuario (correo)"><Entrada name="usuario" defaultValue={usuario} /></Campo>
        <Campo etiqueta="Desde"><Entrada name="desde" type="date" defaultValue={desde} /></Campo>
        <Campo etiqueta="Hasta"><Entrada name="hasta" type="date" defaultValue={hasta} /></Campo>
        <div className="flex items-end"><Boton type="submit" className="w-full">Filtrar</Boton></div>
      </form>
      <Tabla columnas={["Fecha y hora", "Usuario", "Acción", "Detalle"]} vacio={!registros.length}>
        {registros.map((r) => (
          <tr key={r.id}>
            <Celda className="whitespace-nowrap">{fechaHora(r.ocurrido_en)}</Celda>
            <Celda>{r.usuario_email ?? "Sistema"}</Celda>
            <Celda>{describir(r)}</Celda>
            <Celda className="text-xs text-slate-600">{r.campos_cambiados?.join(", ") ?? ""}</Celda>
          </tr>
        ))}
      </Tabla>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
        <span>{total} registros · página {pagina} de {paginas}</span>
        <div className="flex gap-3">
          {pagina > 1 && <Link className="text-blue-700 hover:underline" href={enlace(pagina - 1)}>← Anterior</Link>}
          {pagina < paginas && <Link className="text-blue-700 hover:underline" href={enlace(pagina + 1)}>Siguiente →</Link>}
        </div>
      </div>
    </>
  );
}
