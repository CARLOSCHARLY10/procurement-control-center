import type { ReactNode } from "react";

export function PantallaAcceso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">Grupo Consenso</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Procurement Control Center</h1>
          <p className="mt-2 text-sm text-slate-600">{titulo}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">{children}</div>
      </div>
    </main>
  );
}
