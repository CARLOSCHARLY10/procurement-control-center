-- =============================================================================
-- Fase 8.3 — Autorregistro de solicitantes (etapa de pruebas)
--
-- Cualquier persona puede crear su cuenta desde «Crear cuenta» y recibe solo
-- el rol Solicitante. Los roles con privilegios (Aprobador, Comprador,
-- Jefatura, Auditor, Administración) los sigue asignando un administrador y
-- siguen exigiendo verificación en dos pasos.
--
-- Restricción por dominio, lista para activar antes de producción: si la tabla
-- registro_dominios tiene al menos un dominio, solo se aceptan correos de esos
-- dominios. Vacía = cualquier correo (situación actual de pruebas).
--   insert into public.registro_dominios (dominio) values ('miempresa.com');
--
-- Aditiva: los usuarios invitados por el administrador no cambian (no reciben
-- el rol automático). Requiere activar «Allow new users to sign up» en
-- Supabase (Authentication → Sign In / Providers).
-- =============================================================================

-- 1. Dominios permitidos para el autorregistro (vacía = cualquiera)
create table public.registro_dominios (
  dominio    text primary key check (dominio = lower(dominio) and dominio ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  creado_en  timestamptz not null default now(),
  creado_por uuid default auth.uid()
);
alter table public.registro_dominios enable row level security;
create policy registro_dominios_admin on public.registro_dominios
  for all to authenticated using (app.tiene_rol('ADMIN')) with check (app.tiene_rol('ADMIN'));
grant select, insert, delete on public.registro_dominios to authenticated;
create trigger auditar after insert or update or delete on public.registro_dominios
  for each row execute function app.registrar_auditoria();

-- 2. Validación antes de crear el usuario (vale también si se llama a la API de Auth directamente)
create or replace function app.validar_autorregistro()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(new.raw_user_meta_data ->> 'autorregistro', '') = 'true' and new.invited_at is null
     and exists (select 1 from public.registro_dominios)
     and split_part(lower(new.email), '@', 2) not in (select dominio from public.registro_dominios) then
    raise exception 'El registro solo está permitido con el correo de la empresa' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke all on function app.validar_autorregistro() from public;
create trigger validar_autorregistro before insert on auth.users
  for each row execute function app.validar_autorregistro();

-- 3. Perfil y rol Solicitante automático para quien se registra solo
create or replace function app.crear_perfil_desde_auth()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_auto boolean := coalesce(new.raw_user_meta_data ->> 'autorregistro', '') = 'true' and new.invited_at is null;
begin
  insert into public.perfiles (id, nombre_completo, email, area_id, cargo)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre_completo'), ''), split_part(new.email, '@', 1)), 120),
    lower(new.email),
    -- Quien se registra solo no elige su área ni su cargo: los asigna el administrador
    case when v_auto then null else nullif(new.raw_user_meta_data ->> 'area_id', '')::uuid end,
    case when v_auto then null else nullif(trim(new.raw_user_meta_data ->> 'cargo'), '') end
  );
  if v_auto then
    insert into public.usuario_roles (usuario_id, rol, area_id) values (new.id, 'SOLICITANTE', null);
  end if;
  return new;
end;
$$;

-- 4. Para la pantalla de registro: ¿se acepta este correo? (solo responde sí o no, no revela la lista)
create or replace function public.registro_permitido(p_email text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not exists (select 1 from public.registro_dominios)
      or split_part(lower(coalesce(p_email, '')), '@', 2) in (select dominio from public.registro_dominios);
$$;
revoke all on function public.registro_permitido(text) from public;
grant execute on function public.registro_permitido(text) to anon, authenticated;
