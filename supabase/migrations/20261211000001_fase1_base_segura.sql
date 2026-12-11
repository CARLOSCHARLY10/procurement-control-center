-- =============================================================================
-- Procurement Control Center - Grupo Consenso
-- Fase 1: base segura (usuarios, roles, catálogos, RLS y auditoría)
-- =============================================================================
-- Principios:
--   * RLS activado en TODAS las tablas de negocio.
--   * Ningún borrado físico: se desactiva (activo = false).
--   * La auditoría la escribe la base de datos mediante triggers y no se puede
--     modificar ni borrar.
--   * Las funciones auxiliares viven en el esquema "app", que NO se publica en
--     la API (solo se usa dentro de las políticas).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Catálogo de roles
-- -----------------------------------------------------------------------------
create table public.roles (
  codigo       text primary key check (codigo ~ '^[A-Z_]+$'),
  nombre       text not null,
  descripcion  text not null,
  operativo    boolean not null default true  -- participa en la operación de compras
);

insert into public.roles (codigo, nombre, descripcion, operativo) values
  ('ADMIN',       'Administrador',        'Gestiona usuarios, roles, catálogos y parámetros. No opera compras.', false),
  ('JEFATURA',    'Jefatura de Compras',  'Consulta todas las solicitudes y órdenes, asigna compradores.',         true),
  ('COMPRADOR',   'Comprador',            'Gestiona las solicitudes y órdenes que tiene asignadas.',               true),
  ('SOLICITANTE', 'Solicitante',          'Crea y consulta sus requerimientos de compra.',                        true),
  ('APROBADOR',   'Aprobador',            'Aprueba, rechaza o devuelve solicitudes de su ámbito.',                 true),
  ('AUDITOR',     'Auditor',              'Consulta toda la información y el historial en modo lectura.',          false);

-- -----------------------------------------------------------------------------
-- Organización
-- -----------------------------------------------------------------------------
create table public.areas (
  id                    uuid primary key default gen_random_uuid(),
  codigo                text not null unique check (length(trim(codigo)) between 1 and 20),
  nombre                text not null check (length(trim(nombre)) between 2 and 120),
  gerencia_responsable  text check (gerencia_responsable is null or length(gerencia_responsable) <= 120),
  activo                boolean not null default true,
  creado_en             timestamptz not null default now(),
  creado_por            uuid default auth.uid(),
  actualizado_en        timestamptz not null default now(),
  actualizado_por       uuid default auth.uid()
);

create table public.centros_costo (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique check (length(trim(codigo)) between 1 and 30),
  nombre           text not null check (length(trim(nombre)) between 2 and 120),
  area_id          uuid not null references public.areas(id),
  activo           boolean not null default true,
  creado_en        timestamptz not null default now(),
  creado_por       uuid default auth.uid(),
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid default auth.uid()
);
create index centros_costo_area_idx on public.centros_costo(area_id);

-- -----------------------------------------------------------------------------
-- Perfiles (uno por usuario de Supabase Auth)
-- -----------------------------------------------------------------------------
create table public.perfiles (
  id               uuid primary key references auth.users(id) on delete restrict,
  nombre_completo  text not null check (length(trim(nombre_completo)) between 2 and 120),
  email            text not null unique,
  cargo            text check (cargo is null or length(cargo) <= 120),
  area_id          uuid references public.areas(id),
  activo           boolean not null default true,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid default auth.uid()
);
create index perfiles_area_idx on public.perfiles(area_id);

create table public.categorias_compra (
  id                   uuid primary key default gen_random_uuid(),
  nombre               text not null unique check (length(trim(nombre)) between 2 and 120),
  descripcion          text check (descripcion is null or length(descripcion) <= 500),
  comprador_defecto_id uuid references public.perfiles(id),
  dias_atencion        integer check (dias_atencion is null or dias_atencion between 1 and 365),
  activo               boolean not null default true,
  creado_en            timestamptz not null default now(),
  creado_por           uuid default auth.uid(),
  actualizado_en       timestamptz not null default now(),
  actualizado_por      uuid default auth.uid()
);

-- -----------------------------------------------------------------------------
-- Asignación de roles a usuarios (con alcance opcional por área y vigencia)
-- -----------------------------------------------------------------------------
create table public.usuario_roles (
  id               uuid primary key default gen_random_uuid(),
  usuario_id       uuid not null references public.perfiles(id),
  rol              text not null references public.roles(codigo),
  area_id          uuid references public.areas(id),  -- null = todas las áreas
  vigente_desde    date not null default current_date,
  vigente_hasta    date,
  activo           boolean not null default true,
  creado_en        timestamptz not null default now(),
  creado_por       uuid default auth.uid(),
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid default auth.uid(),
  check (vigente_hasta is null or vigente_hasta >= vigente_desde)
);
create index usuario_roles_usuario_idx on public.usuario_roles(usuario_id);
-- No se permite el mismo rol activo dos veces para el mismo usuario y alcance
create unique index usuario_roles_unico_activo
  on public.usuario_roles (usuario_id, rol, coalesce(area_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where activo;

-- -----------------------------------------------------------------------------
-- Auditoría (solo se agrega; nunca se modifica ni se borra)
-- -----------------------------------------------------------------------------
create table public.auditoria (
  id                bigint generated always as identity primary key,
  ocurrido_en       timestamptz not null default now(),
  usuario_id        uuid,
  usuario_email     text,
  tabla             text not null,
  registro_id       text,
  accion            text not null check (accion in ('ALTA', 'CAMBIO', 'BAJA', 'EVENTO')),
  evento            text,
  datos_antes       jsonb,
  datos_despues     jsonb,
  campos_cambiados  text[],
  origen            text not null default 'aplicacion'
);
create index auditoria_registro_idx on public.auditoria(tabla, registro_id);
create index auditoria_fecha_idx on public.auditoria(ocurrido_en desc);
create index auditoria_usuario_idx on public.auditoria(usuario_id);

-- =============================================================================
-- Funciones auxiliares de seguridad (esquema app, no expuesto en la API)
-- =============================================================================

-- ¿El usuario de la sesión existe y está activo?
create or replace function app.usuario_activo()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.perfiles p
    where p.id = (select auth.uid()) and p.activo
  );
$$;

-- ¿El usuario de la sesión tiene un rol vigente? (opcionalmente para un área)
create or replace function app.tiene_rol(p_rol text, p_area uuid default null)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.usuario_roles ur
    join public.perfiles p on p.id = ur.usuario_id
    where ur.usuario_id = (select auth.uid())
      and p.activo
      and ur.activo
      and ur.rol = p_rol
      and ur.vigente_desde <= current_date
      and (ur.vigente_hasta is null or ur.vigente_hasta >= current_date)
      and (p_area is null or ur.area_id is null or ur.area_id = p_area)
  );
$$;

create or replace function app.es_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.tiene_rol('ADMIN'); $$;

-- Puede ver información de toda la organización en modo consulta
create or replace function app.ve_todo()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.tiene_rol('ADMIN') or app.tiene_rol('JEFATURA') or app.tiene_rol('AUDITOR'); $$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;

-- =============================================================================
-- Triggers genéricos
-- =============================================================================

-- Sella fecha y usuario de la última modificación
create or replace function app.sellar_actualizacion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := auth.uid();
  return new;
end;
$$;

create trigger sellar before update on public.areas             for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.centros_costo     for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.perfiles          for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.categorias_compra for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.usuario_roles     for each row execute function app.sellar_actualizacion();

-- Impide que se cambie quién creó un registro o cuándo
create or replace function app.proteger_creacion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.creado_en := old.creado_en;
  new.creado_por := old.creado_por;
  return new;
end;
$$;

create trigger proteger_creacion before update on public.areas             for each row execute function app.proteger_creacion();
create trigger proteger_creacion before update on public.centros_costo     for each row execute function app.proteger_creacion();
create trigger proteger_creacion before update on public.categorias_compra for each row execute function app.proteger_creacion();
create trigger proteger_creacion before update on public.usuario_roles     for each row execute function app.proteger_creacion();

-- Registro de auditoría automático
create or replace function app.registrar_auditoria()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_antes   jsonb;
  v_despues jsonb;
  v_campos  text[];
  v_accion  text;
  v_id      text;
  v_uid     uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    v_accion := 'ALTA';
    v_despues := to_jsonb(new);
    v_id := v_despues ->> 'id';
  elsif tg_op = 'UPDATE' then
    v_accion := 'CAMBIO';
    v_antes := to_jsonb(old);
    v_despues := to_jsonb(new);
    v_id := v_despues ->> 'id';
    select array_agg(k order by k) into v_campos
    from jsonb_object_keys(v_despues) k
    where (v_antes -> k) is distinct from (v_despues -> k)
      and k not in ('actualizado_en', 'actualizado_por');
    if v_campos is null then
      return new;  -- nada relevante cambió
    end if;
  else
    v_accion := 'BAJA';
    v_antes := to_jsonb(old);
    v_id := v_antes ->> 'id';
  end if;

  insert into public.auditoria (usuario_id, usuario_email, tabla, registro_id, accion,
                                datos_antes, datos_despues, campos_cambiados, origen)
  values (v_uid,
          (select p.email from public.perfiles p where p.id = v_uid),
          tg_table_name, v_id, v_accion, v_antes, v_despues, v_campos,
          case when v_uid is null then 'sistema' else 'aplicacion' end);

  return coalesce(new, old);
end;
$$;

create trigger auditar after insert or update or delete on public.areas             for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.centros_costo     for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.perfiles          for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.categorias_compra for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.usuario_roles     for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.roles             for each row execute function app.registrar_auditoria();

-- La auditoría es inalterable, incluso para cuentas con privilegios de servicio
create or replace function app.auditoria_inalterable()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'La auditoría no se puede modificar ni borrar'
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger inalterable before update or delete on public.auditoria
  for each row execute function app.auditoria_inalterable();
create trigger inalterable_truncate before truncate on public.auditoria
  for each statement execute function app.auditoria_inalterable();

-- Impide borrados físicos en tablas maestras: se debe desactivar
create or replace function app.prohibir_borrado()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'No se permite borrar registros de %. Desactívelo en su lugar.', tg_table_name
    using errcode = 'insufficient_privilege';
end;
$$;

create trigger sin_borrado before delete on public.areas             for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.centros_costo     for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.perfiles          for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.categorias_compra for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.usuario_roles     for each row execute function app.prohibir_borrado();

-- =============================================================================
-- Reglas de negocio sobre roles
-- =============================================================================
create or replace function app.validar_usuario_rol()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_admins_restantes integer;
begin
  -- Separación de funciones: nadie se asigna ni se modifica roles a sí mismo
  if auth.uid() is not null and new.usuario_id = auth.uid() then
    raise exception 'No puede asignarse ni modificar sus propios roles'
      using errcode = 'insufficient_privilege';
  end if;

  if tg_op = 'UPDATE' then
    if new.usuario_id <> old.usuario_id or new.rol <> old.rol then
      raise exception 'No se puede cambiar el usuario ni el rol de una asignación; cree una nueva';
    end if;
  end if;

  -- Un administrador no puede acumular roles operativos (y viceversa)
  if new.activo then
    if new.rol = 'ADMIN' and exists (
         select 1 from public.usuario_roles ur join public.roles r on r.codigo = ur.rol
         where ur.usuario_id = new.usuario_id and ur.activo and r.operativo and ur.id <> new.id) then
      raise exception 'Un administrador no puede tener roles operativos de compras';
    end if;
    if exists (select 1 from public.roles r where r.codigo = new.rol and r.operativo) and exists (
         select 1 from public.usuario_roles ur
         where ur.usuario_id = new.usuario_id and ur.activo and ur.rol = 'ADMIN' and ur.id <> new.id) then
      raise exception 'Un administrador no puede tener roles operativos de compras';
    end if;
  end if;

  -- Siempre debe quedar al menos un administrador activo
  if tg_op = 'UPDATE' and old.rol = 'ADMIN' and old.activo and not new.activo then
    select count(*) into v_admins_restantes
    from public.usuario_roles ur join public.perfiles p on p.id = ur.usuario_id
    where ur.rol = 'ADMIN' and ur.activo and p.activo and ur.id <> old.id;
    if v_admins_restantes = 0 then
      raise exception 'Debe existir al menos un administrador activo';
    end if;
  end if;

  return new;
end;
$$;

create trigger validar before insert or update on public.usuario_roles
  for each row execute function app.validar_usuario_rol();

-- Perfiles: un usuario no puede desactivarse a sí mismo ni cambiar su propio correo
create or replace function app.validar_perfil()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.email <> old.email then
    raise exception 'El correo se gestiona desde la cuenta de acceso, no desde el perfil';
  end if;
  if auth.uid() is not null and new.id = auth.uid() and (new.activo <> old.activo or new.area_id is distinct from old.area_id) then
    raise exception 'No puede cambiar su propio estado ni su área'
      using errcode = 'insufficient_privilege';
  end if;
  if old.activo and not new.activo and exists (
       select 1 from public.usuario_roles ur where ur.usuario_id = new.id and ur.rol = 'ADMIN' and ur.activo)
     and not exists (
       select 1 from public.usuario_roles ur join public.perfiles p on p.id = ur.usuario_id
       where ur.rol = 'ADMIN' and ur.activo and p.activo and p.id <> new.id) then
    raise exception 'Debe existir al menos un administrador activo';
  end if;
  return new;
end;
$$;

create trigger validar before update on public.perfiles
  for each row execute function app.validar_perfil();

-- Crea el perfil automáticamente cuando Auth crea (invita) un usuario
create or replace function app.crear_perfil_desde_auth()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre_completo, email, area_id, cargo)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre_completo'), ''), split_part(new.email, '@', 1)),
    lower(new.email),
    nullif(new.raw_user_meta_data ->> 'area_id', '')::uuid,
    nullif(trim(new.raw_user_meta_data ->> 'cargo'), '')
  );
  return new;
end;
$$;

create trigger crear_perfil after insert on auth.users
  for each row execute function app.crear_perfil_desde_auth();

-- =============================================================================
-- Funciones públicas (API) con validación propia
-- =============================================================================

-- Roles vigentes del usuario de la sesión
create or replace function public.mis_roles()
returns table (rol text, area_id uuid)
language sql stable security definer set search_path = ''
as $$
  select ur.rol, ur.area_id
  from public.usuario_roles ur
  join public.perfiles p on p.id = ur.usuario_id
  where ur.usuario_id = (select auth.uid())
    and p.activo and ur.activo
    and ur.vigente_desde <= current_date
    and (ur.vigente_hasta is null or ur.vigente_hasta >= current_date);
$$;

-- Registra eventos de seguridad (inicio y cierre de sesión, descargas, etc.)
create or replace function public.registrar_evento(p_evento text, p_detalle jsonb default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sesión requerida' using errcode = 'insufficient_privilege';
  end if;
  if p_evento not in ('INICIO_SESION', 'CIERRE_SESION', 'CAMBIO_CLAVE', 'EXPORTACION', 'DESCARGA_ADJUNTO') then
    raise exception 'Evento no permitido';
  end if;
  insert into public.auditoria (usuario_id, usuario_email, tabla, registro_id, accion, evento, datos_despues, origen)
  values (auth.uid(),
          (select p.email from public.perfiles p where p.id = auth.uid()),
          'sesion', auth.uid()::text, 'EVENTO', p_evento, p_detalle, 'aplicacion');
end;
$$;

revoke all on function public.mis_roles() from public, anon;
revoke all on function public.registrar_evento(text, jsonb) from public, anon;
grant execute on function public.mis_roles() to authenticated;
grant execute on function public.registrar_evento(text, jsonb) to authenticated;

-- =============================================================================
-- Privilegios: nada para usuarios anónimos, mínimo para autenticados
-- =============================================================================
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, public;

grant select on public.roles to authenticated;
grant select, insert, update on public.areas, public.centros_costo, public.categorias_compra to authenticated;
grant select on public.perfiles to authenticated;
grant update (nombre_completo, cargo, area_id, activo) on public.perfiles to authenticated;
grant select, insert on public.usuario_roles to authenticated;
grant update (area_id, vigente_desde, vigente_hasta, activo) on public.usuario_roles to authenticated;
grant select on public.auditoria to authenticated;

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.roles             enable row level security;
alter table public.areas             enable row level security;
alter table public.centros_costo     enable row level security;
alter table public.perfiles          enable row level security;
alter table public.categorias_compra enable row level security;
alter table public.usuario_roles     enable row level security;
alter table public.auditoria         enable row level security;

-- roles: lectura para usuarios activos
create policy roles_lectura on public.roles
  for select to authenticated using (app.usuario_activo());

-- catálogos: lectura para activos, alta y cambio solo administrador
create policy areas_lectura on public.areas
  for select to authenticated using (app.usuario_activo());
create policy areas_alta on public.areas
  for insert to authenticated with check (app.es_admin());
create policy areas_cambio on public.areas
  for update to authenticated using (app.es_admin()) with check (app.es_admin());

create policy centros_lectura on public.centros_costo
  for select to authenticated using (app.usuario_activo());
create policy centros_alta on public.centros_costo
  for insert to authenticated with check (app.es_admin());
create policy centros_cambio on public.centros_costo
  for update to authenticated using (app.es_admin()) with check (app.es_admin());

create policy categorias_lectura on public.categorias_compra
  for select to authenticated using (app.usuario_activo());
create policy categorias_alta on public.categorias_compra
  for insert to authenticated with check (app.es_admin());
create policy categorias_cambio on public.categorias_compra
  for update to authenticated using (app.es_admin()) with check (app.es_admin());

-- perfiles: directorio visible para usuarios activos (nombres en solicitudes y OC);
-- solo el administrador cambia datos de otros usuarios.
create policy perfiles_lectura on public.perfiles
  for select to authenticated using (app.usuario_activo() or id = (select auth.uid()));
create policy perfiles_cambio_admin on public.perfiles
  for update to authenticated using (app.es_admin()) with check (app.es_admin());

-- usuario_roles: cada uno ve los suyos; admin, jefatura y auditor ven todos
create policy usuario_roles_lectura on public.usuario_roles
  for select to authenticated
  using (usuario_id = (select auth.uid()) or app.ve_todo());
create policy usuario_roles_alta on public.usuario_roles
  for insert to authenticated with check (app.es_admin());
create policy usuario_roles_cambio on public.usuario_roles
  for update to authenticated using (app.es_admin()) with check (app.es_admin());

-- auditoría: lectura para admin, jefatura y auditor; cada usuario ve sus eventos.
-- Nadie inserta directamente: solo los triggers y registrar_evento().
create policy auditoria_lectura on public.auditoria
  for select to authenticated
  using (app.ve_todo() or usuario_id = (select auth.uid()));
