import type { Metadata } from "next";
import { exigirSesion, tieneAlguno } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { dinero, TIPOS_APROBADOR } from "@/lib/solicitudes";
import { Encabezado } from "@/components/Encabezado";
import { Aviso, Campo, Celda, Entrada, Etiqueta, Selector, Tabla, Tarjeta } from "@/components/ui";
import { FormularioCatalogo } from "@/components/FormularioCatalogo";
import { BotonEstado } from "@/components/BotonEstado";
import { cambiarEstadoRegla, cambiarFlujo, crearRegla } from "./acciones";
import { BotonEnvio } from "@/components/BotonEnvio";

export const metadata: Metadata = { title: "Reglas de aprobación" };

type Regla = {
  id: string; nombre: string; nivel: number; monto_desde: number; monto_hasta: number | null; tipo_aprobador: keyof typeof TIPOS_APROBADOR; activo: boolean;
  area: { nombre: string } | null; categoria: { nombre: string } | null; aprobador: { nombre_completo: string } | null;
};

export default async function PaginaReglas() {
  const sesion = await exigirSesion();
  const esAdmin = tieneAlguno(sesion, ["ADMIN"]);
  const supabase = await crearClienteServidor();
  const [{ data }, { data: areas }, { data: categorias }, { data: aprobadores }, { data: config }] = await Promise.all([
    supabase.from("reglas_aprobacion").select("id, nombre, nivel, monto_desde, monto_hasta, tipo_aprobador, activo, area:areas(nombre), categoria:categorias_compra(nombre), aprobador:perfiles(nombre_completo)").order("activo", { ascending: false }).order("nivel").order("monto_desde"),
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.from("categorias_compra").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.from("usuario_roles").select("usuario_id, perfiles!inner(nombre_completo, activo)").in("rol", ["APROBADOR", "JEFATURA"]).eq("activo", true).eq("perfiles.activo", true),
    supabase.from("configuracion_flujo").select("aprobacion_por_analista").maybeSingle(),
  ]);
  const porAnalista = config?.aprobacion_por_analista ?? true;
  const reglas = (data ?? []) as unknown as Regla[];
  const personas = Array.from(new Map(((aprobadores ?? []) as unknown as { usuario_id: string; perfiles: { nombre_completo: string } }[]).map((a) => [a.usuario_id, a.perfiles.nombre_completo])));

  return (
    <>
      <Encabezado titulo="Reglas de aprobación" descripcion="Definen cuántos niveles de aprobación necesita una solicitud según área, categoría y monto." />
      <div className="mb-6 space-y-3">
        <Tarjeta titulo="Quién aprueba las solicitudes">
          <div className="space-y-3 text-sm" data-flujo={porAnalista ? "ANALISTA" : "REGLAS"}>
            {porAnalista ? (
              <p><Etiqueta color="verde">Analista de Compras</Etiqueta> Al enviarse, cada solicitud la revisa y aprueba el Analista de Compras por defecto de su categoría (o el que asigne la Jefatura). Aprobada, pasa directo a gestión de compra. Las reglas de abajo no se aplican mientras esté activo, pero se conservan.</p>
            ) : (
              <p><Etiqueta color="azul">Aprobadores por reglas</Etiqueta> Cada solicitud pasa por los niveles de aprobación de las reglas de abajo y luego la Jefatura asigna el analista.</p>
            )}
            <p className="text-xs text-slate-500">Las solicitudes ya enviadas terminan con el flujo con el que se enviaron.</p>
            {esAdmin && (
              <form action={cambiarFlujo}>
                <input type="hidden" name="por_analista" value={porAnalista ? "false" : "true"} />
                <BotonEnvio variante="secundario" textoEnviando="Cambiando…">{porAnalista ? "Volver a aprobadores por reglas" : "Activar aprobación por el Analista de Compras"}</BotonEnvio>
              </form>
            )}
          </div>
        </Tarjeta>
        <Aviso>
          Al enviar una solicitud se toma, para cada nivel, la regla activa más específica que coincida con su área, categoría y monto.
          Si ninguna regla aplica, se exige un nivel: el Aprobador del área. Quien aprueba un nivel no puede aprobar otro nivel de la misma solicitud.
        </Aviso>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Tabla columnas={esAdmin ? ["Nivel", "Regla", "Aplica a", "Monto (USD)", "Aprueba", "Estado", ""] : ["Nivel", "Regla", "Aplica a", "Monto (USD)", "Aprueba", "Estado"]} vacio={!reglas.length}>
            {reglas.map((r) => (
              <tr key={r.id}>
                <Celda>{r.nivel}</Celda>
                <Celda>{r.nombre}</Celda>
                <Celda className="text-xs">{r.area?.nombre ?? "Todas las áreas"}<br />{r.categoria?.nombre ?? "Todas las categorías"}</Celda>
                <Celda className="whitespace-nowrap text-xs">desde {dinero(r.monto_desde)}<br />{r.monto_hasta ? `hasta ${dinero(r.monto_hasta)}` : "sin tope"}</Celda>
                <Celda>{r.tipo_aprobador === "USUARIO" ? r.aprobador?.nombre_completo : TIPOS_APROBADOR[r.tipo_aprobador]}</Celda>
                <Celda>{r.activo ? <Etiqueta color="verde">Activa</Etiqueta> : <Etiqueta>Inactiva</Etiqueta>}</Celda>
                {esAdmin && <Celda><BotonEstado id={r.id} activo={r.activo} accion={cambiarEstadoRegla} /></Celda>}
              </tr>
            ))}
          </Tabla>
        </div>
        {esAdmin && (
          <Tarjeta titulo="Nueva regla">
            <FormularioCatalogo accion={crearRegla} textoBoton="Crear regla" limpiarAlGuardar>
              <Campo etiqueta="Nombre" ayuda="Ej.: Gerencia de área hasta USD 5.000"><Entrada name="nombre" required maxLength={120} /></Campo>
              <Campo etiqueta="Nivel"><Selector name="nivel" defaultValue="1">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Selector></Campo>
              <Campo etiqueta="Área"><Selector name="area_id" defaultValue=""><option value="">Todas</option>{(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</Selector></Campo>
              <Campo etiqueta="Categoría"><Selector name="categoria_id" defaultValue=""><option value="">Todas</option>{(categorias ?? []).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</Selector></Campo>
              <Campo etiqueta="Monto desde (USD)"><Entrada name="monto_desde" type="number" min="0" step="0.01" defaultValue="0" required /></Campo>
              <Campo etiqueta="Monto hasta (USD, opcional)"><Entrada name="monto_hasta" type="number" min="0" step="0.01" /></Campo>
              <Campo etiqueta="Quién aprueba">
                <Selector name="tipo_aprobador" defaultValue="APROBADOR_AREA">
                  {Object.entries(TIPOS_APROBADOR).filter(([k]) => k !== "ANALISTA_COMPRAS").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Selector>
              </Campo>
              <Campo etiqueta="Persona (solo si eligió 'Persona específica')">
                <Selector name="aprobador_id" defaultValue=""><option value="">—</option>{personas.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Selector>
              </Campo>
            </FormularioCatalogo>
          </Tarjeta>
        )}
      </div>
    </>
  );
}
