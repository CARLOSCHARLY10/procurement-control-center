-- =============================================================================
-- Procurement Control Center - Grupo Consenso
-- Fase 2: solicitudes de compra, código único y aprobaciones por niveles
-- =============================================================================
-- Toda transición de estado se hace con funciones de base de datos que validan
-- el estado actual y el permiso del usuario dentro de una transacción.
-- Los usuarios solo pueden escribir directamente en solicitudes en BORRADOR
-- y propias.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Códigos únicos: SOL-2026-000001 (se reinicia cada año)
-- -----------------------------------------------------------------------------
create table public.secuencias_codigo (
  tipo    text not null check (tipo in ('SOL', 'OC')),
  anio    integer not null,
  ultimo  integer not null default 0,
  primary key (tipo, anio)
);

create or replace function app.siguiente_codigo(p_tipo text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_anio   integer := extract(year from (now() at time zone 'America/Guayaquil'))::integer;
  v_numero integer;
begin
  insert into public.secuencias_codigo as s (tipo, anio, ultimo)
  values (p_tipo, v_anio, 1)
  on conflict (tipo, anio) do update set ultimo = s.ultimo + 1
  returning ultimo into v_numero;
  return p_tipo || '-' || v_anio || '-' || lpad(v_numero::text, 6, '0');
end;
$$;

-- -----------------------------------------------------------------------------
-- Solicitudes
-- -----------------------------------------------------------------------------
create table public.solicitudes (
  id               uuid primary key default gen_random_uuid(),
  codigo           text unique,                           -- se asigna al enviar
  solicitante_id   uuid not null default auth.uid() references public.perfiles(id),
  area_id          uuid not null references public.areas(id),
  centro_costo_id  uuid not null references public.centros_costo(id),
  categoria_id     uuid not null references public.categorias_compra(id),
  titulo           text not null check (length(trim(titulo)) between 3 and 150),
  descripcion      text not null check (length(trim(descripcion)) between 3 and 4000),
  fecha_requerida  date not null,
  prioridad        text not null default 'MEDIA' check (prioridad in ('BAJA', 'MEDIA', 'ALTA', 'URGENTE')),
  moneda           text not null default 'USD' check (moneda ~ '^[A-Z]{3}$'),
  monto_estimado   numeric(14, 2) not null default 0,
  estado           text not null default 'BORRADOR'
                   check (estado in ('BORRADOR', 'EN_APROBACION', 'APROBADA', 'RECHAZADA', 'ANULADA')),
  ronda            integer not null default 0,            -- n.º de veces enviada a aprobación
  nivel_actual     integer,
  niveles_total    integer,
  comprador_id     uuid references public.perfiles(id),   -- Fase 3
  enviada_en       timestamptz,
  aprobada_en      timestamptz,
  cerrada_en       timestamptz,
  creado_en        timestamptz not null default now(),
  creado_por       uuid default auth.uid(),
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid default auth.uid()
);
create index solicitudes_solicitante_idx on public.solicitudes(solicitante_id);
create index solicitudes_area_idx on public.solicitudes(area_id);
create index solicitudes_estado_idx on public.solicitudes(estado);

create table public.solicitud_lineas (
  id                uuid primary key default gen_random_uuid(),
  solicitud_id      uuid not null references public.solicitudes(id),
  orden             integer not null default 1,
  descripcion       text not null check (length(trim(descripcion)) between 2 and 500),
  cantidad          numeric(14, 3) not null check (cantidad > 0),
  unidad            text not null default 'UND' check (length(trim(unidad)) between 1 and 20),
  precio_estimado   numeric(14, 2) not null check (precio_estimado >= 0),
  subtotal          numeric(16, 2) generated always as (round(cantidad * precio_estimado, 2)) stored,
  creado_en         timestamptz not null default now()
);
create index solicitud_lineas_solicitud_idx on public.solicitud_lineas(solicitud_id);

-- -----------------------------------------------------------------------------
-- Reglas de aprobación
-- -----------------------------------------------------------------------------
create table public.reglas_aprobacion (
  id               uuid primary key default gen_random_uuid(),
  nombre           text not null check (length(trim(nombre)) between 3 and 120),
  area_id          uuid references public.areas(id),               -- null = todas
  categoria_id     uuid references public.categorias_compra(id),   -- null = todas
  monto_desde      numeric(14, 2) not null default 0 check (monto_desde >= 0),
  monto_hasta      numeric(14, 2) check (monto_hasta is null or monto_hasta > monto_desde),
  nivel            integer not null check (nivel between 1 and 5),
  tipo_aprobador   text not null check (tipo_aprobador in ('APROBADOR_AREA', 'JEFATURA', 'USUARIO')),
  aprobador_id     uuid references public.perfiles(id),
  activo           boolean not null default true,
  creado_en        timestamptz not null default now(),
  creado_por       uuid default auth.uid(),
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid default auth.uid(),
  check ((tipo_aprobador = 'USUARIO') = (aprobador_id is not null))
);

create table public.aprobaciones (
  id              uuid primary key default gen_random_uuid(),
  solicitud_id    uuid not null references public.solicitudes(id),
  ronda           integer not null,
  nivel           integer not null,
  regla_id        uuid references public.reglas_aprobacion(id),
  tipo_aprobador  text not null check (tipo_aprobador in ('APROBADOR_AREA', 'JEFATURA', 'USUARIO')),
  aprobador_id    uuid references public.perfiles(id),   -- designado (USUARIO) o quien decidió
  decision        text not null default 'PENDIENTE'
                  check (decision in ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'DEVUELTA', 'OMITIDA')),
  comentario      text check (comentario is null or length(comentario) <= 2000),
  decidido_en     timestamptz,
  creado_en       timestamptz not null default now(),
  unique (solicitud_id, ronda, nivel)
);
create index aprobaciones_solicitud_idx on public.aprobaciones(solicitud_id);
create index aprobaciones_pendientes_idx on public.aprobaciones(decision) where decision = 'PENDIENTE';

-- -----------------------------------------------------------------------------
-- Historial de estados (reutilizable para OC en la Fase 3)
-- -----------------------------------------------------------------------------
create table public.historial_estados (
  id               bigint generated always as identity primary key,
  entidad          text not null check (entidad in ('SOLICITUD', 'OC')),
  registro_id      uuid not null,
  estado_anterior  text,
  estado_nuevo     text not null,
  accion           text not null,
  usuario_id       uuid,
  comentario       text,
  ocurrido_en      timestamptz not null default now()
);
create index historial_estados_registro_idx on public.historial_estados(entidad, registro_id);

-- -----------------------------------------------------------------------------
-- Notificaciones en la aplicación
-- -----------------------------------------------------------------------------
create table public.notificaciones (
  id               uuid primary key default gen_random_uuid(),
  destinatario_id  uuid not null references public.perfiles(id),
  tipo             text not null,
  titulo           text not null,
  mensaje          text,
  enlace           text,
  leida            boolean not null default false,
  enviada_correo   boolean not null default false,
  creado_en        timestamptz not null default now()
);
create index notificaciones_destinatario_idx on public.notificaciones(destinatario_id, leida, creado_en desc);

-- =============================================================================
-- Triggers
-- =============================================================================
create trigger sellar before update on public.solicitudes       for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.reglas_aprobacion for each row execute function app.sellar_actualizacion();
create trigger proteger_creacion before update on public.solicitudes       for each row execute function app.proteger_creacion();
create trigger proteger_creacion before update on public.reglas_aprobacion for each row execute function app.proteger_creacion();

create trigger auditar after insert or update or delete on public.solicitudes       for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.solicitud_lineas  for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.reglas_aprobacion for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.aprobaciones      for each row execute function app.registrar_auditoria();

create trigger sin_borrado before delete on public.solicitudes       for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.reglas_aprobacion for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.aprobaciones      for each row execute function app.prohibir_borrado();
create trigger inalterable before update or delete on public.historial_estados
  for each row execute function app.auditoria_inalterable();

-- Área tomada del centro de costo; valida catálogos activos
create or replace function app.completar_solicitud()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_area uuid;
begin
  select cc.area_id into v_area from public.centros_costo cc where cc.id = new.centro_costo_id and cc.activo;
  if v_area is null then
    raise exception 'El centro de costo no existe o está inactivo';
  end if;
  if not exists (select 1 from public.categorias_compra c where c.id = new.categoria_id and c.activo) then
    raise exception 'La categoría no existe o está inactiva';
  end if;
  new.area_id := v_area;
  if tg_op = 'INSERT' and new.fecha_requerida < (now() at time zone 'America/Guayaquil')::date then
    raise exception 'La fecha requerida no puede ser anterior a hoy';
  end if;
  return new;
end;
$$;

create trigger completar before insert or update of centro_costo_id, categoria_id, fecha_requerida on public.solicitudes
  for each row execute function app.completar_solicitud();

-- Monto estimado = suma de las líneas
create or replace function app.recalcular_monto()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.solicitud_id, old.solicitud_id);
begin
  update public.solicitudes s
     set monto_estimado = coalesce((select sum(l.subtotal) from public.solicitud_lineas l where l.solicitud_id = v_id), 0)
   where s.id = v_id;
  return null;
end;
$$;

create trigger recalcular after insert or update or delete on public.solicitud_lineas
  for each row execute function app.recalcular_monto();

-- =============================================================================
-- Funciones de permiso
-- =============================================================================

-- ¿Puede el usuario ver esta solicitud?
create or replace function app.puede_ver_solicitud(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.solicitudes s
    where s.id = p_id
      and (
        s.solicitante_id = (select auth.uid())
        or app.ve_todo()
        or (s.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
        or (s.estado <> 'BORRADOR' or s.ronda > 0) and (
             app.tiene_rol('APROBADOR', s.area_id)
             or exists (select 1 from public.aprobaciones a
                        where a.solicitud_id = s.id and a.aprobador_id = (select auth.uid()))
           )
      )
  );
$$;

-- Usuarios que pueden decidir un nivel de aprobación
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
    );
$$;

create or replace function app.notificar(p_destinatario uuid, p_tipo text, p_titulo text, p_mensaje text, p_enlace text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notificaciones (destinatario_id, tipo, titulo, mensaje, enlace)
  values (p_destinatario, p_tipo, p_titulo, p_mensaje, p_enlace);
$$;

create or replace function app.registrar_estado(p_id uuid, p_antes text, p_despues text, p_accion text, p_comentario text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.historial_estados (entidad, registro_id, estado_anterior, estado_nuevo, accion, usuario_id, comentario)
  values ('SOLICITUD', p_id, p_antes, p_despues, p_accion, auth.uid(), p_comentario);
$$;

-- Notifica a quienes pueden aprobar el nivel actual
create or replace function app.notificar_nivel(p_solicitud uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
  a public.aprobaciones;
  v_uid uuid;
begin
  select * into s from public.solicitudes where id = p_solicitud;
  select * into a from public.aprobaciones
   where solicitud_id = s.id and ronda = s.ronda and nivel = s.nivel_actual;
  for v_uid in select app.aprobadores_elegibles(a.tipo_aprobador, a.aprobador_id, s.area_id, s.solicitante_id) loop
    perform app.notificar(v_uid, 'APROBACION_PENDIENTE',
      'Aprobación pendiente: ' || s.codigo,
      s.titulo || ' · ' || s.moneda || ' ' || to_char(s.monto_estimado, 'FM999G999G990D00'),
      '/solicitudes/' || s.id);
  end loop;
end;
$$;

-- =============================================================================
-- Acciones del flujo (API)
-- =============================================================================

-- Enviar a aprobación
create or replace function public.solicitud_enviar(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s        public.solicitudes;
  r        record;
  v_nivel  integer := 0;
  v_hay    boolean;
begin
  select * into s from public.solicitudes where id = p_id for update;
  if not found or s.solicitante_id <> auth.uid() or not app.usuario_activo() then
    raise exception 'No tiene permiso para enviar esta solicitud' using errcode = 'insufficient_privilege';
  end if;
  if s.estado <> 'BORRADOR' then
    raise exception 'Solo se puede enviar una solicitud en borrador';
  end if;
  if not exists (select 1 from public.solicitud_lineas where solicitud_id = p_id) then
    raise exception 'Agregue al menos una línea antes de enviar';
  end if;
  if s.monto_estimado <= 0 then
    raise exception 'El monto estimado debe ser mayor que cero';
  end if;

  if s.codigo is null then
    s.codigo := app.siguiente_codigo('SOL');
  end if;
  s.ronda := s.ronda + 1;

  -- Un nivel por cada nivel configurado que aplique; la regla más específica gana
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

  -- Sin reglas configuradas: un nivel con el aprobador del área
  if v_nivel = 0 then
    select exists (select 1 from app.aprobadores_elegibles('APROBADOR_AREA', null, s.area_id, s.solicitante_id)) into v_hay;
    if not v_hay then
      raise exception 'No hay un aprobador activo para el área de esta solicitud. Contacte al administrador.';
    end if;
    v_nivel := 1;
    insert into public.aprobaciones (solicitud_id, ronda, nivel, tipo_aprobador)
    values (s.id, s.ronda, 1, 'APROBADOR_AREA');
  end if;

  update public.solicitudes
     set codigo = s.codigo, ronda = s.ronda, estado = 'EN_APROBACION',
         nivel_actual = 1, niveles_total = v_nivel, enviada_en = now()
   where id = s.id;

  perform app.registrar_estado(s.id, 'BORRADOR', 'EN_APROBACION', 'ENVIAR', null);
  perform app.notificar_nivel(s.id);
  return s.codigo;
end;
$$;

-- Aprobar, rechazar o devolver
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

  -- Permiso: debe ser aprobador elegible del nivel, no el solicitante, y no haber aprobado otro nivel de esta ronda
  if v_uid is null or v_uid = s.solicitante_id
     or not exists (select 1 from app.aprobadores_elegibles(a.tipo_aprobador, a.aprobador_id, s.area_id, s.solicitante_id) e(id) where e.id = v_uid)
     or exists (select 1 from public.aprobaciones x where x.solicitud_id = s.id and x.ronda = s.ronda
                and x.aprobador_id = v_uid and x.decision = 'APROBADA') then
    raise exception 'No tiene permiso para decidir este nivel de aprobación' using errcode = 'insufficient_privilege';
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

  update public.aprobaciones set decision = 'OMITIDA'
   where solicitud_id = s.id and ronda = s.ronda and decision = 'PENDIENTE';
  update public.solicitudes
     set estado = v_estado,
         nivel_actual = case when v_estado = 'BORRADOR' then null else nivel_actual end,
         aprobada_en = case when v_estado = 'APROBADA' then now() end,
         cerrada_en = case when v_estado = 'RECHAZADA' then now() end
   where id = s.id;

  perform app.registrar_estado(s.id, 'EN_APROBACION', v_estado, p_decision, v_coment);
  perform app.notificar(s.solicitante_id,
    'SOLICITUD_' || v_estado,
    case v_estado when 'APROBADA' then 'Solicitud aprobada: ' when 'RECHAZADA' then 'Solicitud rechazada: ' else 'Solicitud devuelta para corregir: ' end || s.codigo,
    coalesce(v_coment, s.titulo), '/solicitudes/' || s.id);

  -- Aprobada: avisar a la Jefatura de Compras para asignar comprador
  if v_estado = 'APROBADA' then
    perform app.notificar(j.id, 'SOLICITUD_POR_ASIGNAR', 'Solicitud aprobada por asignar: ' || s.codigo, s.titulo, '/solicitudes/' || s.id)
    from (select distinct ur.usuario_id as id from public.usuario_roles ur join public.perfiles p on p.id = ur.usuario_id
          where ur.rol = 'JEFATURA' and ur.activo and p.activo) j;
  end if;
  return v_estado;
end;
$$;

-- Anular (el solicitante antes de la aprobación final; la Jefatura en cualquier estado no final)
create or replace function public.solicitud_anular(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
  v_motivo text := nullif(trim(p_motivo), '');
begin
  if v_motivo is null then
    raise exception 'Indique el motivo de la anulación';
  end if;
  select * into s from public.solicitudes where id = p_id for update;
  if not found or not app.usuario_activo() then
    raise exception 'No tiene permiso para anular esta solicitud' using errcode = 'insufficient_privilege';
  end if;
  if not (
       (s.solicitante_id = auth.uid() and s.estado in ('BORRADOR', 'EN_APROBACION'))
       or (app.tiene_rol('JEFATURA') and s.estado in ('BORRADOR', 'EN_APROBACION', 'APROBADA'))
     ) then
    raise exception 'No tiene permiso para anular esta solicitud en su estado actual' using errcode = 'insufficient_privilege';
  end if;

  update public.aprobaciones set decision = 'OMITIDA'
   where solicitud_id = s.id and decision = 'PENDIENTE';
  update public.solicitudes set estado = 'ANULADA', cerrada_en = now(), nivel_actual = null where id = s.id;
  perform app.registrar_estado(s.id, s.estado, 'ANULADA', 'ANULAR', v_motivo);
  if s.solicitante_id <> auth.uid() then
    perform app.notificar(s.solicitante_id, 'SOLICITUD_ANULADA', 'Solicitud anulada: ' || coalesce(s.codigo, s.titulo), v_motivo, '/solicitudes/' || s.id);
  end if;
end;
$$;

-- Bandeja: aprobaciones que el usuario puede decidir ahora
create or replace function public.mis_aprobaciones_pendientes()
returns table (solicitud_id uuid, nivel integer, niveles_total integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.nivel_actual, s.niveles_total
  from public.solicitudes s
  join public.aprobaciones a on a.solicitud_id = s.id and a.ronda = s.ronda and a.nivel = s.nivel_actual
  where s.estado = 'EN_APROBACION' and a.decision = 'PENDIENTE'
    and app.usuario_activo()
    and auth.uid() in (select app.aprobadores_elegibles(a.tipo_aprobador, a.aprobador_id, s.area_id, s.solicitante_id))
    and not exists (select 1 from public.aprobaciones x where x.solicitud_id = s.id and x.ronda = s.ronda
                    and x.aprobador_id = auth.uid() and x.decision = 'APROBADA');
$$;

revoke all on function public.solicitud_enviar(uuid) from public, anon;
revoke all on function public.solicitud_decidir(uuid, text, text) from public, anon;
revoke all on function public.solicitud_anular(uuid, text) from public, anon;
revoke all on function public.mis_aprobaciones_pendientes() from public, anon;
grant execute on function public.solicitud_enviar(uuid) to authenticated;
grant execute on function public.solicitud_decidir(uuid, text, text) to authenticated;
grant execute on function public.solicitud_anular(uuid, text) to authenticated;
grant execute on function public.mis_aprobaciones_pendientes() to authenticated;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;

-- =============================================================================
-- Privilegios y RLS
-- =============================================================================
revoke all on public.secuencias_codigo, public.solicitudes, public.solicitud_lineas, public.reglas_aprobacion,
              public.aprobaciones, public.historial_estados, public.notificaciones from anon, authenticated;

grant select on public.solicitudes to authenticated;
grant insert (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad, area_id) on public.solicitudes to authenticated;
grant update (centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad) on public.solicitudes to authenticated;
grant select, delete on public.solicitud_lineas to authenticated;
grant insert (id, solicitud_id, orden, descripcion, cantidad, unidad, precio_estimado) on public.solicitud_lineas to authenticated;
grant update (orden, descripcion, cantidad, unidad, precio_estimado) on public.solicitud_lineas to authenticated;
grant select, insert, update on public.reglas_aprobacion to authenticated;
grant select on public.aprobaciones, public.historial_estados to authenticated;
grant select on public.notificaciones to authenticated;
grant update (leida) on public.notificaciones to authenticated;

alter table public.secuencias_codigo  enable row level security;
alter table public.solicitudes        enable row level security;
alter table public.solicitud_lineas   enable row level security;
alter table public.reglas_aprobacion  enable row level security;
alter table public.aprobaciones       enable row level security;
alter table public.historial_estados  enable row level security;
alter table public.notificaciones     enable row level security;

-- solicitudes
create policy solicitudes_lectura on public.solicitudes
  for select to authenticated using (
    -- el dueño se evalúa sobre la propia fila (necesario al crearla: RETURNING)
    (solicitante_id = (select auth.uid()) and app.usuario_activo())
    or app.puede_ver_solicitud(id)
  );
create policy solicitudes_alta on public.solicitudes
  for insert to authenticated
  with check (
    solicitante_id = (select auth.uid())
    and estado = 'BORRADOR'
    and (app.tiene_rol('SOLICITANTE') or app.tiene_rol('JEFATURA') or app.tiene_rol('APROBADOR'))
  );
create policy solicitudes_cambio_borrador on public.solicitudes
  for update to authenticated
  using (solicitante_id = (select auth.uid()) and estado = 'BORRADOR' and app.usuario_activo())
  with check (solicitante_id = (select auth.uid()) and estado = 'BORRADOR');

-- líneas: visibles con su solicitud; editables solo en borrador propio
create policy lineas_lectura on public.solicitud_lineas
  for select to authenticated using (app.puede_ver_solicitud(solicitud_id));
create policy lineas_escritura on public.solicitud_lineas
  for all to authenticated
  using (exists (select 1 from public.solicitudes s where s.id = solicitud_id
                 and s.solicitante_id = (select auth.uid()) and s.estado = 'BORRADOR') and app.usuario_activo())
  with check (exists (select 1 from public.solicitudes s where s.id = solicitud_id
                      and s.solicitante_id = (select auth.uid()) and s.estado = 'BORRADOR') and app.usuario_activo());

-- reglas: lectura para usuarios activos; gestión solo administrador
create policy reglas_lectura on public.reglas_aprobacion
  for select to authenticated using (app.usuario_activo());
create policy reglas_alta on public.reglas_aprobacion
  for insert to authenticated with check (app.es_admin());
create policy reglas_cambio on public.reglas_aprobacion
  for update to authenticated using (app.es_admin()) with check (app.es_admin());

-- aprobaciones e historial: visibles con su solicitud; se escriben solo por funciones
create policy aprobaciones_lectura on public.aprobaciones
  for select to authenticated using (app.puede_ver_solicitud(solicitud_id));
create policy historial_lectura on public.historial_estados
  for select to authenticated
  using (entidad = 'SOLICITUD' and app.puede_ver_solicitud(registro_id));

-- notificaciones: cada uno las suyas
create policy notificaciones_lectura on public.notificaciones
  for select to authenticated using (destinatario_id = (select auth.uid()));
create policy notificaciones_marcar on public.notificaciones
  for update to authenticated
  using (destinatario_id = (select auth.uid())) with check (destinatario_id = (select auth.uid()));
