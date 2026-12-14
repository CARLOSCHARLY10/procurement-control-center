import Link from "next/link";
import { exigirSesion } from "@/lib/auth";
import { menuPara, NOMBRE_ROL } from "@/lib/roles";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Etiqueta, Tarjeta } from "@/components/ui";
import { crearClienteServidor } from "@/lib/supabase/server";

export default async function Inicio({ searchParams }: PageProps<"/">) {
  const sesion = await exigirSesion();
  const { error } = await searchParams;
  const accesos = menuPara(sesion.roles).filter((i) => i.href !== "/");
  const supabase = await crearClienteServidor();
  const contar = (estado: string) =>
    supabase.from("solicitudes").select("id", { count: "exact", head: true }).eq("solicitante_id", sesion.usuarioId).eq("estado", estado);
  const esJefatura = sesion.roles.includes("JEFATURA");
  const esComprador = sesion.roles.includes("COMPRADOR");
  const pideCompras = sesion.roles.some((r) => ["SOLICITANTE", "JEFATURA", "APROBADOR"].includes(r));
  const [borradores, enAprobacion, aprobadas, { data: pendientes }, porAsignar, asignadas, { data: ocPorAprobar }] = await Promise.all([
    contar("BORRADOR"), contar("EN_APROBACION"), contar("APROBADA"), supabase.rpc("mis_aprobaciones_pendientes"),
    esJefatura ? supabase.from("solicitudes").select("id", { count: "exact", head: true }).eq("estado", "APROBADA") : Promise.resolve({ count: 0 }),
    esComprador ? supabase.from("solicitudes").select("id", { count: "exact", head: true }).eq("estado", "EN_GESTION").eq("comprador_id", sesion.usuarioId) : Promise.resolve({ count: 0 }),
    esJefatura ? supabase.rpc("mis_oc_por_aprobar") : Promise.resolve({ data: [] }),
  ]);
  const recibe = sesion.roles.some((r) => r === "SOLICITANTE" || r === "APROBADOR");
  const { data: porRecibir } = recibe ? await supabase.rpc("mis_recepciones_pendientes") : { data: [] };
  const indicadores = [
    ...(pideCompras ? [
      { etiqueta: "Mis borradores", valor: borradores.count ?? 0, href: "/solicitudes?vista=mias&estado=BORRADOR" },
      { etiqueta: "Mis solicitudes en aprobación", valor: enAprobacion.count ?? 0, href: "/solicitudes?vista=mias&estado=EN_APROBACION" },
      { etiqueta: "Mis solicitudes aprobadas", valor: aprobadas.count ?? 0, href: "/solicitudes?vista=mias&estado=APROBADA" },
    ] : []),
    ...(sesion.roles.some((r) => ["COMPRADOR", "APROBADOR", "JEFATURA"].includes(r)) ? [{ etiqueta: "Por revisar y aprobar", valor: (pendientes ?? []).length, href: "/aprobaciones" }] : []),
    ...(esJefatura ? [
      { etiqueta: "Solicitudes por asignar analista", valor: porAsignar.count ?? 0, href: "/compras" },
      { etiqueta: "OC por aprobar", valor: (ocPorAprobar ?? []).length, href: "/compras" },
    ] : []),
    ...(esComprador ? [{ etiqueta: "Mis solicitudes asignadas", valor: asignadas.count ?? 0, href: "/compras" }] : []),
    ...(recibe ? [{ etiqueta: "Pedidos por recibir", valor: (porRecibir ?? []).length, href: "/recepciones" }] : []),
  ];

  return (
    <>
      <Encabezado titulo={`Hola, ${sesion.perfil.nombre_completo.split(" ")[0]}`} descripcion="Bienvenido al Procurement Control Center." />
      {error === "sin-permiso" && <div className="mb-6"><Aviso tipo="error">No tiene permiso para acceder a esa sección.</Aviso></div>}
      {sesion.roles.length === 0 && (
        <div className="mb-6"><Aviso>Su usuario aún no tiene roles asignados. Solicite al administrador que le asigne uno.</Aviso></div>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {indicadores.map((i) => (
          <Link key={i.etiqueta} href={i.href} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300">
            <p className="text-sm text-slate-600">{i.etiqueta}</p>
            <p className="mt-1 text-3xl font-bold text-slate-900">{i.valor}</p>
          </Link>
        ))}
      </div>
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
              La asignación a compradores y las órdenes de compra se habilitan en la fase 3.
            </p>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
