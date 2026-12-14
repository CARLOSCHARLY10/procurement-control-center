-- =============================================================================
-- Fase 12 — El Analista de Compras revisa y aprueba las solicitudes
--
-- Desde esta versión, al enviar una solicitud ya no pasa por los niveles de
-- aprobadores: va al Analista de Compras de su categoría (o al que la Jefatura
-- asigne). El analista revisa el requerimiento con la ayuda de Compras y
-- decide: aprobar (pasa directo a gestión de compra con él como analista),
-- devolver al solicitante con preguntas, o rechazar.
--
-- Compatibilidad (no se borra nada):
--   * Las solicitudes que ya están en aprobación terminan con su flujo actual
--     (sus niveles de aprobadores siguen vigentes).
--   * El rol Aprobador, las reglas de aprobación y el historial de
--     aprobaciones se conservan. El flujo anterior se puede reactivar:
--       update public.configuracion_flujo set aprobacion_por_analista = false;
--   * Compra urgente: la Jefatura sigue verificando la aprobación de la
--     gerencia antes de gestionarla. Si el analista aprueba antes de esa
--     verificación, la solicitud queda «Aprobada» y pasa a gestión en cuanto
--     la Jefatura verifica.
-- =============================================================================

-- 1. Configuración del flujo (una sola fila)
create table public.configuracion_flujo (
  id                       smallint primary key default 1 check (id = 1),
  aprobacion_por_analista  boolean not null default true,
  actualizado_en           timestamptz not null default now(),
  actualizado_por          uuid default auth.uid()
);
insert into public.configuracion_flujo (id) values (1);
alter table public.configuracion_flujo enable row level security;
create policy configuracion_flujo_lectura on public.configuracion_flujo
  for select to authenticated using (app.usuario_activo());
create policy configuracion_flujo_cambio on public.configuracion_flujo
  for update to authenticated using (app.es_admin()) with check (app.es_admin());
revoke all on public.configuracion_flujo from anon, authenticated;
grant select on public.configuracion_flujo to authenticated;
grant update (aprobacion_por_analista) on public.configuracion_flujo to authenticated;
create trigger sellar before update on public.configuracion_flujo for each row execute function app.sellar_actualizacion();
create trigger auditar after insert or update or delete on public.configuracion_flujo for each row execute function app.registrar_auditoria();
create trigger sin_borrado before delete on public.configuracion_flujo for each row execute function app.prohibir_borrado();

create or replace function app.aprobacion_por_analista()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select aprobacion_por_analista from public.configuracion_flujo where id = 1), true); $$;

-- 2. Nuevo tipo de nivel: revisión del Analista de Compras
alter table public.aprobaciones drop constraint aprobaciones_tipo_aprobador_check;
alter table public.aprobaciones add constraint aprobaciones_tipo_aprobador_check
  check (tipo_aprobador in ('APROBADOR_AREA', 'JEFATURA', 'USUARIO', 'ANALISTA_COMPRAS'));

create or replace function app.aprobadores_elegibles(p_tipo text, p_aprobador uuid, p_area uuid, p_excluir uuid)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select distinct p.id
  from public.perfiles p
  join public.usuario_roles ur on ur.usuario_id = p.id
  where p.activo and ur.activo
    and ur.vigente_desde <= current_date
    and (ur.vigente_hasta is null or ur.vigente_hasta >= current_date)
    and p.id <> p_excluir
    and (
      (p_tipo = 'APROBADOR_AREA' and ur.rol = 'APROBADOR' and (ur.area_id is null or ur.area_id = p_area))
      or (p_tipo = 'JEFATURA' and ur.rol = 'JEFATURA')
      or (p_tipo = 'USUARIO' and p.id = p_aprobador and ur.rol in ('APROBADOR', 'JEFATURA'))
      or (p_tipo = 'ANALISTA_COMPRAS' and p.id = p_aprobador and ur.rol = 'COMPRADOR')
    );
$$;

-- Analista para una solicitud: el actual si sigue activo, si no el de la categoría
create or replace function app.analista_para(p_categoria uuid, p_solicitante uuid, p_actual uuid)
returns uuid language sql stable security definer set search_path = ''
as $$
  select x.id from (
    select p_actual as id, 1 as orden
    union all
    select c.comprador_defecto_id, 2 from public.categorias_compra c where c.id = p_categoria
  ) x
  where x.id is not null
    and exists (select 1 from app.aprobadores_elegibles('ANALISTA_COMPRAS', x.id, null, p_solicitante))
  order by x.orden
  limit 1;
$$;

-- 3. Avisos del nivel actual (el analista o, si no hay, la Jefatura)
create or replace function app.notificar_nivel(p_solicitud uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
  a public.aprobaciones;
  v_uid uuid;
  v_detalle text;
begin
  select * into s from public.solicitudes where id = p_solicitud;
  select * into a from public.aprobaciones
   where solicitud_id = s.id and ronda = s.ronda and nivel = s.nivel_actual;
  v_detalle := s.titulo || ' · ' || s.moneda || ' ' || to_char(s.monto_estimado, 'FM999G999G990D00');
  if a.tipo_aprobador = 'ANALISTA_COMPRAS' and a.aprobador_id is null then
    perform app.notificar_jefatura('SOLICITUD_POR_ASIGNAR', 'Asigne un analista para revisar: ' || s.codigo,
      v_detalle, '/solicitudes/' || s.id, array[s.solicitante_id]);
    return;
  end if;
  for v_uid in select app.aprobadores_elegibles(a.tipo_aprobador, a.aprobador_id, s.area_id, s.solicitante_id) loop
    perform app.notificar(v_uid, 'APROBACION_PENDIENTE',
      case when a.tipo_aprobador = 'ANALISTA_COMPRAS' then 'Solicitud por revisar y aprobar: ' else 'Aprobación pendiente: ' end || s.codigo,
      v_detalle, '/solicitudes/' || s.id);
  end loop;
end;
$$;

-- 4. Enviar: con el flujo nuevo va al Analista de Compras
create or replace function public.solicitud_enviar(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s        public.solicitudes;
  r        record;
  v_nivel  integer := 0;
  v_hay    boolean;
  v_analista uuid;
  v_modo_analista boolean := app.aprobacion_por_analista();
begin
  select * into s from public.solicitudes where id = p_id for update;
  if not found or s.solicitante_id <> auth.uid() or not app.usuario_activo() then
    raise exception 'No tiene permiso para enviar esta solicitud' using errcode = 'insufficient_privilege';
  end if;
  if s.estado <> 'BORRADOR' then
    raise exception 'Solo se puede enviar una solicitud en borrador';
  end if;
  if s.centro_costo_id is null then
    raise exception 'Seleccione el centro de costo o área responsable';
  end if;
  if s.categoria_id is null then
    raise exception 'Seleccione la categoría de compra';
  end if;
  if s.fecha_requerida is null then
    raise exception 'Indique para cuándo lo necesita (fecha requerida)';
  end if;
  if not exists (select 1 from public.solicitud_lineas where solicitud_id = p_id) then
    raise exception 'Agregue al menos una línea antes de enviar';
  end if;
  -- Sin valor conocido se puede registrar: Compras obtendrá referencias económicas
  if s.monto_estimado <= 0 and coalesce(s.conocimiento_valor, 'CONOCIDO') not in ('DESCONOCIDO', 'EVALUACION') then
    raise exception 'El monto estimado debe ser mayor que cero (si no conoce el costo, indíquelo en la información presupuestaria)';
  end if;

  if s.codigo is null then
    s.codigo := app.siguiente_codigo('SOL');
  end if;
  s.ronda := s.ronda + 1;

  if v_modo_analista then
    -- Revisión y aprobación por el Analista de Compras: el de la ronda anterior
    -- (si la solicitud fue devuelta) o el analista por defecto de la categoría.
    -- Sin analista, la Jefatura de Compras lo asigna.
    v_analista := app.analista_para(s.categoria_id, s.solicitante_id, s.comprador_id);
    v_nivel := 1;
    insert into public.aprobaciones (solicitud_id, ronda, nivel, tipo_aprobador, aprobador_id)
    values (s.id, s.ronda, 1, 'ANALISTA_COMPRAS', v_analista);
  else
    for r in
      select distinct on (ra.nivel) ra.*
      from public.reglas_aprobacion ra
      where ra.activo
        and (ra.area_id is null or ra.area_id = s.area_id)
        and (ra.categoria_id is null or ra.categoria_id = s.categoria_id)
        and s.monto_estimado >= ra.monto_desde
        and (ra.monto_hasta is null or s.monto_estimado < ra.monto_hasta)
      order by ra.nivel, (ra.area_id is not null) desc, (ra.categoria_id is not null) desc, ra.creado_en
    loop
      v_nivel := v_nivel + 1;
      select exists (select 1 from app.aprobadores_elegibles(r.tipo_aprobador, r.aprobador_id, s.area_id, s.solicitante_id))
        into v_hay;
      if not v_hay then
        raise exception 'No hay un aprobador activo para el nivel % (regla "%"). Contacte al administrador.', v_nivel, r.nombre;
      end if;
      insert into public.aprobaciones (solicitud_id, ronda, nivel, regla_id, tipo_aprobador, aprobador_id)
      values (s.id, s.ronda, v_nivel, r.id, r.tipo_aprobador, r.aprobador_id);
    end loop;

    if v_nivel = 0 then
      select exists (select 1 from app.aprobadores_elegibles('APROBADOR_AREA', null, s.area_id, s.solicitante_id)) into v_hay;
      if not v_hay then
        raise exception 'No hay un aprobador activo para el área de esta solicitud. Contacte al administrador.';
      end if;
      v_nivel := 1;
      insert into public.aprobaciones (solicitud_id, ronda, nivel, tipo_aprobador)
      values (s.id, s.ronda, 1, 'APROBADOR_AREA');
    end if;
  end if;

  update public.solicitudes
     set codigo = s.codigo, ronda = s.ronda, estado = 'EN_APROBACION',
         nivel_actual = 1, niveles_total = v_nivel, enviada_en = now(),
         comprador_id = case when v_modo_analista then v_analista else comprador_id end
   where id = s.id;

  perform app.registrar_estado(s.id, 'BORRADOR', 'EN_APROBACION', 'ENVIAR', null);
  perform app.notificar_nivel(s.id);

  -- Avisos para Compras (no bloquean ni autorizan nada)
  select * into s from public.solicitudes where id = p_id;
  if s.licitacion = 'REQUIERE' or s.alerta_fragmentacion then
    perform app.notificar_jefatura('LICITACION',
      case when s.alerta_fragmentacion then 'Posible fraccionamiento: ' else 'Marcada para licitación: ' end || s.codigo,
      s.licitacion_motivo, '/solicitudes/' || s.id, array[s.solicitante_id]);
  end if;
  return s.codigo;
end;
$$;
revoke all on function public.solicitud_enviar(uuid) from public, anon;
grant execute on function public.solicitud_enviar(uuid) to authenticated;

-- 5. Decidir: el analista aprueba (pasa a gestión), devuelve o rechaza
create or replace function public.solicitud_decidir(p_id uuid, p_decision text, p_comentario text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s     public.solicitudes;
  a     public.aprobaciones;
  v_uid uuid := auth.uid();
  v_estado text;
  v_coment text := nullif(trim(p_comentario), '');
  v_analista boolean;
begin
  if p_decision not in ('APROBAR', 'RECHAZAR', 'DEVOLVER') then
    raise exception 'Decisión no válida';
  end if;
  if p_decision in ('RECHAZAR', 'DEVOLVER') and v_coment is null then
    raise exception 'Indique el motivo';
  end if;

  select * into s from public.solicitudes where id = p_id for update;
  if not found or s.estado <> 'EN_APROBACION' then
    raise exception 'La solicitud no está pendiente de aprobación';
  end if;
  select * into a from public.aprobaciones
   where solicitud_id = s.id and ronda = s.ronda and nivel = s.nivel_actual and decision = 'PENDIENTE'
   for update;
  if not found then
    raise exception 'No hay un nivel pendiente';
  end if;
  v_analista := a.tipo_aprobador = 'ANALISTA_COMPRAS';

  if v_uid is null or v_uid = s.solicitante_id or not app.usuario_activo()
     or not exists (select 1 from app.aprobadores_elegibles(a.tipo_aprobador, a.aprobador_id, s.area_id, s.solicitante_id) e(id) where e.id = v_uid)
     or exists (select 1 from public.aprobaciones x where x.solicitud_id = s.id and x.ronda = s.ronda
                and x.aprobador_id = v_uid and x.decision = 'APROBADA') then
    raise exception '%', case when v_analista then 'Solo el Analista de Compras asignado puede decidir esta solicitud'
                              else 'No tiene permiso para decidir este nivel de aprobación' end
      using errcode = 'insufficient_privilege';
  end if;

  update public.aprobaciones
     set decision = case p_decision when 'APROBAR' then 'APROBADA' when 'RECHAZAR' then 'RECHAZADA' else 'DEVUELTA' end,
         aprobador_id = v_uid, comentario = v_coment, decidido_en = now()
   where id = a.id;

  if p_decision = 'APROBAR' and s.nivel_actual < s.niveles_total then
    update public.solicitudes set nivel_actual = nivel_actual + 1 where id = s.id;
    perform app.registrar_estado(s.id, 'EN_APROBACION', 'EN_APROBACION', 'APROBAR_NIVEL_' || s.nivel_actual, v_coment);
    perform app.notificar_nivel(s.id);
    return 'EN_APROBACION';
  end if;

  v_estado := case p_decision when 'APROBAR' then 'APROBADA' when 'RECHAZAR' then 'RECHAZADA' else 'BORRADOR' end;
  -- Aprobada por el analista: pasa directo a gestión, salvo compra urgente sin verificar
  if v_estado = 'APROBADA' and v_analista
     and not (s.aprobacion_gerencia_requiere_verificar and s.aprobacion_gerencia_verificada_en is null) then
    v_estado := 'EN_GESTION';
  end if;

  update public.aprobaciones set decision = 'OMITIDA'
   where solicitud_id = s.id and ronda = s.ronda and decision = 'PENDIENTE';
  update public.solicitudes
     set estado = v_estado,
         nivel_actual = case when v_estado = 'BORRADOR' then null else nivel_actual end,
         aprobada_en = case when v_estado in ('APROBADA', 'EN_GESTION') then now() end,
         asignada_en = case when v_estado = 'EN_GESTION' then now() else asignada_en end,
         comprador_id = case when v_analista and v_estado in ('APROBADA', 'EN_GESTION') then v_uid else comprador_id end,
         cerrada_en = case when v_estado = 'RECHAZADA' then now() end
   where id = s.id;

  perform app.registrar_estado(s.id, 'EN_APROBACION', v_estado, p_decision, v_coment);
  perform app.notificar(s.solicitante_id,
    'SOLICITUD_' || v_estado,
    case v_estado
      when 'EN_GESTION' then 'Solicitud aprobada por el Analista de Compras y en gestión: '
      when 'APROBADA' then 'Solicitud aprobada: '
      when 'RECHAZADA' then 'Solicitud rechazada: '
      else case when v_analista then 'El Analista de Compras le devolvió la solicitud con preguntas: ' else 'Solicitud devuelta para corregir: ' end
    end || s.codigo,
    coalesce(v_coment, s.titulo), '/solicitudes/' || s.id);

  if v_estado = 'APROBADA' and v_analista then
    perform app.notificar_jefatura('SOLICITUD_POR_VERIFICAR', 'Compra urgente aprobada por el analista, verifique la aprobación de la gerencia: ' || s.codigo,
      s.titulo, '/solicitudes/' || s.id, array[s.solicitante_id]);
  elsif v_estado = 'APROBADA' then
    -- Flujo anterior: la Jefatura asigna el analista
    perform app.notificar_jefatura('SOLICITUD_POR_ASIGNAR', 'Solicitud aprobada por asignar: ' || s.codigo,
      s.titulo, '/solicitudes/' || s.id, null);
  end if;
  return v_estado;
end;
$$;
revoke all on function public.solicitud_decidir(uuid, text, text) from public, anon;
grant execute on function public.solicitud_decidir(uuid, text, text) to authenticated;

-- 6. Asignar analista: también mientras la solicitud espera la revisión del analista
create or replace function public.solicitud_asignar(p_id uuid, p_comprador uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
  a public.aprobaciones;
  v_nombre text;
begin
  if not app.tiene_rol('JEFATURA') then
    raise exception 'Solo la Jefatura de Compras asigna analistas' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.solicitudes where id = p_id for update;
  if not found or s.estado not in ('EN_APROBACION', 'APROBADA', 'EN_GESTION') then
    raise exception 'Solo se asignan solicitudes enviadas y aún no cerradas';
  end if;
  if not exists (select 1 from public.compradores_disponibles() c where c.id = p_comprador) then
    raise exception 'El usuario elegido no es un analista de compras activo';
  end if;
  if p_comprador = s.solicitante_id then
    raise exception 'El analista no puede ser quien pidió la compra';
  end if;
  v_nombre := (select nombre_completo from public.perfiles where id = p_comprador);

  if s.estado = 'EN_APROBACION' then
    select * into a from public.aprobaciones
     where solicitud_id = s.id and ronda = s.ronda and nivel = s.nivel_actual and decision = 'PENDIENTE'
     for update;
    if not found or a.tipo_aprobador <> 'ANALISTA_COMPRAS' then
      raise exception 'Esta solicitud está en el flujo de aprobadores: el analista se asigna cuando esté aprobada';
    end if;
    if a.aprobador_id = p_comprador then
      return;
    end if;
    update public.aprobaciones set aprobador_id = p_comprador where id = a.id;
    update public.solicitudes set comprador_id = p_comprador where id = s.id;
    perform app.registrar_estado(s.id, s.estado, s.estado,
      case when a.aprobador_id is null then 'ASIGNAR_REVISION' else 'REASIGNAR_REVISION' end, v_nombre);
    perform app.notificar(p_comprador, 'APROBACION_PENDIENTE', 'Solicitud por revisar y aprobar: ' || s.codigo, s.titulo, '/solicitudes/' || s.id);
    return;
  end if;

  if s.comprador_id = p_comprador and s.estado = 'EN_GESTION' then
    return;
  end if;
  if exists (select 1 from public.ordenes_compra o where o.solicitud_id = s.id and o.estado in ('BORRADOR', 'EN_APROBACION')) then
    raise exception 'Hay órdenes de compra en curso: anúlelas o emítalas antes de reasignar';
  end if;

  update public.solicitudes set comprador_id = p_comprador, estado = 'EN_GESTION', asignada_en = now() where id = s.id;
  perform app.registrar_estado(s.id, s.estado, 'EN_GESTION',
    case when s.comprador_id is null or s.estado = 'APROBADA' then 'ASIGNAR' else 'REASIGNAR' end, v_nombre);
  perform app.notificar(p_comprador, 'SOLICITUD_ASIGNADA', 'Solicitud asignada: ' || s.codigo, s.titulo, '/solicitudes/' || s.id);
  perform app.notificar(s.solicitante_id, 'SOLICITUD_EN_GESTION', 'Su solicitud está en gestión de compra: ' || s.codigo,
    'Analista de Compras: ' || v_nombre, '/solicitudes/' || s.id);
end;
$$;
revoke all on function public.solicitud_asignar(uuid, uuid) from public, anon;
grant execute on function public.solicitud_asignar(uuid, uuid) to authenticated;

-- 7. Verificar la aprobación de la gerencia: si el analista ya aprobó, pasa a gestión
create or replace function public.solicitud_verificar_aprobacion(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
begin
  if not app.tiene_rol('JEFATURA') then
    raise exception 'Solo la Jefatura de Compras verifica la aprobación de la gerencia' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.solicitudes where id = p_id for update;
  if not found or not s.aprobacion_gerencia_requiere_verificar then
    raise exception 'Esta solicitud no requiere verificar una aprobación de la gerencia';
  end if;
  if s.estado not in ('EN_APROBACION', 'APROBADA') then
    raise exception 'Solo se verifica la aprobación de solicitudes enviadas y aún no gestionadas';
  end if;
  if s.aprobacion_gerencia_verificada_en is not null then
    return;
  end if;
  if not exists (
    select 1 from public.adjuntos a
     where a.entidad = 'SOLICITUD' and a.registro_id = s.id and a.cargado and a.activo
       and a.tipo_documento = 'APROBACION_GERENCIA') then
    raise exception 'La solicitud no tiene un adjunto clasificado como «Aprobación de la gerencia»';
  end if;
  update public.solicitudes
     set aprobacion_gerencia_verificada_por = auth.uid(), aprobacion_gerencia_verificada_en = now()
   where id = s.id;
  perform app.registrar_estado(s.id, s.estado, s.estado, 'VERIFICAR_APROBACION_GERENCIA',
    'Aprobación de la gerencia verificada por ' || coalesce((select nombre_completo from public.perfiles where id = auth.uid()), 'Jefatura de Compras'));

  -- Ya aprobada por el analista: pasa a gestión con ese analista
  if s.estado = 'APROBADA' and s.comprador_id is not null and exists (
       select 1 from public.aprobaciones a where a.solicitud_id = s.id and a.ronda = s.ronda
          and a.tipo_aprobador = 'ANALISTA_COMPRAS' and a.decision = 'APROBADA') then
    update public.solicitudes set estado = 'EN_GESTION', asignada_en = now() where id = s.id;
    perform app.registrar_estado(s.id, 'APROBADA', 'EN_GESTION', 'PASAR_A_GESTION',
      (select nombre_completo from public.perfiles where id = s.comprador_id));
    perform app.notificar(s.comprador_id, 'SOLICITUD_ASIGNADA', 'Compra urgente verificada, ya puede gestionarla: ' || s.codigo, s.titulo, '/solicitudes/' || s.id);
    perform app.notificar(s.solicitante_id, 'SOLICITUD_EN_GESTION', 'Su solicitud está en gestión de compra: ' || s.codigo,
      'Analista de Compras: ' || (select nombre_completo from public.perfiles where id = s.comprador_id), '/solicitudes/' || s.id);
  end if;
end;
$$;
revoke all on function public.solicitud_verificar_aprobacion(uuid) from public;
grant execute on function public.solicitud_verificar_aprobacion(uuid) to authenticated;

-- 8. Solicitudes que esperan analista (para la Jefatura)
create or replace function public.solicitudes_sin_analista()
returns table (solicitud_id uuid)
language sql stable security definer set search_path = ''
as $$
  select s.id
  from public.solicitudes s
  join public.aprobaciones a on a.solicitud_id = s.id and a.ronda = s.ronda and a.nivel = s.nivel_actual
  where app.tiene_rol('JEFATURA') and s.estado = 'EN_APROBACION'
    and a.tipo_aprobador = 'ANALISTA_COMPRAS' and a.decision = 'PENDIENTE' and a.aprobador_id is null;
$$;
revoke all on function public.solicitudes_sin_analista() from public, anon;
grant execute on function public.solicitudes_sin_analista() to authenticated;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;

update public.roles
   set descripcion = 'Revisa y aprueba las solicitudes con la ayuda de Compras, cotiza, compara ofertas y emite las órdenes de compra.'
 where codigo = 'COMPRADOR';
update public.roles
   set descripcion = coalesce(descripcion, '') || ' (Con la aprobación por el Analista de Compras activa, solo decide las solicitudes enviadas antes del cambio.)'
 where codigo = 'APROBADOR' and coalesce(descripcion, '') not like '%Analista de Compras%';
