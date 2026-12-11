import { Boton } from "@/components/ui";

/** Botón que activa o desactiva un registro mediante una acción de servidor. */
export function BotonEstado({ id, activo, accion }: { id: string; activo: boolean; accion: (formData: FormData) => Promise<void> }) {
  return (
    <form action={accion}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="activo" value={activo ? "false" : "true"} />
      <Boton variante={activo ? "peligro" : "secundario"} className="px-2 py-1 text-xs">
        {activo ? "Desactivar" : "Activar"}
      </Boton>
    </form>
  );
}
