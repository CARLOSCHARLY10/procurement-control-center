import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { exigirRol, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { NOMBRE_ROL, ROLES, esRol } from "@/lib/roles";
import { fechaHora } from "@/lib/fechas";
import { Encabezado } from "@/components/Encabezado";
import { Boton, Campo, Celda, Entrada, Etiqueta, Selector, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { HistorialAuditoria, type RegistroAuditoria } from "@/components/HistorialAuditoria";
import { actualizarUsuario, asignarRol, cambiarEstadoUsuario, revocarRol } from "../acciones";

export const metadata: Metadata = { title: "Ficha de usuario" };

type Asignacion = { id: string; rol: string; activo: boolean; vigente_desde: string; vigente_hasta: string | null; area: { nombre: string } | null };

export default async function FichaUsuario({ params }: PageProps<"/admin/usuarios/[id]">) {
  const sesion = await exigirRol(["ADMIN", "JEFATURA", "AUDITOR"]);
  const esAdmin = tieneAlguno(sesion, ["ADMIN"]);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await crearClienteServidor();
  const [{ data: perfil }, { data: asignaciones }, { data: areas }, { data: historial }] = await Promise.all([
    supabase.from("perfiles").select("id, nombre_completo, email, cargo, area_id, activo, creado_en").eq("id", id).maybeSingle(),
    supabase.from("usuario_roles").select("id, rol, activo, vigente_desde, vigente_hasta, area:areas(nombre)").eq("usuario_id", id).order("activo", { ascending: false }).order("creado_en", { ascending: false }),
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
    supabase
      .from("auditoria")
      .select("id, ocurrido_en, usuario_email, tabla, accion, evento, campos_cambiados, datos_antes, datos_despues")
      .or(`and(tabla.eq.perfiles,registro_id.eq.${id}),and(tabla.eq.usuario_roles,datos_despues->>usuario_id.eq.${id})`)
      .order("ocurrido_en", { ascending: false })
      .limit(30),
  ]);
  if (!perfil) notFound();

  const roles = (asignaciones ?? []) as unknown as Asignacion[];
  const esUnoMismo = perfil.id === sesion.usuarioId;
  const opcionesArea = (areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>);

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/usuarios" className="text-blue-700 hover:underline">← Usuarios</Link></p>
      <Encabezado
        titulo={perfil.nombre_completo}
        descripcion={perfil.email}
        acciones={perfil.activo ? <Etiqueta color="verde">Activo</Etiqueta> : <Etiqueta color="rojo">Inactivo</Etiqueta>}
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Tarjeta titulo="Roles">
            <Tabla columnas={esAdmin ? ["Rol", "Alcance", "Vigencia", "Estado", ""] : ["Rol", "Alcance", "Vigencia", "Estado"]} vacio={!roles.length}>
              {roles.map((r) => (
                <tr key={r.id}>
                  <Celda>{esRol(r.rol) ? NOMBRE_ROL[r.rol] : r.rol}</Celda>
                  <Celda>{r.area?.nombre ?? "Todas las áreas"}</Celda>
                  <Celda>{r.vigente_desde} → {r.vigente_hasta ?? "sin fin"}</Celda>
                  <Celda>{r.activo ? <Etiqueta color="verde">Vigente</Etiqueta> : <Etiqueta>Revocado</Etiqueta>}</Celda>
                  {esAdmin && (
                    <Celda>
                      {r.activo && !esUnoMismo && (
                        <form action={revocarRol}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="usuario_id" value={perfil.id} />
                          <Boton variante="peligro" className="px-2 py-1 text-xs">Revocar</Boton>
                        </form>
                      )}
                    </Celda>
                  )}
                </tr>
              ))}
            </Tabla>
          </Tarjeta>
          <Tarjeta titulo="Historial">
            <HistorialAuditoria registros={(historial ?? []) as RegistroAuditoria[]} />
          </Tarjeta>
        </div>

        <div className="space-y-6">
          <Tarjeta titulo="Datos">
            {esAdmin ? (
              <FormularioCatalogo accion={actualizarUsuario}>
                <input type="hidden" name="id" value={perfil.id} />
                <Campo etiqueta="Nombre completo"><Entrada name="nombre_completo" defaultValue={perfil.nombre_completo} required /></Campo>
                <Campo etiqueta="Cargo"><Entrada name="cargo" defaultValue={perfil.cargo ?? ""} /></Campo>
                <Campo etiqueta="Área">
                  <Selector name="area_id" defaultValue={perfil.area_id ?? ""} disabled={esUnoMismo}>
                    <option value="">Sin área</option>{opcionesArea}
                  </Selector>
                </Campo>
                {esUnoMismo && <input type="hidden" name="area_id" value={perfil.area_id ?? ""} />}
              </FormularioCatalogo>
            ) : (
              <dl className="space-y-2 text-sm">
                <div><dt className="text-slate-500">Cargo</dt><dd>{perfil.cargo ?? "—"}</dd></div>
                <div><dt className="text-slate-500">Alta</dt><dd>{fechaHora(perfil.creado_en)}</dd></div>
              </dl>
            )}
          </Tarjeta>

          {esAdmin && !esUnoMismo && (
            <>
              <Tarjeta titulo="Asignar rol">
                <FormularioCatalogo accion={asignarRol} textoBoton="Asignar" limpiarAlGuardar>
                  <input type="hidden" name="usuario_id" value={perfil.id} />
                  <Campo etiqueta="Rol">
                    <Selector name="rol" required defaultValue="">
                      <option value="" disabled>Seleccione…</option>
                      {ROLES.map((r) => <option key={r} value={r}>{NOMBRE_ROL[r]}</option>)}
                    </Selector>
                  </Campo>
                  <Campo etiqueta="Alcance" ayuda="Limita el rol a un área. Vacío = todas.">
                    <Selector name="area_id" defaultValue=""><option value="">Todas las áreas</option>{opcionesArea}</Selector>
                  </Campo>
                  <Campo etiqueta="Vigente hasta (opcional)"><Entrada name="vigente_hasta" type="date" /></Campo>
                </FormularioCatalogo>
              </Tarjeta>
              <Tarjeta titulo="Acceso">
                <FormularioCatalogo accion={cambiarEstadoUsuario} textoBoton={perfil.activo ? "Desactivar usuario" : "Reactivar usuario"}>
                  <input type="hidden" name="id" value={perfil.id} />
                  <input type="hidden" name="activo" value={perfil.activo ? "false" : "true"} />
                  <p className="text-sm text-slate-600">
                    {perfil.activo
                      ? "Al desactivarlo pierde de inmediato el acceso y todos sus permisos. Su historial se conserva."
                      : "Al reactivarlo recupera el acceso con los roles vigentes."}
                  </p>
                </FormularioCatalogo>
              </Tarjeta>
            </>
          )}
          {esUnoMismo && esAdmin && (
            <p className="text-xs text-slate-500">Por separación de funciones, no puede modificar sus propios roles ni su estado.</p>
          )}
        </div>
      </div>
    </>
  );
}
