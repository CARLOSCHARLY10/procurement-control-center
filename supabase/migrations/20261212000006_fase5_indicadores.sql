-- =============================================================================
-- Fase 5 · Indicadores de compras
-- La función se ejecuta con los permisos de quien consulta (SECURITY INVOKER):
-- cada usuario solo cuenta lo que las reglas RLS le permiten ver. La Jefatura y
-- el Auditor ven toda la empresa; el comprador, lo suyo; el Administrador, nada
-- de compras (separación de funciones).
-- =============================================================================

create or replace function public.indicadores_compras(p_desde date, p_hasta date)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
with
  rango as (
    select (p_desde::timestamp at time zone 'America/Guayaquil') as ini,
           ((p_hasta + 1)::timestamp at time zone 'America/Guayaquil') as fin
  ),
  sol as (select s.* from public.solicitudes s),
  oc as (
    select o.*, s.area_id, s.categoria_id, s.monto_estimado as monto_solicitud
    from public.ordenes_compra o join public.solicitudes s on s.id = o.solicitud_id
    where o.estado in ('EMITIDA', 'RECEPCION_PARCIAL', 'RECIBIDA', 'CERRADA')
  ),
  oc_rango as (select oc.* from oc, rango where oc.emitida_en >= rango.ini and oc.emitida_en < rango.fin),
  hoy as (select (now() at time zone 'America/Guayaquil')::date as d)
select jsonb_build_object(
  'solicitudes_enviadas', (select count(*) from sol, rango where sol.enviada_en >= rango.ini and sol.enviada_en < rango.fin),
  'solicitudes_por_estado', coalesce((
      select jsonb_object_agg(estado, n) from (
        select sol.estado, count(*) n from sol, rango
        where sol.enviada_en >= rango.ini and sol.enviada_en < rango.fin group by sol.estado) x), '{}'::jsonb),
  'monto_aprobado', (select coalesce(sum(sol.monto_estimado), 0) from sol, rango
                     where sol.aprobada_en >= rango.ini and sol.aprobada_en < rango.fin and sol.estado not in ('RECHAZADA')),
  'oc_emitidas', (select count(*) from oc_rango),
  'monto_oc', (select coalesce(sum(monto_total), 0) from oc_rango),
  -- Diferencia entre lo aprobado y lo comprometido en OC (solicitudes con OC emitidas en el periodo)
  'diferencia_vs_aprobado', (
      select coalesce(sum(x.aprobado - x.comprometido), 0) from (
        select max(o.monto_solicitud) aprobado, sum(o.monto_total) comprometido
        from oc o where o.solicitud_id in (select solicitud_id from oc_rango) group by o.solicitud_id) x),
  'dias_aprobacion', (select round(avg(extract(epoch from (sol.aprobada_en - sol.enviada_en)) / 86400)::numeric, 1)
                      from sol, rango where sol.aprobada_en >= rango.ini and sol.aprobada_en < rango.fin and sol.enviada_en is not null),
  'dias_asignacion', (select round(avg(extract(epoch from (sol.asignada_en - sol.aprobada_en)) / 86400)::numeric, 1)
                      from sol, rango where sol.asignada_en >= rango.ini and sol.asignada_en < rango.fin and sol.aprobada_en is not null),
  'dias_hasta_oc', (select round(avg(extract(epoch from (x.primera - x.asignada_en)) / 86400)::numeric, 1) from (
                      select sol.asignada_en, min(o.emitida_en) primera from sol join oc o on o.solicitud_id = sol.id
                      where sol.asignada_en is not null group by sol.id, sol.asignada_en) x, rango
                    where x.primera >= rango.ini and x.primera < rango.fin),
  'dias_entrega', (select round(avg(extract(epoch from (oc.recibida_en - oc.emitida_en)) / 86400)::numeric, 1)
                   from oc, rango where oc.recibida_en >= rango.ini and oc.recibida_en < rango.fin),
  'entregas_recibidas', (select count(*) from oc, rango where oc.recibida_en >= rango.ini and oc.recibida_en < rango.fin),
  'entregas_a_tiempo', (select count(*) from oc, rango where oc.recibida_en >= rango.ini and oc.recibida_en < rango.fin
                        and oc.fecha_entrega is not null and (oc.recibida_en at time zone 'America/Guayaquil')::date <= oc.fecha_entrega),
  'oc_con_retraso_reportado', (select count(distinct g.oc_id) from public.oc_seguimientos g join oc_rango o on o.id = g.oc_id where g.tipo = 'RETRASO'),
  'recepciones', (select count(*) from public.recepciones r, rango where r.registrado_en >= rango.ini and r.registrado_en < rango.fin),
  'recepciones_no_conformes', (select count(*) from public.recepciones r, rango
                               where r.registrado_en >= rango.ini and r.registrado_en < rango.fin and not r.conforme),
  -- Situación actual (no depende del periodo)
  'por_asignar', (select count(*) from sol where sol.estado = 'APROBADA'),
  'en_gestion', (select count(*) from sol where sol.estado = 'EN_GESTION'),
  'oc_por_entregar', (select count(*) from oc where oc.estado in ('EMITIDA', 'RECEPCION_PARCIAL')),
  'oc_atrasadas', (select count(*) from oc, hoy where oc.estado in ('EMITIDA', 'RECEPCION_PARCIAL') and oc.fecha_entrega < hoy.d),
  -- Series
  'por_mes', coalesce((
      select jsonb_agg(jsonb_build_object('mes', mes, 'monto', monto, 'oc', n) order by mes) from (
        select to_char(emitida_en at time zone 'America/Guayaquil', 'YYYY-MM') mes, sum(monto_total) monto, count(*) n
        from oc_rango group by 1) x), '[]'::jsonb),
  'por_area', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', a.nombre, 'monto', x.monto, 'oc', x.n) order by x.monto desc) from (
        select area_id, sum(monto_total) monto, count(*) n from oc_rango group by area_id) x
      join public.areas a on a.id = x.area_id), '[]'::jsonb),
  'por_categoria', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', c.nombre, 'monto', x.monto, 'oc', x.n) order by x.monto desc) from (
        select categoria_id, sum(monto_total) monto, count(*) n from oc_rango group by categoria_id) x
      join public.categorias_compra c on c.id = x.categoria_id), '[]'::jsonb),
  'top_proveedores', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', p.razon_social, 'monto', x.monto, 'oc', x.n) order by x.monto desc) from (
        select proveedor_id, sum(monto_total) monto, count(*) n from oc_rango group by proveedor_id order by 2 desc limit 10) x
      join public.proveedores p on p.id = x.proveedor_id), '[]'::jsonb),
  'por_comprador', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', p.nombre_completo, 'monto', x.monto, 'oc', x.n) order by x.monto desc) from (
        select comprador_id, sum(monto_total) monto, count(*) n from oc_rango group by comprador_id) x
      join public.perfiles p on p.id = x.comprador_id), '[]'::jsonb)
);
$$;

revoke all on function public.indicadores_compras(date, date) from public, anon;
grant execute on function public.indicadores_compras(date, date) to authenticated;
