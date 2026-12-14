-- Pruebas: autorregistro de solicitantes y restricción por dominio (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.areas (id, codigo, nombre) values ('b0000000-0000-0000-0000-00000000000a', 'T11-A', 'Área T11');

-- 1. Sin dominios configurados (etapa de pruebas): cualquier correo
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('b1000000-0000-0000-0000-000000000001', 'persona@gmail.com',
   '{"nombre_completo":"Persona Nueva","autorregistro":"true","area_id":"b0000000-0000-0000-0000-00000000000a","cargo":"Gerente"}', 'authenticated', 'authenticated');
select is((select array_agg(rol)::text[] from public.usuario_roles where usuario_id = 'b1000000-0000-0000-0000-000000000001'),
  array['SOLICITANTE'], 'Quien se registra solo recibe únicamente el rol Solicitante');
select is((select nombre_completo from public.perfiles where id = 'b1000000-0000-0000-0000-000000000001'), 'Persona Nueva', 'Se crea su perfil con su nombre');
select ok((select area_id is null and cargo is null from public.perfiles where id = 'b1000000-0000-0000-0000-000000000001'),
  'No puede elegir su área ni su cargo al registrarse');

-- 2. Usuarios invitados por el administrador: sin rol automático
insert into auth.users (id, email, raw_user_meta_data, aud, role, invited_at) values
  ('b1000000-0000-0000-0000-000000000002', 'invitado@t11.local', '{"nombre_completo":"Invitado","autorregistro":"true"}', 'authenticated', 'authenticated', now());
select is((select count(*)::int from public.usuario_roles where usuario_id = 'b1000000-0000-0000-0000-000000000002'), 0,
  'Un usuario invitado no recibe el rol automático (lo asigna el administrador)');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('b1000000-0000-0000-0000-000000000003', 'manual@t11.local', '{"nombre_completo":"Manual"}', 'authenticated', 'authenticated');
select is((select count(*)::int from public.usuario_roles where usuario_id = 'b1000000-0000-0000-0000-000000000003'), 0,
  'Un usuario creado desde el panel tampoco recibe rol automático');

-- 3. Con dominios configurados (antes de producción): solo correos de la empresa
insert into public.registro_dominios (dominio) values ('t11empresa.com');
select throws_like($$insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('b1000000-0000-0000-0000-000000000004', 'externo@gmail.com', '{"nombre_completo":"Externo","autorregistro":"true"}', 'authenticated', 'authenticated')$$,
  '%correo de la empresa%', 'Con dominios configurados se rechaza un correo externo');
select lives_ok($$insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('b1000000-0000-0000-0000-000000000005', 'Ana@T11Empresa.com', '{"nombre_completo":"Ana","autorregistro":"true"}', 'authenticated', 'authenticated')$$,
  'Se acepta el correo de la empresa (sin distinguir mayúsculas)');

select is(public.registro_permitido('x@gmail.com'), false, 'La pantalla de registro sabe que un correo externo no se acepta');
select is(public.registro_permitido('x@T11EMPRESA.com'), true, 'y que el de la empresa sí');

-- 4. Solo el administrador configura los dominios
create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
select pg_temp.como('b1000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.registro_dominios), 0, 'Un solicitante no ve los dominios configurados');
select throws_ok($$insert into public.registro_dominios (dominio) values ('otro.com')$$, '42501', null, 'Un solicitante no puede agregar dominios');

select * from finish();
rollback;
