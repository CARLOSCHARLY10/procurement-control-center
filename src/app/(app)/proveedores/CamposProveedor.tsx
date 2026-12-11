import { Campo, Entrada, Selector } from "@/components/ui";
import { TIPOS_IDENTIFICACION } from "@/lib/compras";

export type DatosProveedor = {
  tipo_identificacion: string; identificacion: string; razon_social: string; nombre_comercial: string | null;
  contacto: string | null; email: string | null; telefono: string | null; direccion: string | null; ciudad: string | null; observaciones: string | null;
};

export function CamposProveedor({ p }: { p?: DatosProveedor }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Tipo de identificación">
        <Selector name="tipo_identificacion" defaultValue={p?.tipo_identificacion ?? "RUC"}>
          {Object.entries(TIPOS_IDENTIFICACION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Selector>
      </Campo>
      <Campo etiqueta="Identificación"><Entrada name="identificacion" defaultValue={p?.identificacion} required maxLength={20} /></Campo>
      <div className="sm:col-span-2"><Campo etiqueta="Razón social"><Entrada name="razon_social" defaultValue={p?.razon_social} required maxLength={200} /></Campo></div>
      <Campo etiqueta="Nombre comercial"><Entrada name="nombre_comercial" defaultValue={p?.nombre_comercial ?? ""} maxLength={200} /></Campo>
      <Campo etiqueta="Persona de contacto"><Entrada name="contacto" defaultValue={p?.contacto ?? ""} maxLength={120} /></Campo>
      <Campo etiqueta="Correo"><Entrada name="email" type="email" defaultValue={p?.email ?? ""} maxLength={200} /></Campo>
      <Campo etiqueta="Teléfono"><Entrada name="telefono" defaultValue={p?.telefono ?? ""} maxLength={40} /></Campo>
      <Campo etiqueta="Ciudad"><Entrada name="ciudad" defaultValue={p?.ciudad ?? ""} maxLength={80} /></Campo>
      <Campo etiqueta="Dirección"><Entrada name="direccion" defaultValue={p?.direccion ?? ""} maxLength={300} /></Campo>
      <div className="sm:col-span-2"><Campo etiqueta="Observaciones"><Entrada name="observaciones" defaultValue={p?.observaciones ?? ""} maxLength={2000} /></Campo></div>
    </div>
  );
}
