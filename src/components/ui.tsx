import type { ComponentProps, ReactNode } from "react";

export function Tarjeta({ titulo, children, acciones }: { titulo?: string; children: ReactNode; acciones?: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      {(titulo || acciones) && (
        <div className="mb-4 flex items-center justify-between gap-4">
          {titulo && <h2 className="text-base font-semibold text-slate-900">{titulo}</h2>}
          {acciones}
        </div>
      )}
      {children}
    </section>
  );
}

export function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-slate-700">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-xs text-slate-500">{ayuda}</span>}
    </label>
  );
}

const claseInput =
  "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100";

export function Entrada(props: ComponentProps<"input">) {
  return <input {...props} className={`${claseInput} ${props.className ?? ""}`} />;
}

export function Selector(props: ComponentProps<"select">) {
  return <select {...props} className={`${claseInput} ${props.className ?? ""}`} />;
}

export function Boton({ variante = "primario", ...props }: ComponentProps<"button"> & { variante?: "primario" | "secundario" | "peligro" }) {
  const estilos = {
    primario: "bg-blue-700 text-white hover:bg-blue-800",
    secundario: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    peligro: "border border-red-300 bg-white text-red-700 hover:bg-red-50",
  }[variante];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${estilos} ${props.className ?? ""}`}
    />
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "error" | "exito"; children: ReactNode }) {
  const estilos = {
    info: "border-blue-200 bg-blue-50 text-blue-900",
    error: "border-red-200 bg-red-50 text-red-900",
    exito: "border-emerald-200 bg-emerald-50 text-emerald-900",
  }[tipo];
  return <div role={tipo === "error" ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${estilos}`}>{children}</div>;
}

export function Etiqueta({ children, color = "gris" }: { children: ReactNode; color?: "gris" | "verde" | "rojo" | "azul" }) {
  const estilos = {
    gris: "bg-slate-100 text-slate-700",
    verde: "bg-emerald-100 text-emerald-800",
    rojo: "bg-red-100 text-red-800",
    azul: "bg-blue-100 text-blue-800",
  }[color];
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${estilos}`}>{children}</span>;
}

export function Tabla({ columnas, children, vacio }: { columnas: string[]; children: ReactNode; vacio?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr>
            {columnas.map((c) => (
              <th key={c} scope="col" className="px-4 py-2 text-left font-medium text-slate-600">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {vacio ? (
            <tr><td colSpan={columnas.length} className="px-4 py-6 text-center text-slate-500">Sin registros</td></tr>
          ) : children}
        </tbody>
      </table>
    </div>
  );
}

export function Celda({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-2 align-top text-slate-800 ${className ?? ""}`}>{children}</td>;
}
