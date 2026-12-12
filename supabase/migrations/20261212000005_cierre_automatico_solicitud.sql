-- =============================================================================
-- Fase 4.1 · Cierre automático de la solicitud
-- Al cerrar la última OC abierta de una solicitud, si todas sus OC quedaron
-- recibidas completas y cerradas (o anuladas), la solicitud se cierra sola y
-- queda registrado en su historial. Si alguna OC se cerró con saldo pendiente,
-- la solicitud se cierra manualmente (comprador o Jefatura), como antes.
-- =============================================================================

create or replace function public.oc_cerrar(p_oc uuid, p_comentario text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  s public.solicitudes;
  v_coment text := nullif(trim(p_comentario), '');
begin
  select * into o from public.ordenes_compra where id = p_oc for update;
  if not found or not app.usuario_activo()
     or not ((o.comprador_id = auth.uid() and app.tiene_rol('COMPRADOR')) or app.tiene_rol('JEFATURA')) then
    raise exception 'No tiene permiso para cerrar esta orden' using errcode = 'insufficient_privilege';
  end if;
  if o.estado not in ('RECIBIDA', 'RECEPCION_PARCIAL') then
    raise exception 'Solo se cierran órdenes con recepción registrada';
  end if;
  if o.estado = 'RECEPCION_PARCIAL' and v_coment is null then
    raise exception 'La orden tiene saldo pendiente: indique el motivo del cierre';
  end if;
  update public.ordenes_compra set estado = 'CERRADA', cerrada_en = now() where id = o.id;
  perform app.registrar_estado_oc(o.id, o.estado, 'CERRADA',
    case when o.estado = 'RECEPCION_PARCIAL' then 'CERRAR_CON_SALDO' else 'CERRAR' end, v_coment);

  -- Cierre automático de la solicitud: todas sus OC cerradas o anuladas, al menos una
  -- cerrada, y ninguna cerrada con saldo pendiente (esas requieren cierre manual)
  select * into s from public.solicitudes where id = o.solicitud_id for update;
  if s.estado = 'EN_GESTION'
     and not exists (select 1 from public.ordenes_compra x where x.solicitud_id = s.id and x.estado not in ('CERRADA', 'ANULADA'))
     and not exists (select 1 from public.ordenes_compra x where x.solicitud_id = s.id and x.estado = 'CERRADA' and x.recibida_en is null)
  then
    update public.solicitudes set estado = 'CERRADA', cerrada_en = now() where id = s.id;
    perform app.registrar_estado(s.id, 'EN_GESTION', 'CERRADA', 'CERRAR_AUTOMATICO',
      'Todas sus órdenes de compra fueron recibidas y cerradas (cierre de ' || o.codigo || ')');
    perform app.notificar(s.solicitante_id, 'SOLICITUD_CERRADA', 'Solicitud cerrada: ' || s.codigo,
      'Compra completada: todo fue recibido', '/solicitudes/' || s.id);
  end if;
end;
$$;

revoke all on function public.oc_cerrar(uuid, text) from public, anon;
grant execute on function public.oc_cerrar(uuid, text) to authenticated;
