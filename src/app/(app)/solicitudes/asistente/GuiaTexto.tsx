"use client";
import { useEffect, useState } from "react";
import type { NecesidadTipo } from "@/lib/asistente/catalogo";
import { componerPlantilla, evaluarTexto, NOMBRE_NIVEL, partesPlantilla, plantillaPara, type CampoTexto, type NivelTexto } from "@/lib/asistente/calidad";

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

/** Guía por partes: una casilla corta por cada espacio; arma el texto sin que haya que borrar nada. */
function GuiaPorPartes({ plantilla, usar, cerrar }: { plantilla: string; usar: (v: string) => void; cerrar: () => void }) {
  const partes = partesPlantilla(plantilla);
  const huecos = partes.filter((p) => "etiqueta" in p);
  const [valores, setValores] = useState<string[]>(() => huecos.map(() => ""));
  const texto = componerPlantilla(partes, valores);
  let i = 0;
  const vista = partes.map((p) => ("texto" in p ? p.texto : (valores[i++] || "…"))).join("");
  return (
    <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3" data-guia>
      <p className="text-xs font-medium text-blue-900">Responde estas preguntas cortas y armamos el texto por ti:</p>
      {huecos.map((h, j) => "etiqueta" in h && (
        <label key={j} className="block text-xs text-slate-700">
          <span className="font-medium first-letter:uppercase">{h.etiqueta}</span>
          <input aria-label={`Guía: ${h.etiqueta}`} className="mt-0.5 block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm" maxLength={300}
            placeholder={h.ejemplo ? `Ej.: ${h.ejemplo}` : undefined} value={valores[j]}
            onChange={(x) => setValores((v) => v.map((y, k) => (k === j ? x.target.value : y)))} />
        </label>
      ))}
      <p className="whitespace-pre-line text-xs text-slate-600"><span className="font-medium">Así quedará:</span> {vista}</p>
      <div className="flex gap-3">
        <button type="button" disabled={!texto} onClick={() => { usar(texto!); cerrar(); }} className="rounded-md bg-blue-700 px-3 py-1 text-xs font-medium text-white disabled:opacity-40">Usar este texto</button>
        <button type="button" onClick={cerrar} className="text-xs text-slate-600 underline">Cancelar</button>
      </div>
    </div>
  );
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
  const [guia, setGuia] = useState(false);
  const plantilla = plantillaPara(campo, necesidad);
  if (guia && plantilla) return <GuiaPorPartes plantilla={plantilla} usar={aplicar} cerrar={() => setGuia(false)} />;
  if (!valor.trim()) {
    if (!plantilla || compacto) return null;
    return (
      <button type="button" onClick={() => setGuia(true)} className="text-xs font-medium text-blue-700 hover:underline">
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
      {plantilla && (c.nivel === "general" || c.nivel === "ilegible" || c.nivel === "evasivo" || c.nivel === "plantilla") && (
        <button type="button" className="text-xs font-medium text-blue-700 underline" onClick={() => setGuia(true)}>✍️ Escribirlo con una guía (reemplaza tu texto)</button>
      )}
    </div>
  );
}
