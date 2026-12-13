"use client";
import { useEffect, useState } from "react";
import type { NecesidadTipo } from "@/lib/asistente/catalogo";
import { evaluarTexto, NOMBRE_NIVEL, plantillaPara, type CampoTexto, type NivelTexto } from "@/lib/asistente/calidad";

const COLOR: Record<NivelTexto, { barra: string; texto: string }> = {
  vacio: { barra: "bg-slate-300", texto: "text-slate-600" },
  ilegible: { barra: "bg-red-600", texto: "text-red-800" },
  evasivo: { barra: "bg-red-600", texto: "text-red-800" },
  plantilla: { barra: "bg-red-600", texto: "text-red-800" },
  general: { barra: "bg-amber-500", texto: "text-amber-900" },
  aceptable: { barra: "bg-blue-600", texto: "text-blue-900" },
  clara: { barra: "bg-emerald-600", texto: "text-emerald-800" },
};

/** Espera a que el solicitante deje de escribir para no interrumpirlo con avisos a cada letra. */
function useDiferido(valor: string, ms = 500) {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}

/**
 * Guía y control de calidad bajo un campo de texto libre: botón para escribir con una guía, indicador de calidad,
 * qué falta para que el texto sea claro y una redacción ordenada que el solicitante decide si aplica.
 * `compacto`: solo avisa cuando el texto no se entiende (para campos cortos como ubicación o usuarios).
 */
export function GuiaTexto({ valor, campo, necesidad = "", obligatorio = true, aplicar, compacto }: {
  valor: string; campo: CampoTexto; necesidad?: NecesidadTipo | ""; obligatorio?: boolean; aplicar: (v: string) => void; compacto?: boolean;
}) {
  const diferido = useDiferido(valor);
  const plantilla = plantillaPara(campo, necesidad);
  if (!valor.trim()) {
    if (!plantilla || compacto) return null;
    return (
      <button type="button" onClick={() => aplicar(plantilla)} className="text-xs font-medium text-blue-700 hover:underline">
        ✍️ Escribir con una guía
      </button>
    );
  }
  const c = evaluarTexto(diferido, campo, necesidad, obligatorio);
  if (!diferido.trim() || (compacto && !c.bloquea)) return null;
  const color = COLOR[c.nivel];
  return (
    <div className="space-y-1.5 rounded-lg bg-slate-50 px-3 py-2" aria-live="polite" data-calidad={c.nivel}>
      {!compacto && (
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200" aria-hidden>
            <div className={`h-full ${color.barra} transition-all`} style={{ width: `${c.puntaje}%` }} />
          </div>
          <span className={`text-xs font-semibold ${color.texto}`}>Claridad: {NOMBRE_NIVEL[c.nivel]}</span>
        </div>
      )}
      <p className={`text-xs ${color.texto}`}>{c.bloquea ? "⚠️ " : ""}{c.mensaje}</p>
      {c.consejos.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-slate-700">
          {c.consejos.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      {c.sugerencia && !c.bloquea && (
        <div className="text-xs text-slate-700">
          <span className="font-medium">Redacción ordenada:</span> <span className="italic">«{c.sugerencia}»</span>{" "}
          <button type="button" className="font-medium text-blue-700 underline" onClick={() => aplicar(c.sugerencia!)}>Usar esta redacción</button>
          <span className="block text-[11px] text-slate-500">Solo corrige espacios, mayúsculas, puntuación y abreviaturas. No agrega información.</span>
        </div>
      )}
      {plantilla && (c.nivel === "general" || c.nivel === "ilegible" || c.nivel === "evasivo") && (
        <details className="text-xs">
          <summary className="cursor-pointer font-medium text-blue-700">Ver una guía para escribirlo</summary>
          <p className="mt-1 whitespace-pre-line text-slate-700">{plantilla}</p>
          <button type="button" className="mt-1 font-medium text-blue-700 underline" onClick={() => aplicar(plantilla)}>Reemplazar mi texto por la guía</button>
        </details>
      )}
    </div>
  );
}
