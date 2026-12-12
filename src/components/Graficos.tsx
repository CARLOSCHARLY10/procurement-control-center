import { dinero } from "@/lib/solicitudes";

/**
 * Gráficos de una sola serie (un solo color: magnitud), sin librerías.
 * Barras finas con extremo redondeado, valor al final de la barra, ayuda al pasar
 * el cursor y tabla equivalente para lectores de pantalla o impresión.
 */
export type Dato = { nombre: string; monto: number; oc: number };

const COLOR = "#257de0";

function Ayuda({ d }: { d: Dato }) {
  return (
    <span role="tooltip" className="pointer-events-none absolute -top-9 left-0 z-10 hidden whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 shadow-md group-hover:block group-focus:block">
      <strong>{d.nombre}</strong> · {dinero(d.monto)} · {d.oc} {d.oc === 1 ? "OC" : "OC"}
    </span>
  );
}

function TablaDatos({ datos, columna }: { datos: Dato[]; columna: string }) {
  return (
    <details className="mt-3 text-xs text-slate-600 print:hidden">
      <summary className="cursor-pointer">Ver como tabla</summary>
      <table className="mt-2 w-full text-left">
        <thead><tr><th className="py-1 font-medium">{columna}</th><th className="py-1 text-right font-medium">Monto</th><th className="py-1 text-right font-medium">OC</th></tr></thead>
        <tbody>{datos.map((d) => <tr key={d.nombre} className="border-t border-slate-100"><td className="py-1">{d.nombre}</td><td className="py-1 text-right">{dinero(d.monto)}</td><td className="py-1 text-right">{d.oc}</td></tr>)}</tbody>
      </table>
    </details>
  );
}

export function BarrasHorizontales({ datos, columna }: { datos: Dato[]; columna: string }) {
  if (!datos.length) return <p className="text-sm text-slate-500">Sin órdenes de compra en el periodo.</p>;
  const max = Math.max(...datos.map((d) => d.monto), 1);
  return (
    <div>
      <ul className="space-y-2" aria-label={`Monto por ${columna.toLowerCase()}`}>
        {datos.map((d) => (
          <li key={d.nombre} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-sm">
            <span className="truncate text-slate-700" title={d.nombre}>{d.nombre}</span>
            <div className="group relative flex items-center gap-2 outline-none" tabIndex={0} aria-label={`${d.nombre}: ${dinero(d.monto)}, ${d.oc} OC`}>
              <div className="h-4 rounded-r" style={{ width: `${Math.max((d.monto / max) * 75, 0.5)}%`, background: COLOR }} />
              <span className="whitespace-nowrap text-xs text-slate-700">{dinero(d.monto)}</span>
              <Ayuda d={d} />
            </div>
          </li>
        ))}
      </ul>
      <TablaDatos datos={datos} columna={columna} />
    </div>
  );
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

export function ColumnasMensuales({ datos }: { datos: { mes: string; monto: number; oc: number }[] }) {
  if (!datos.length) return <p className="text-sm text-slate-500">Sin órdenes de compra en el periodo.</p>;
  const max = Math.max(...datos.map((d) => d.monto), 1);
  const filas = datos.map((d) => ({ nombre: nombreMes(d.mes), monto: d.monto, oc: d.oc }));
  return (
    <div>
      <div className="flex h-48 items-end gap-[2px] border-b border-slate-300" aria-label="Monto en OC por mes">
        {filas.map((d) => (
          <div key={d.nombre} className="group relative flex h-full flex-1 flex-col items-center justify-end outline-none" tabIndex={0} aria-label={`${d.nombre}: ${dinero(d.monto)}, ${d.oc} OC`}>
            <span className="mb-1 whitespace-nowrap text-[10px] text-slate-600">{d.monto >= max * 0.15 ? Math.round(d.monto).toLocaleString("es-EC") : ""}</span>
            <div className="w-full max-w-6 rounded-t" style={{ height: `${Math.max((d.monto / max) * 85, 1)}%`, background: COLOR }} />
            <Ayuda d={d} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px]">
        {filas.map((d) => <span key={d.nombre} className="flex-1 text-center text-[10px] text-slate-500">{d.nombre}</span>)}
      </div>
      <TablaDatos datos={filas} columna="Mes" />
    </div>
  );
}
