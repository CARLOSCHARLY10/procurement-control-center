import type { Metadata } from "next";
import Link from "next/link";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { NOMBRE_ROL, ROLES, esRol } from "@/lib/roles";
import { Encabezado } from "@/components/Encabezado";
import { Campo, Celda, Entrada, Etiqueta, Selector, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { invitarUsuario } from "./acciones";

export const metadata: Metadata = { title: "Usuarios y roles" };

type Fila = {
  id: string; nombre_completo: string; email: string; cargo: string | null; activo: boolean;
  area: { nombre: string } | null;
  usuario_roles: { rol: string; activo: boolean }[];
};

export default async function PaginaUsuarios({ searchParams }: PageProps<"/admin/usuarios">) {
  const sesion = await exigirRol(["ADMIN", "JEFATURA", "AUDITOR"]);
  const esAdmin = tieneAlguno(sesion, ["ADMIN"]);
  const { q } = await searchParams;
  const busqueda = typeof q === "string" ? q.trim().slice(0, 100) : "";

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("perfiles")
    .select("id, nombre_completo, email, cargo, activo, area:areas(nombre), usuario_roles!usuario_roles_usuario_id_fkey(rol, activo)")
    .order("activo", { ascending: false })
    .order("nombre_completo");
  if (busqueda) {
    const patron = `%${busqueda.replace(/[%_,()]/g, "")}%`;
    consulta = consulta.or(`nombre_completo.ilike.${patron},email.ilike.${patron}`);
  }
  const [{ data }, { data: areas }] = await Promise.all([
    consulta,
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  const usuarios = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado titulo="Usuarios y roles" descripcion="Cada persona tiene credenciales propias. Los permisos dependen de los roles asignados." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <form className="flex gap-2">
            <Entrada name="q" defaultValue={busqueda} placeholder="Buscar por nombre o correo" />
          </form>
          <Tabla columnas={["Nombre", "Área", "Roles", "Estado"]} vacio={!usuarios.length}>
            {usuarios.map((u) => (
              <tr key={u.id}>
                <Celda>
                  <Link href={`/admin/usuarios/${u.id}`} className="font-medium text-blue-800 hover:underline">{u.nombre_completo}</Link>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </Celda>
                <Celda>{u.area?.nombre ?? "—"}</Celda>
                <Celda>
                  <div className="flex flex-wrap gap-1">
                    {u.usuario_roles.filter((r) => r.activo).map((r) => r.rol).filter(esRol).map((r) => <Etiqueta key={r} color="azul">{NOMBRE_ROL[r]}</Etiqueta>)}
                  </div>
                </Celda>
                <Celda>{u.activo ? <Etiqueta color="verde">Activo</Etiqueta> : <Etiqueta color="rojo">Inactivo</Etiqueta>}</Celda>
              </tr>
            ))}
          </Tabla>
        </div>
        {esAdmin && (
          <Tarjeta titulo="Invitar usuario">
            <FormularioCatalogo accion={invitarUsuario} textoBoton="Enviar invitación" limpiarAlGuardar>
              <Campo etiqueta="Correo corporativo"><Entrada name="email" type="email" required /></Campo>
              <Campo etiqueta="Nombre completo"><Entrada name="nombre_completo" required maxLength={120} /></Campo>
              <Campo etiqueta="Cargo"><Entrada name="cargo" maxLength={120} /></Campo>
              <Campo etiqueta="Área">
                <Selector name="area_id" defaultValue="">
                  <option value="">Sin área</option>
                  {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </Selector>
              </Campo>
              <Campo etiqueta="Rol inicial">
                <Selector name="rol" required defaultValue="">
                  <option value="" disabled>Seleccione…</option>
                  {ROLES.map((r) => <option key={r} value={r}>{NOMBRE_ROL[r]}</option>)}
                </Selector>
              </Campo>
            </FormularioCatalogo>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
