import { Etiqueta } from "@/components/ui";

/** Marcas para Compras y aprobadores: licitación, posible fraccionamiento y valor por determinar. */
export function MarcaLicitacion({ licitacion, alerta, conocimiento }: { licitacion?: string | null; alerta?: boolean | null; conocimiento?: string | null }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {licitacion === "REQUIERE" && <Etiqueta color="rojo">Licitación</Etiqueta>}
      {alerta && <Etiqueta color="rojo">Posible fraccionamiento</Etiqueta>}
      {(conocimiento === "DESCONOCIDO" || conocimiento === "EVALUACION") && <Etiqueta>Valor por determinar</Etiqueta>}
    </span>
  );
}
