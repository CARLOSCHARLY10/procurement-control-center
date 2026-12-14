"use client";
import { useEffect, useState } from "react";

type EventoInstalacion = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Registra el service worker y ofrece instalar la app en el teléfono (Android/Chrome) o explica cómo en iPhone. */
export function InstalarApp({ compacto = false }: { compacto?: boolean }) {
  const [evento, setEvento] = useState<EventoInstalacion | null>(null);
  const [ios, setIos] = useState(false);
  const [instalada, setInstalada] = useState(true);
  const [ayuda, setAyuda] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    const t = setTimeout(() => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setInstalada(standalone);
      setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    }, 0);
    const alOfrecer = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalacion); };
    const alInstalar = () => { setInstalada(true); setEvento(null); };
    window.addEventListener("beforeinstallprompt", alOfrecer);
    window.addEventListener("appinstalled", alInstalar);
    return () => { clearTimeout(t); window.removeEventListener("beforeinstallprompt", alOfrecer); window.removeEventListener("appinstalled", alInstalar); };
  }, []);

  if (instalada || (!evento && !ios)) return null;
  const clase = compacto
    ? "text-xs font-medium text-blue-700 hover:underline"
    : "inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100";
  return (
    <div className="space-y-2" data-instalar-app>
      <button type="button" className={clase}
        onClick={async () => { if (evento) { await evento.prompt(); await evento.userChoice; setEvento(null); } else setAyuda((v) => !v); }}>
        📲 Instalar la app en el teléfono
      </button>
      {ayuda && ios && (
        <p className="rounded-lg bg-slate-100 p-2 text-xs text-slate-700">En iPhone: abre esta página en Safari, toca <strong>Compartir</strong> (el cuadrado con la flecha) y elige <strong>«Agregar a inicio»</strong>.</p>
      )}
    </div>
  );
}
