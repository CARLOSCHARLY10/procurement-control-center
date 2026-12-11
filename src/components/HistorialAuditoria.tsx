import { fechaHora } from "@/lib/fechas";
import { esRol, NOMBRE_ROL } from "@/lib/roles";

export type RegistroAuditoria = {
  id: number;
  ocurrido_en: string;
  usuario_email: string | null;
  tabla: string;
  accion: "ALTA" | "CAMBIO" | "BAJA" | "EVENTO";
  evento: string | null;
  campos_cambiados: string[] | null;
  datos_antes: Record<string, unknown> | null;
  datos_despues: Record<string, unknown> | null;
};

const NOMBRE_TABLA: Record<string, string> = {
  perfiles: "Usuario", usuario_roles: "Rol", areas: "Área", centros_costo: "Centro de costo",
  categorias_compra: "Categoría", roles: "Catálogo de roles", sesion: "Sesión",
};
const NOMBRE_ACCION = { ALTA: "Alta", CAMBIO: "Cambio", BAJA: "Baja", EVENTO: "Evento" };
const NOMBRE_EVENTO: Record<string, string> = {
  INICIO_SESION: "Inicio de sesión", CIERRE_SESION: "Cierre de sesión", CAMBIO_CLAVE: "Cambio de contraseña",
  EXPORTACION: "Exportación", DESCARGA_ADJUNTO: "Descarga de adjunto",
};

const NOMBRE_CAMPO: Record<string, string> = {
  activo: "Activo", nombre: "Nombre", nombre_completo: "Nombre", codigo: "Código", cargo: "Cargo",
  area_id: "Área", vigente_desde: "Vigente desde", vigente_hasta: "Vigente hasta", descripcion: "Descripción",
  gerencia_responsable: "Gerencia responsable", comprador_defecto_id: "Comprador por defecto", dias_atencion: "Días de atención",
};

function valor(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return String(v);
}

export function describir(r: RegistroAuditoria) {
  if (r.accion === "EVENTO") return NOMBRE_EVENTO[r.evento ?? ""] ?? r.evento ?? "Evento";
  const entidad = NOMBRE_TABLA[r.tabla] ?? r.tabla;
  if (r.accion === "ALTA") {
    const d = r.datos_despues ?? {};
    const etiqueta = (typeof d.rol === "string" && esRol(d.rol) ? NOMBRE_ROL[d.rol] : d.rol) ?? d.nombre ?? d.nombre_completo ?? d.codigo ?? "";
    return `${NOMBRE_ACCION.ALTA} de ${entidad.toLowerCase()} ${etiqueta}`.trim();
  }
  return `${NOMBRE_ACCION[r.accion]} de ${entidad.toLowerCase()}`;
}

export function HistorialAuditoria({ registros }: { registros: RegistroAuditoria[] }) {
  if (!registros.length) return <p className="text-sm text-slate-500">Sin movimientos registrados.</p>;
  return (
    <ol className="space-y-3">
      {registros.map((r) => (
        <li key={r.id} className="border-l-2 border-blue-200 pl-3 text-sm">
          <p className="font-medium text-slate-900">{describir(r)}</p>
          <p className="text-xs text-slate-500">{fechaHora(r.ocurrido_en)} · {r.usuario_email ?? "Sistema"}</p>
          {r.accion === "CAMBIO" && r.campos_cambiados && (
            <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
              {r.campos_cambiados.map((c) => (
                <li key={c}><span className="font-medium">{NOMBRE_CAMPO[c] ?? c}</span>: {valor(r.datos_antes?.[c])} → {valor(r.datos_despues?.[c])}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}
