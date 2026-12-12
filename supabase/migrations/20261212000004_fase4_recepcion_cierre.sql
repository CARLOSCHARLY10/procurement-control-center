-- =============================================================================
-- Fase 4 · Recepción por el área, seguimiento de entregas y cierre
-- Reglas:
--   * Confirma la recepción el área que pidió: el solicitante o el Aprobador del
--     área. El comprador NO puede confirmar recepciones (separación de funciones).
--   * Se permiten recepciones parciales; nunca más de lo pendiente por línea.
--   * Las recepciones y el seguimiento son inalterables (quedan como evidencia).
--   * El comprador registra el seguimiento de la entrega (confirmación, tránsito,
--     retraso con nueva fecha) y se avisa al solicitante.
--   * La OC se cierra cuando está recibida (o, con motivo, si el saldo no llegará).
--   * La solicitud se cierra cuando todas sus OC están cerradas o anuladas.
-- =============================================================================

-- Nuevos estados
alter table public.ordenes_compra drop constraint ordenes_compra_estado_check;
alter table public.ordenes_compra add constraint ordenes_compra_estado_check
  check (estado in ('BORRADOR', 'EN_APROBACION', 'EMITIDA', 'RECEPCION_PARCIAL', 'RECIBIDA', 'CERRADA', 'ANULADA'));
alter table public.ordenes_compra add column recibida_en timestamptz, add column cerrada_en timestamptz;

alter table public.solicitudes drop constraint solicitudes_estado_check;
alter table public.solicitudes add constraint solicitudes_estado_check
  check (estado in ('BORRADOR', 'EN_APROBACION', 'APROBADA', 'EN_GESTION', 'CERRADA', 'RECHAZADA', 'ANULADA'));

alter table public.secuencias_codigo drop constraint secuencias_codigo_tipo_check;
alter table public.secuencias_codigo add constraint secuencias_codigo_tipo_check check (tipo in ('SOL', 'OC', 'REC'));

alter table public.adjuntos drop constraint adjuntos_entidad_check;
alter table public.adjuntos add constraint adjuntos_entidad_check check (entidad in ('SOLICITUD', 'COTIZACION', 'OC', 'RECEPCION'));

-- -----------------------------------------------------------------------------
-- Recepciones
-- -----------------------------------------------------------------------------
create table public.recepciones (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique,
  oc_id            uuid not null references public.ordenes_compra(id),
  fecha_recepcion  date not null,
  conforme         boolean not null default true,
  observaciones    text check (observaciones is null or length(observaciones) <= 2000),
  recibido_por     uuid not null default auth.uid() references public.perfiles(id),
  registrado_en    timestamptz not null default now()
);
create index recepciones_oc_idx on public.recepciones(oc_id);

create table public.recepcion_lineas (
  id            uuid primary key default gen_random_uuid(),
  recepcion_id  uuid not null references public.recepciones(id),
  oc_linea_id   uuid not null references public.oc_lineas(id),
  cantidad      numeric(14, 3) not null check (cantidad > 0),
  observacion   text check (observacion is null or length(observacion) <= 500)
);
create index recepcion_lineas_recepcion_idx on public.recepcion_lineas(recepcion_id);
create index recepcion_lineas_oc_linea_idx on public.recepcion_lineas(oc_linea_id);

-- -----------------------------------------------------------------------------
-- Seguimiento de la entrega
-- -----------------------------------------------------------------------------
create table public.oc_seguimientos (
  id                   uuid primary key default gen_random_uuid(),
  oc_id                uuid not null references public.ordenes_compra(id),
  tipo                 text not null check (tipo in ('CONFIRMADA_PROVEEDOR', 'EN_TRANSITO', 'RETRASO', 'NOTA')),
  comentario           text not null check (length(trim(comentario)) between 3 and 2000),
  fecha_entrega_nueva  date,
  registrado_por       uuid not null default auth.uid() references public.perfiles(id),
  registrado_en        timestamptz not null default now()
);
create index oc_seguimientos_oc_idx on public.oc_seguimientos(oc_id);

create trigger auditar after insert or update or delete on public.recepciones      for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.recepcion_lineas for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.oc_seguimientos  for each row execute function app.registrar_auditoria();
create trigger inalterable before update or delete on public.recepciones      for each row execute function app.auditoria_inalterable();
create trigger inalterable before update or delete on public.recepcion_lineas for each row execute function app.auditoria_inalterable();
create trigger inalterable before update or delete on public.oc_seguimientos  for each row execute function app.auditoria_inalterable();

-- =============================================================================
-- Permisos
-- =============================================================================

-- Estados de OC "vigentes" (emitida en adelante, sin anular)
create or replace function app.oc_emitida(p_estado text)
returns boolean language sql immutable set search_path = ''
as $$ select p_estado in ('EMITIDA', 'RECEPCION_PARCIAL', 'RECIBIDA', 'CERRADA'); $$;

-- La OC emitida la ven además el solicitante y el Aprobador del área (para recibir)
create or replace function app.puede_ver_oc(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.ordenes_compra o join public.solicitudes s on s.id = o.solicitud_id
    where o.id = p_id
      and (app.ve_compras()
           or (o.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
           or (app.oc_emitida(o.estado) and (s.solicitante_id = (select auth.uid()) or app.tiene_rol('APROBADOR', s.area_id)))));
$$;

-- ¿Puede confirmar la recepción de esta OC? (área solicitante, nunca el comprador)
create or replace function app.puede_recibir(p_oc uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.ordenes_compra o join public.solicitudes s on s.id = o.solicitud_id
    where o.id = p_oc and o.estado in ('EMITIDA', 'RECEPCION_PARCIAL')
      and o.comprador_id <> (select auth.uid())
      and (s.solicitante_id = (select auth.uid()) or app.tiene_rol('APROBADOR', s.area_id)));
$$;

create or replace function app.puede_ver_recepcion(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.recepciones r where r.id = p_id and app.puede_ver_oc(r.oc_id)); $$;

create or replace function app.puede_ver_registro(p_entidad text, p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case p_entidad
    when 'SOLICITUD'  then app.puede_ver_solicitud(p_id)
    when 'COTIZACION' then app.puede_ver_cotizacion(p_id)
    when 'OC'         then app.puede_ver_oc(p_id)
    when 'RECEPCION'  then app.puede_ver_recepcion(p_id)
    else false end;
$$;

-- Adjuntos: guía de remisión / acta en la recepción (quien la registró, mientras la OC no esté cerrada)
create or replace function app.puede_adjuntar(p_entidad text, p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and case p_entidad
    when 'SOLICITUD' then exists (
      select 1 from public.solicitudes s where s.id = p_id
        and ((s.solicitante_id = (select auth.uid()) and s.estado = 'BORRADOR') or app.es_comprador_de(s.id)))
    when 'COTIZACION' then exists (
      select 1 from public.cotizaciones c where c.id = p_id and c.activo and app.es_comprador_de(c.solicitud_id))
    when 'OC' then exists (
      select 1 from public.ordenes_compra o where o.id = p_id and o.estado not in ('ANULADA', 'CERRADA')
        and o.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
    when 'RECEPCION' then exists (
      select 1 from public.recepciones r join public.ordenes_compra o on o.id = r.oc_id
      where r.id = p_id and r.recibido_por = (select auth.uid()) and o.estado <> 'CERRADA')
    else false end;
$$;

-- =============================================================================
-- Acciones (API)
-- =============================================================================

-- Lo comprometido en OC cuenta todas las OC emitidas, recibidas o cerradas
create or replace function public.oc_emitir(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  s public.solicitudes;
  v_comprometido numeric;
  v_estado text;
begin
  select * into o from public.ordenes_compra where id = p_id for update;
  if not found or o.comprador_id <> auth.uid() or not app.tiene_rol('COMPRADOR') or not app.usuario_activo() then
    raise exception 'No tiene permiso para emitir esta orden de compra' using errcode = 'insufficient_privilege';
  end if;
  if o.estado <> 'BORRADOR' then
    raise exception 'Solo se emiten órdenes en borrador';
  end if;
  select * into s from public.solicitudes where id = o.solicitud_id for update;
  if s.estado <> 'EN_GESTION' or s.comprador_id <> auth.uid() then
    raise exception 'La solicitud ya no está asignada a usted' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.oc_lineas where oc_id = o.id) or o.monto_total <= 0 then
    raise exception 'La orden de compra no tiene líneas con monto';
  end if;
  if not exists (select 1 from public.proveedores p where p.id = o.proveedor_id and p.activo) then
    raise exception 'El proveedor está inactivo';
  end if;

  select coalesce(sum(x.monto_total), 0) into v_comprometido
    from public.ordenes_compra x
   where x.solicitud_id = s.id and x.id <> o.id and x.estado in ('EN_APROBACION', 'EMITIDA', 'RECEPCION_PARCIAL', 'RECIBIDA', 'CERRADA');
  v_estado := case when v_comprometido + o.monto_total > s.monto_estimado then 'EN_APROBACION' else 'EMITIDA' end;

  update public.ordenes_compra
     set codigo = coalesce(codigo, app.siguiente_codigo('OC')),
         estado = v_estado,
         requiere_aprobacion = (v_estado = 'EN_APROBACION'),
         emitida_en = case when v_estado = 'EMITIDA' then now() end
   where id = o.id
   returning * into o;
  if o.cotizacion_id is not null then
    update public.cotizaciones set seleccionada = true where id = o.cotizacion_id;
  end if;

  if v_estado = 'EN_APROBACION' then
    perform app.registrar_estado_oc(o.id, 'BORRADOR', v_estado, 'ENVIAR_APROBACION',
      'Supera el monto aprobado: ' || to_char(v_comprometido + o.monto_total, 'FM999G999G990D00') || ' > ' || to_char(s.monto_estimado, 'FM999G999G990D00'));
    perform app.notificar_jefatura('OC_APROBACION_PENDIENTE', 'OC por aprobar (excede lo aprobado): ' || o.codigo,
      s.codigo || ' · ' || o.moneda || ' ' || to_char(o.monto_total, 'FM999G999G990D00'), '/ordenes/' || o.id,
      array[o.comprador_id, s.solicitante_id]);
  else
    perform app.registrar_estado_oc(o.id, 'BORRADOR', v_estado, 'EMITIR', null);
    perform app.notificar(s.solicitante_id, 'OC_EMITIDA', 'Orden de compra emitida: ' || o.codigo,
      'Para su solicitud ' || s.codigo, '/ordenes/' || o.id);
  end if;
  return v_estado;
end;
$$;

-- Anular: solo antes de cualquier recepción
create or replace function public.oc_anular(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  v_motivo text := nullif(trim(p_motivo), '');
begin
  if v_motivo is null then
    raise exception 'Indique el motivo de la anulación';
  end if;
  select * into o from public.ordenes_compra where id = p_id for update;
  if not found or not app.usuario_activo() or not (
       (o.comprador_id = auth.uid() and app.tiene_rol('COMPRADOR') and o.estado in ('BORRADOR', 'EN_APROBACION'))
       or (app.tiene_rol('JEFATURA') and o.estado in ('BORRADOR', 'EN_APROBACION', 'EMITIDA'))) then
    raise exception 'No tiene permiso para anular esta orden de compra en su estado actual' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.recepciones r where r.oc_id = o.id) then
    raise exception 'La orden ya tiene recepciones registradas; ciérrela en lugar de anularla';
  end if;
  update public.ordenes_compra set estado = 'ANULADA', anulada_en = now() where id = o.id;
  perform app.registrar_estado_oc(o.id, o.estado, 'ANULADA', 'ANULAR', v_motivo);
  if o.comprador_id <> auth.uid() then
    perform app.notificar(o.comprador_id, 'OC_ANULADA', 'OC anulada: ' || coalesce(o.codigo, 'borrador'), v_motivo, '/ordenes/' || o.id);
  end if;
end;
$$;

-- Cantidades pendientes de recibir por línea
create or replace function public.oc_pendientes(p_oc uuid)
returns table (oc_linea_id uuid, orden integer, descripcion text, unidad text, cantidad numeric, recibido numeric, pendiente numeric)
language sql stable security definer set search_path = ''
as $$
  select l.id, l.orden, l.descripcion, l.unidad, l.cantidad,
         coalesce(sum(rl.cantidad), 0),
         greatest(l.cantidad - coalesce(sum(rl.cantidad), 0), 0)
  from public.oc_lineas l
  left join public.recepcion_lineas rl on rl.oc_linea_id = l.id
  where l.oc_id = p_oc and app.puede_ver_oc(p_oc)
  group by l.id
  order by l.orden;
$$;

-- Registrar una recepción (total o parcial)
-- p_lineas: [{"oc_linea_id": "...", "cantidad": 2, "observacion": "..."}]
create or replace function public.oc_registrar_recepcion(p_oc uuid, p_fecha date, p_conforme boolean, p_observaciones text, p_lineas jsonb)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  s public.solicitudes;
  v_rec uuid := gen_random_uuid();
  v_codigo text;
  v_linea jsonb;
  v_pendiente numeric;
  v_cantidad numeric;
  v_obs text := nullif(trim(p_observaciones), '');
  v_estado text;
begin
  select * into o from public.ordenes_compra where id = p_oc for update;
  if not found or not app.puede_recibir(p_oc) then
    raise exception 'No tiene permiso para registrar la recepción de esta orden' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.solicitudes where id = o.solicitud_id;
  if p_fecha is null or p_fecha > (now() at time zone 'America/Guayaquil')::date then
    raise exception 'La fecha de recepción no puede ser futura';
  end if;
  if p_fecha < (o.emitida_en at time zone 'America/Guayaquil')::date then
    raise exception 'La fecha de recepción no puede ser anterior a la emisión de la orden';
  end if;
  if not coalesce(p_conforme, true) and v_obs is null then
    raise exception 'Describa la no conformidad en las observaciones';
  end if;
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array'
     or not exists (select 1 from jsonb_array_elements(p_lineas) e where coalesce((e ->> 'cantidad')::numeric, 0) > 0) then
    raise exception 'Indique al menos una cantidad recibida';
  end if;

  v_codigo := app.siguiente_codigo('REC');
  insert into public.recepciones (id, codigo, oc_id, fecha_recepcion, conforme, observaciones)
  values (v_rec, v_codigo, o.id, p_fecha, coalesce(p_conforme, true), v_obs);

  for v_linea in select * from jsonb_array_elements(p_lineas) loop
    v_cantidad := coalesce((v_linea ->> 'cantidad')::numeric, 0);
    continue when v_cantidad = 0;
    if v_cantidad < 0 then
      raise exception 'Las cantidades no pueden ser negativas';
    end if;
    select p.pendiente into v_pendiente from public.oc_pendientes(o.id) p where p.oc_linea_id = (v_linea ->> 'oc_linea_id')::uuid;
    if v_pendiente is null then
      raise exception 'La línea no pertenece a esta orden';
    end if;
    if v_cantidad > v_pendiente then
      raise exception 'Se intenta recibir más de lo pendiente en una línea (pendiente: %)', v_pendiente;
    end if;
    insert into public.recepcion_lineas (recepcion_id, oc_linea_id, cantidad, observacion)
    values (v_rec, (v_linea ->> 'oc_linea_id')::uuid, v_cantidad, left(nullif(trim(v_linea ->> 'observacion'), ''), 500));
  end loop;

  v_estado := case when exists (select 1 from public.oc_pendientes(o.id) p where p.pendiente > 0) then 'RECEPCION_PARCIAL' else 'RECIBIDA' end;
  update public.ordenes_compra set estado = v_estado, recibida_en = case when v_estado = 'RECIBIDA' then now() end where id = o.id;
  perform app.registrar_estado_oc(o.id, o.estado, v_estado,
    case when v_estado = 'RECIBIDA' then 'RECEPCION_TOTAL' else 'RECEPCION_PARCIAL' end,
    v_codigo || case when coalesce(p_conforme, true) then '' else ' · NO CONFORME: ' || v_obs end);
  perform app.notificar(o.comprador_id,
    case when coalesce(p_conforme, true) then 'OC_RECIBIDA' else 'OC_RECEPCION_NO_CONFORME' end,
    case when not coalesce(p_conforme, true) then 'Recepción NO conforme: '
         when v_estado = 'RECIBIDA' then 'OC recibida completa: ' else 'Recepción parcial: ' end || o.codigo,
    coalesce(v_obs, v_codigo), '/ordenes/' || o.id);
  if not coalesce(p_conforme, true) then
    perform app.notificar_jefatura('OC_RECEPCION_NO_CONFORME', 'Recepción NO conforme: ' || o.codigo, v_obs, '/ordenes/' || o.id, array[auth.uid()]);
  end if;
  return v_estado;
end;
$$;

-- Seguimiento de la entrega (comprador de la OC o Jefatura)
create or replace function public.oc_registrar_seguimiento(p_oc uuid, p_tipo text, p_comentario text, p_fecha_nueva date default null)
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
    raise exception 'No tiene permiso para registrar el seguimiento de esta orden' using errcode = 'insufficient_privilege';
  end if;
  if o.estado not in ('EMITIDA', 'RECEPCION_PARCIAL') then
    raise exception 'Solo se da seguimiento a órdenes emitidas pendientes de entrega';
  end if;
  if p_tipo not in ('CONFIRMADA_PROVEEDOR', 'EN_TRANSITO', 'RETRASO', 'NOTA') then
    raise exception 'Tipo de seguimiento no válido';
  end if;
  if v_coment is null or length(v_coment) < 3 then
    raise exception 'Escriba un comentario';
  end if;
  if p_tipo = 'RETRASO' and p_fecha_nueva is null then
    raise exception 'Indique la nueva fecha de entrega';
  end if;
  if p_fecha_nueva is not null and p_fecha_nueva < (now() at time zone 'America/Guayaquil')::date then
    raise exception 'La nueva fecha de entrega no puede ser pasada';
  end if;
  select * into s from public.solicitudes where id = o.solicitud_id;
  insert into public.oc_seguimientos (oc_id, tipo, comentario, fecha_entrega_nueva) values (o.id, p_tipo, v_coment, p_fecha_nueva);
  if p_fecha_nueva is not null then
    update public.ordenes_compra set fecha_entrega = p_fecha_nueva where id = o.id;
  end if;
  if p_tipo in ('RETRASO', 'EN_TRANSITO', 'CONFIRMADA_PROVEEDOR') then
    perform app.notificar(s.solicitante_id, 'OC_SEGUIMIENTO',
      case p_tipo when 'RETRASO' then 'Entrega retrasada: ' when 'EN_TRANSITO' then 'Pedido en camino: ' else 'Proveedor confirmó la orden: ' end || o.codigo,
      v_coment || case when p_fecha_nueva is not null then ' · Nueva fecha: ' || to_char(p_fecha_nueva, 'YYYY-MM-DD') else '' end,
      '/ordenes/' || o.id);
  end if;
end;
$$;

-- Cerrar la OC (recibida; o con saldo pendiente indicando el motivo)
create or replace function public.oc_cerrar(p_oc uuid, p_comentario text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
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
end;
$$;

-- Cerrar la solicitud cuando todas sus OC están cerradas o anuladas
create or replace function public.solicitud_cerrar(p_id uuid, p_comentario text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
begin
  select * into s from public.solicitudes where id = p_id for update;
  if not found or not app.usuario_activo()
     or not (app.es_comprador_de(s.id) or app.tiene_rol('JEFATURA')) then
    raise exception 'No tiene permiso para cerrar esta solicitud' using errcode = 'insufficient_privilege';
  end if;
  if s.estado <> 'EN_GESTION' then
    raise exception 'Solo se cierran solicitudes en gestión de compra';
  end if;
  if exists (select 1 from public.ordenes_compra o where o.solicitud_id = s.id and o.estado not in ('CERRADA', 'ANULADA')) then
    raise exception 'Hay órdenes de compra abiertas: ciérrelas o anúlelas primero';
  end if;
  if not exists (select 1 from public.ordenes_compra o where o.solicitud_id = s.id and o.estado = 'CERRADA') then
    raise exception 'La solicitud no tiene órdenes de compra cerradas; si ya no se comprará, anúlela';
  end if;
  update public.solicitudes set estado = 'CERRADA', cerrada_en = now() where id = s.id;
  perform app.registrar_estado(s.id, 'EN_GESTION', 'CERRADA', 'CERRAR', nullif(trim(p_comentario), ''));
  perform app.notificar(s.solicitante_id, 'SOLICITUD_CERRADA', 'Solicitud cerrada: ' || s.codigo,
    'Compra completada', '/solicitudes/' || s.id);
end;
$$;

-- OC que el usuario puede recibir ahora
create or replace function public.mis_recepciones_pendientes()
returns table (oc_id uuid)
language sql stable security definer set search_path = ''
as $$
  select o.id from public.ordenes_compra o
  where o.estado in ('EMITIDA', 'RECEPCION_PARCIAL') and app.puede_recibir(o.id);
$$;

revoke all on function public.oc_pendientes(uuid) from public, anon;
revoke all on function public.oc_registrar_recepcion(uuid, date, boolean, text, jsonb) from public, anon;
revoke all on function public.oc_registrar_seguimiento(uuid, text, text, date) from public, anon;
revoke all on function public.oc_cerrar(uuid, text) from public, anon;
revoke all on function public.solicitud_cerrar(uuid, text) from public, anon;
revoke all on function public.mis_recepciones_pendientes() from public, anon;
revoke all on function public.oc_emitir(uuid) from public, anon;
revoke all on function public.oc_anular(uuid, text) from public, anon;
grant execute on function public.oc_pendientes(uuid) to authenticated;
grant execute on function public.oc_registrar_recepcion(uuid, date, boolean, text, jsonb) to authenticated;
grant execute on function public.oc_registrar_seguimiento(uuid, text, text, date) to authenticated;
grant execute on function public.oc_cerrar(uuid, text) to authenticated;
grant execute on function public.solicitud_cerrar(uuid, text) to authenticated;
grant execute on function public.mis_recepciones_pendientes() to authenticated;
grant execute on function public.oc_emitir(uuid) to authenticated;
grant execute on function public.oc_anular(uuid, text) to authenticated;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;

-- Tablas: solo lectura; se escriben únicamente con las funciones anteriores
revoke all on public.recepciones, public.recepcion_lineas, public.oc_seguimientos from anon, authenticated;
grant select on public.recepciones, public.recepcion_lineas, public.oc_seguimientos to authenticated;

alter table public.recepciones      enable row level security;
alter table public.recepcion_lineas enable row level security;
alter table public.oc_seguimientos  enable row level security;

create policy recepciones_lectura on public.recepciones
  for select to authenticated using (app.puede_ver_oc(oc_id));
create policy recepcion_lineas_lectura on public.recepcion_lineas
  for select to authenticated using (app.puede_ver_recepcion(recepcion_id));
create policy seguimientos_lectura on public.oc_seguimientos
  for select to authenticated using (app.puede_ver_oc(oc_id));
