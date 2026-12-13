"use client";
import { useState } from "react";
import { correoValido, MAX_CORREOS, separarCorreos } from "@/lib/asistente/correo";

/** Lista de correos de las personas a informar: se escriben o pegan, se validan y se pueden quitar. */
export function CorreosInformar({ valor, cambiar }: { valor: string[]; cambiar: (v: string[]) => void }) {
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);

  function agregar(entrada = texto) {
    const partes = separarCorreos(entrada);
    if (!partes.length) return;
    const validos = partes.map(correoValido);
    const malos = partes.filter((_, i) => !validos[i]);
    const nuevos = [...new Set([...valor, ...validos.filter((c): c is string => !!c)])];
    if (nuevos.length > MAX_CORREOS) { setError(`Puedes informar hasta ${MAX_CORREOS} personas.`); return; }
    cambiar(nuevos);
    setTexto(malos.join(", "));
    setError(malos.length ? `Revisa ${malos.length === 1 ? "este correo" : "estos correos"}: ${malos.join(", ")}` : null);
  }

  return (
    <div className="space-y-2">
      {valor.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Personas a informar">
          {valor.map((c) => (
            <li key={c} className="flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs text-blue-900">
              {c}
              <button type="button" aria-label={`Quitar ${c}`} className="text-blue-700 hover:text-red-700" onClick={() => cambiar(valor.filter((x) => x !== c))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input aria-label="Correo de la persona a informar" type="text" inputMode="email" autoComplete="off" maxLength={600}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          placeholder="nombre@empresa.com (puedes pegar varios)" value={texto}
          onChange={(x) => setTexto(x.target.value)}
          onKeyDown={(x) => { if (x.key === "Enter" || x.key === "," || x.key === ";") { x.preventDefault(); agregar(); } }}
          onBlur={() => texto.trim() && agregar()} />
        <button type="button" onClick={() => agregar()} disabled={valor.length >= MAX_CORREOS}
          className="shrink-0 rounded-lg border border-blue-600 px-3 py-2 text-sm font-medium text-blue-700 disabled:opacity-40">Agregar</button>
      </div>
      {error && <p role="alert" className="text-xs text-red-700">⚠️ {error}</p>}
      <p className="text-xs text-slate-500">Solo se envía a correos de la empresa (usuarios de la plataforma o del dominio corporativo). Los demás se omiten y quedan registrados.</p>
    </div>
  );
}
