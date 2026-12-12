import { Tarjeta } from "@/components/ui";

type Ficha = {
  descripcion: string; alcance: string | null; especificaciones: string | null; criterios_aceptacion: string | null;
  lugar_entrega: string | null; marca_referencia: string | null; acepta_equivalentes: boolean; garantia_requerida: string | null;
  requiere_instalacion: boolean; requiere_capacitacion: boolean; normas_requisitos: string | null; contacto_tecnico: string | null;
};

/** Ficha técnica del requerimiento, tal como la llenó el solicitante. */
export function FichaTecnica({ s }: { s: Ficha }) {
  const filas: [string, string | null][] = [
    ["Necesidad", s.descripcion],
    ["Especificaciones técnicas", s.especificaciones],
    ["Alcance", s.alcance],
    ["Marca o modelo de referencia", s.marca_referencia ? `${s.marca_referencia}${s.acepta_equivalentes ? " (acepta equivalentes)" : " (sin equivalentes)"}` : null],
    ["Criterios de aceptación", s.criterios_aceptacion],
    ["Garantía requerida", s.garantia_requerida],
    ["Normas o requisitos", s.normas_requisitos],
    ["Servicios adicionales", [s.requiere_instalacion && "Instalación o puesta en marcha", s.requiere_capacitacion && "Capacitación"].filter(Boolean).join(" · ") || null],
    ["Lugar de entrega", s.lugar_entrega],
    ["Contacto técnico", s.contacto_tecnico],
  ];
  const faltan = [s.especificaciones, s.criterios_aceptacion, s.lugar_entrega].filter((v) => !v).length;
  return (
    <Tarjeta titulo="Ficha técnica">
      {faltan > 0 && <p className="mb-3 text-sm text-amber-800">Faltan {faltan} campo{faltan > 1 ? "s" : ""} obligatorio{faltan > 1 ? "s" : ""} para poder enviarla.</p>}
      <dl className="divide-y divide-slate-100 text-sm">
        {filas.filter(([, v]) => v).map(([t, v]) => (
          <div key={t} className="grid gap-1 py-2 sm:grid-cols-3">
            <dt className="text-slate-500">{t}</dt>
            <dd className="whitespace-pre-line sm:col-span-2">{v}</dd>
          </div>
        ))}
      </dl>
    </Tarjeta>
  );
}
