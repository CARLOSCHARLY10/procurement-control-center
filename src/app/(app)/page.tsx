import Link from "next/link";
import { exigirSesion } from "@/lib/auth";
import { menuPara, NOMBRE_ROL } from "@/lib/roles";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";

export default async function Inicio({ searchParams }: PageProps<"/">) {
  const sesion = await exigirSesion();
  const { error } = await searchParams;
  const accesos = menuPara(sesion.roles).filter((i) => i.href !== "/");

  return (
    <>
      <Encabezado titulo={`Hola, ${sesion.perfil.nombre_completo.split(" ")[0]}`} descripcion="Bienvenido al Procurement Control Center." />
      {error === "sin-permiso" && <div className="mb-6"><Aviso tipo="error">No tiene permiso para acceder a esa sección.</Aviso></div>}
      {sesion.roles.length === 0 && (
        <div className="mb-6"><Aviso>Su usuario aún no tiene roles asignados. Solicite al administrador que le asigne uno.</Aviso></div>
      )}
      <div className="grid gap-6 md:grid-cols-3">
        <Tarjeta titulo="Mi perfil">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-slate-500">Correo</dt><dd>{sesion.perfil.email}</dd></div>
            <div><dt className="text-slate-500">Cargo</dt><dd>{sesion.perfil.cargo ?? "—"}</dd></div>
            <div>
              <dt className="text-slate-500">Roles</dt>
              <dd className="mt-1 flex flex-wrap gap-1">{sesion.roles.map((r) => <Etiqueta key={r} color="azul">{NOMBRE_ROL[r]}</Etiqueta>)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Verificación en dos pasos</dt>
              <dd>{sesion.tieneFactorMfa ? <Etiqueta color="verde">Activa</Etiqueta> : <Etiqueta>No activada</Etiqueta>}</dd>
            </div>
          </dl>
        </Tarjeta>
        <div className="md:col-span-2">
          <Tarjeta titulo="Accesos disponibles">
            <ul className="grid gap-3 sm:grid-cols-2">
              {accesos.map((a) => (
                <li key={a.href}>
                  <Link href={a.href} className="block rounded-lg border border-slate-200 px-4 py-3 text-sm font-medium text-slate-800 hover:border-blue-300 hover:bg-blue-50">
                    {a.etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-slate-500">
              Solicitudes, aprobaciones y órdenes de compra se habilitan en las siguientes fases.
            </p>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
