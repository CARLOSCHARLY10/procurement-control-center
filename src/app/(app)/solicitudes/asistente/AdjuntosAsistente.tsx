"use client";
import { useEffect, useRef, useState } from "react";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { confirmarAdjunto, describirAdjunto, prepararAdjunto, quitarAdjunto } from "@/app/(app)/adjuntos/acciones";
import { tamanoLegible, TIPOS_ARCHIVO } from "@/lib/compras";
import { ACEPTA, tipoDeArchivo, validarArchivo } from "@/lib/archivos";
import { TIPOS_DOCUMENTO } from "@/lib/asistente/catalogo";
import { adjuntosDelBorrador, type AdjuntoAsistente } from "./acciones";

type EnCola = { clave: string; nombre: string; tipo: string; tamano: number; estado: "validando" | "subiendo" | "verificando" | "error"; error?: string };

const tipoSugerido = (mime: string) => (mime.startsWith("image/") ? "FOTOGRAFIA" : "OTRO");
const icono = (mime: string) => (mime.startsWith("image/") ? "🖼️" : mime === "application/pdf" ? "📕" : mime.includes("sheet") || mime.includes("excel") || mime === "text/csv" ? "📗" : mime.includes("word") ? "📘" : "📄");

/**
 * Adjuntos del asistente: varios archivos, arrastrar y soltar, cámara del móvil,
 * descripción por archivo, quitar o reemplazar antes de enviar. Cada archivo se
 * guarda en el almacenamiento privado, ligado al borrador, con autor y fecha.
 */
const tiposDe = (l: AdjuntoAsistente[]) => l.map((x) => x.tipo_documento ?? "OTRO");

export function AdjuntosAsistente({ solicitudId, alCambiar }: { solicitudId: string; alCambiar: (n: number, tipos: string[]) => void }) {
  const [lista, setLista] = useState<AdjuntoAsistente[]>([]);
  const [cola, setCola] = useState<EnCola[]>([]);
  const [rechazos, setRechazos] = useState<string[]>([]);
  const [arrastrando, setArrastrando] = useState(false);
  const [reemplazar, setReemplazar] = useState<AdjuntoAsistente | null>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const camara = useRef<HTMLInputElement>(null);

  async function recargar() {
    const l = await adjuntosDelBorrador(solicitudId);
    setLista(l);
    alCambiar(l.length, tiposDe(l));
  }
  useEffect(() => {
    let vigente = true;
    adjuntosDelBorrador(solicitudId).then((l) => { if (vigente) { setLista(l); alCambiar(l.length, tiposDe(l)); } });
    return () => { vigente = false; };
  }, [solicitudId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function subirUno(archivo: File, previo?: AdjuntoAsistente) {
    const clave = `${archivo.name}-${archivo.size}-${Math.random()}`;
    const tipo = tipoDeArchivo(archivo.name, archivo.type);
    const actualizar = (c: Partial<EnCola>) => setCola((q) => q.map((x) => (x.clave === clave ? { ...x, ...c } : x)));
    setCola((q) => [...q, { clave, nombre: archivo.name, tipo, tamano: archivo.size, estado: "validando" }]);
    try {
      const reserva = await prepararAdjunto({
        entidad: "SOLICITUD", registroId: solicitudId, nombre: archivo.name, tipo, tamano: archivo.size,
        descripcion: previo?.descripcion ?? undefined, tipoDocumento: previo?.tipo_documento ?? tipoSugerido(tipo),
      });
      if (reserva.error || !reserva.id || !reserva.ruta) throw new Error(reserva.error ?? "No se pudo preparar la carga.");
      actualizar({ estado: "subiendo" });
      const { error } = await crearClienteNavegador().storage.from("adjuntos").upload(reserva.ruta, archivo, { contentType: tipo, upsert: false });
      if (error) throw new Error("No se pudo subir el archivo. Revise su conexión e intente nuevamente.");
      actualizar({ estado: "verificando" });
      const c = await confirmarAdjunto(reserva.id, `/solicitudes/${solicitudId}`);
      if (c.error) throw new Error(c.error);
      if (previo) await quitarAdjunto(previo.id);
      setCola((q) => q.filter((x) => x.clave !== clave));
      await recargar();
    } catch (e) {
      actualizar({ estado: "error", error: e instanceof Error ? e.message : "No se pudo subir el archivo." });
    }
  }

  function agregar(archivos: FileList | File[] | null) {
    if (!archivos?.length) return;
    const nuevosRechazos: string[] = [];
    const validos: File[] = [];
    for (const a of Array.from(archivos)) {
      const error = validarArchivo(a.name, tipoDeArchivo(a.name, a.type), a.size);
      if (error) nuevosRechazos.push(error); else validos.push(a);
    }
    setRechazos(nuevosRechazos);
    const previo = reemplazar;
    setReemplazar(null);
    if (previo && validos[0]) return subirUno(validos[0], previo);
    validos.forEach((a) => subirUno(a));
  }

  async function guardarDescripcion(a: AdjuntoAsistente, cambios: Partial<AdjuntoAsistente>) {
    const nuevo = { ...a, ...cambios };
    const nueva = lista.map((x) => (x.id === a.id ? nuevo : x));
    setLista(nueva);
    alCambiar(nueva.length, tiposDe(nueva));
    await describirAdjunto(a.id, nuevo.descripcion ?? "", nuevo.tipo_documento ?? "OTRO");
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); agregar(e.dataTransfer.files); }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition ${arrastrando ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50"}`}
      >
        <p className="text-3xl" aria-hidden>📎</p>
        <p className="mt-2 text-sm font-medium text-slate-800">{reemplazar ? `Elige el archivo que reemplazará a "${reemplazar.nombre_archivo}"` : "Arrastra tus archivos aquí"}</p>
        <p className="text-xs text-slate-500">PDF, Word, Excel, JPG, JPEG o PNG · hasta 10 MB cada uno · puedes subir varios a la vez</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => entrada.current?.click()} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-800">
            Seleccionar archivos
          </button>
          <button type="button" onClick={() => camara.current?.click()} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
            📷 Tomar o elegir fotografía
          </button>
          {reemplazar && <button type="button" onClick={() => setReemplazar(null)} className="text-sm text-slate-600 underline">Cancelar reemplazo</button>}
        </div>
        <input ref={entrada} type="file" multiple={!reemplazar} accept={ACEPTA} className="sr-only" aria-label="Seleccionar archivos"
          onChange={(e) => { agregar(e.target.files); e.target.value = ""; }} />
        <input ref={camara} type="file" accept="image/jpeg,image/png" capture="environment" className="sr-only" aria-label="Tomar fotografía"
          onChange={(e) => { agregar(e.target.files); e.target.value = ""; }} />
      </div>

      {rechazos.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p className="font-medium">Estos archivos no se adjuntaron:</p>
          <ul className="mt-1 list-disc pl-5">{rechazos.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="mt-1 text-xs">Por seguridad no se aceptan programas, comprimidos ni otros formatos.</p>
        </div>
      )}

      {(cola.length > 0 || lista.length > 0) && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white" aria-label="Archivos adjuntos">
          {cola.map((c) => (
            <li key={c.clave} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="text-2xl" aria-hidden>{icono(c.tipo)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{c.nombre}</p>
                <p className="text-xs text-slate-500">{TIPOS_ARCHIVO[c.tipo] ?? c.tipo} · {tamanoLegible(c.tamano)}</p>
                {c.error && <p className="text-xs text-red-700">{c.error}</p>}
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${c.estado === "error" ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}>
                {{ validando: "Validando…", subiendo: "Subiendo…", verificando: "Verificando contenido…", error: "Error" }[c.estado]}
              </span>
              {c.estado === "error" && <button type="button" className="text-xs text-slate-600 underline" onClick={() => setCola((q) => q.filter((x) => x.clave !== c.clave))}>Quitar</button>}
            </li>
          ))}
          {lista.map((a) => (
            <li key={a.id} className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-[auto_1fr_auto] sm:items-start">
              <span className="text-2xl" aria-hidden>{icono(a.tipo_mime)}</span>
              <div className="min-w-0 space-y-2">
                <div>
                  <a href={`/adjuntos/${a.id}`} target="_blank" rel="noopener" className="font-medium text-blue-800 hover:underline">{a.nombre_archivo}</a>
                  <p className="text-xs text-slate-500">{TIPOS_ARCHIVO[a.tipo_mime] ?? a.tipo_mime} · {tamanoLegible(a.tamano_bytes)} · <span className="text-emerald-700">✓ Cargado</span></p>
                </div>
                <div className="grid gap-2 sm:grid-cols-[180px_1fr]">
                  <select aria-label={`Tipo de documento de ${a.nombre_archivo}`} value={a.tipo_documento ?? "OTRO"} onChange={(e) => guardarDescripcion(a, { tipo_documento: e.target.value })}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs">
                    {TIPOS_DOCUMENTO.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input aria-label={`Descripción de ${a.nombre_archivo}`} defaultValue={a.descripcion ?? ""} maxLength={300}
                    placeholder="Descripción opcional. Ej.: Fotografía del equipo que necesitamos reemplazar"
                    onBlur={(e) => e.target.value !== (a.descripcion ?? "") && guardarDescripcion(a, { descripcion: e.target.value })}
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                </div>
              </div>
              <div className="flex gap-3 text-xs sm:flex-col sm:items-end">
                <button type="button" className="text-blue-700 hover:underline" onClick={() => { setReemplazar(a); entrada.current?.click(); }}>Reemplazar</button>
                <button type="button" className="text-red-700 hover:underline" onClick={async () => { await quitarAdjunto(a.id); await recargar(); }}>Eliminar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {lista.length === 0 && cola.length === 0 && <p className="text-sm text-slate-500">Aún no has adjuntado archivos. Es opcional, pero ayuda mucho a Compras.</p>}
    </div>
  );
}
