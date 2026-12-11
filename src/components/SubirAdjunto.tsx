"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { crearClienteNavegador } from "@/lib/supabase/client";
import { confirmarAdjunto, prepararAdjunto } from "@/app/(app)/adjuntos/acciones";
import { TAMANO_MAXIMO, TIPOS_ARCHIVO, type EntidadAdjunto } from "@/lib/compras";
import { Aviso } from "@/components/ui";

/**
 * Sube un archivo directo al almacenamiento privado con la sesión del usuario.
 * La base de datos reserva la ruta solo si el usuario tiene permiso, y el bucket
 * solo acepta archivos en rutas reservadas para él.
 */
export function SubirAdjunto({ entidad, registroId, pagina }: { entidad: EntidadAdjunto; registroId: string; pagina: string }) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<{ tipo: "info" | "error" | "exito"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function subir(archivo: File) {
    if (!(archivo.type in TIPOS_ARCHIVO)) return setEstado({ tipo: "error", texto: "Tipo de archivo no permitido. Use PDF, imagen, Word, Excel o texto." });
    if (archivo.size > TAMANO_MAXIMO) return setEstado({ tipo: "error", texto: "El archivo debe pesar como máximo 10 MB." });
    setOcupado(true);
    setEstado({ tipo: "info", texto: `Subiendo ${archivo.name}…` });
    try {
      const reserva = await prepararAdjunto({ entidad, registroId, nombre: archivo.name, tipo: archivo.type, tamano: archivo.size });
      if (reserva.error || !reserva.id || !reserva.ruta) throw new Error(reserva.error ?? "No se pudo preparar la carga.");
      const { error } = await crearClienteNavegador().storage.from("adjuntos").upload(reserva.ruta, archivo, { contentType: archivo.type, upsert: false });
      if (error) throw new Error("No se pudo subir el archivo. Intente nuevamente.");
      const confirmacion = await confirmarAdjunto(reserva.id, pagina);
      if (confirmacion.error) throw new Error(confirmacion.error);
      setEstado({ tipo: "exito", texto: `${archivo.name} adjuntado.` });
      router.refresh();
    } catch (e) {
      setEstado({ tipo: "error", texto: e instanceof Error ? e.message : "No se pudo subir el archivo." });
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      {estado && <Aviso tipo={estado.tipo}>{estado.texto}</Aviso>}
      <label className="inline-flex cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
        {ocupado ? "Subiendo…" : "Adjuntar archivo"}
        <input
          ref={entrada}
          type="file"
          className="sr-only"
          aria-label="Adjuntar archivo"
          disabled={ocupado}
          accept={Object.keys(TIPOS_ARCHIVO).join(",")}
          onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])}
        />
      </label>
      <p className="text-xs text-slate-500">PDF, imagen, Word, Excel o texto · máximo 10 MB.</p>
    </div>
  );
}
