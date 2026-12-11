-- Pruebas de seguridad de la Fase 1 (pgTAP). Ejecutar con: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- ---------------------------------------------------------------------------
-- Datos de prueba (como superusuario: equivale a la carga inicial)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@prueba.local',  '{"nombre_completo":"Ana Admin"}',     'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin2@prueba.local', '{"nombre_completo":"Alberto Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'jefa@prueba.local',   '{"nombre_completo":"Julia Jefa"}',    'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'sol@prueba.local',    '{"nombre_completo":"Sergio Sol"}',    'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c2', 'sol2@prueba.local',   '{"nombre_completo":"Sara Sol"}',      'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d1', 'audi@prueba.local',   '{"nombre_completo":"Andrés Audi"}',   'authenticated', 'authenticated');

select is((select count(*)::int from public.perfiles where email like '%@prueba.local'), 6, 'Se crea un perfil por cada usuario de Auth');
select is((select nombre_completo from public.perfiles where id = '00000000-0000-0000-0000-0000000000a1'), 'Ana Admin', 'El perfil toma el nombre de la invitación');

insert into public.usuario_roles (usuario_id, rol) values
  ('00000000-0000-0000-0000-0000000000a1', 'ADMIN'),
  ('00000000-0000-0000-0000-0000000000b1', 'JEFATURA'),
  ('00000000-0000-0000-0000-0000000000c1', 'SOLICITANTE'),
  ('00000000-0000-0000-0000-0000000000d1', 'AUDITOR');

-- Funciones para simular sesiones
create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.anonimo() returns void language sql as $$
  select set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
$$;

-- ---------------------------------------------------------------------------
-- 1. RLS activado en todas las tablas públicas
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'Todas las tablas del esquema public tienen RLS activado');

-- ---------------------------------------------------------------------------
-- 2. Usuario anónimo: no ve nada
-- ---------------------------------------------------------------------------
select pg_temp.anonimo();
select throws_ok('select * from public.perfiles', '42501', null, 'Anónimo no puede leer perfiles');
select throws_ok('select * from public.areas', '42501', null, 'Anónimo no puede leer áreas');
select throws_ok('select * from public.auditoria', '42501', null, 'Anónimo no puede leer auditoría');
select throws_ok($$select public.registrar_evento('INICIO_SESION')$$, '42501', null, 'Anónimo no puede registrar eventos');
reset role;

-- ---------------------------------------------------------------------------
-- 3. Catálogos: solo el administrador crea y modifica
-- ---------------------------------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select throws_ok($$insert into public.areas (codigo, nombre) values ('X', 'Área X')$$, '42501', null,
  'Solicitante no puede crear áreas');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000b1');
select throws_ok($$insert into public.areas (codigo, nombre) values ('X', 'Área X')$$, '42501', null,
  'Jefatura no puede crear áreas (es tarea del administrador)');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$insert into public.areas (id, codigo, nombre) values ('10000000-0000-0000-0000-000000000001', 'PRB-FIN', 'Finanzas')$$,
  'Administrador crea un área');
select lives_ok($$insert into public.centros_costo (codigo, nombre, area_id) values ('PRB-CC-100', 'Contabilidad', '10000000-0000-0000-0000-000000000001')$$,
  'Administrador crea un centro de costo');
select lives_ok($$update public.areas set nombre = 'Finanzas y Contabilidad' where codigo = 'PRB-FIN'$$,
  'Administrador modifica un área');
select throws_ok($$delete from public.areas where codigo = 'PRB-FIN'$$, '42501', null,
  'Nadie borra áreas: se desactivan');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.areas where codigo = 'PRB-FIN'), 1, 'Solicitante activo puede consultar las áreas');
update public.areas set nombre = 'Hackeado' where codigo = 'PRB-FIN';
reset role;
select is((select nombre from public.areas where codigo = 'PRB-FIN'), 'Finanzas y Contabilidad',
  'Un update del solicitante no modifica nada');

-- ---------------------------------------------------------------------------
-- 4. Roles: visibilidad y asignación
-- ---------------------------------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select is((select count(*)::int from public.usuario_roles), 1, 'Solicitante solo ve sus propios roles');
select throws_ok($$insert into public.usuario_roles (usuario_id, rol) values ('00000000-0000-0000-0000-0000000000c1', 'JEFATURA')$$,
  '42501', null, 'Solicitante no puede darse el rol de Jefatura');
select is((select array_agg(rol)::text from public.mis_roles()), '{SOLICITANTE}', 'mis_roles devuelve los roles vigentes');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000b1');
select ok((select count(*)::int from public.usuario_roles) >= 4, 'Jefatura ve todas las asignaciones');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
select lives_ok($$insert into public.usuario_roles (usuario_id, rol) values ('00000000-0000-0000-0000-0000000000c2', 'SOLICITANTE')$$,
  'Administrador asigna un rol a otro usuario');
select throws_like($$insert into public.usuario_roles (usuario_id, rol) values ('00000000-0000-0000-0000-0000000000a1', 'AUDITOR')$$,
  '%propios roles%', 'Administrador no puede asignarse roles a sí mismo');
select throws_like($$insert into public.usuario_roles (usuario_id, rol) values ('00000000-0000-0000-0000-0000000000c1', 'ADMIN')$$,
  '%roles operativos%', 'Un usuario operativo no puede ser además administrador');
select lives_ok($$insert into public.usuario_roles (usuario_id, rol) values ('00000000-0000-0000-0000-0000000000a2', 'ADMIN')$$,
  'Administrador crea un segundo administrador');
reset role;

-- ---------------------------------------------------------------------------
-- 5. Perfiles: nadie se modifica a sí mismo el estado; usuarios inactivos no ven nada
-- ---------------------------------------------------------------------------
select pg_temp.como('00000000-0000-0000-0000-0000000000a1');
select throws_like($$update public.perfiles set activo = false where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '%propio estado%', 'Administrador no puede desactivarse a sí mismo');
select lives_ok($$update public.perfiles set activo = false where id = '00000000-0000-0000-0000-0000000000c2'$$,
  'Administrador desactiva a otro usuario');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000c2');
select is((select count(*)::int from public.areas), 0, 'Usuario desactivado ya no ve catálogos');
select is((select count(*)::int from public.mis_roles()), 0, 'Usuario desactivado no tiene roles vigentes');
reset role;

-- El último administrador no puede quedar inactivo
select pg_temp.como('00000000-0000-0000-0000-0000000000a2');
select lives_ok($$update public.perfiles set activo = false where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'Un administrador desactiva al otro mientras quede uno activo');
reset role;
select set_config('request.jwt.claims', '{}', true);
-- Aísla la prueba de administradores que existan fuera de ella (se revierte al final)
update public.usuario_roles set activo = false
where rol = 'ADMIN' and usuario_id not in ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2');
select throws_like($$update public.perfiles set activo = false where id = '00000000-0000-0000-0000-0000000000a2'$$,
  '%al menos un administrador%', 'No se puede desactivar al último administrador');

-- ---------------------------------------------------------------------------
-- 6. Auditoría: automática, visible según perfil e inalterable
-- ---------------------------------------------------------------------------
select ok(exists(select 1 from public.auditoria where tabla = 'areas' and accion = 'CAMBIO'
                 and usuario_id = '00000000-0000-0000-0000-0000000000a1' and 'nombre' = any(campos_cambiados)),
  'El cambio de nombre del área queda auditado con usuario y campo');

select pg_temp.como('00000000-0000-0000-0000-0000000000c1');
select lives_ok($$select public.registrar_evento('INICIO_SESION')$$, 'Usuario registra su inicio de sesión');
select is((select count(*)::int from public.auditoria where usuario_id <> '00000000-0000-0000-0000-0000000000c1' or usuario_id is null), 0,
  'Solicitante solo ve sus propios eventos de auditoría');
reset role;

select pg_temp.como('00000000-0000-0000-0000-0000000000d1');
select ok((select count(*) from public.auditoria) > 5, 'Auditor ve toda la auditoría');
select throws_ok($$insert into public.auditoria (tabla, accion) values ('x', 'EVENTO')$$, '42501', null,
  'Nadie inserta auditoría a mano');
reset role;

select throws_like($$delete from public.auditoria$$, '%no se puede modificar%',
  'La auditoría no se puede borrar ni siquiera con privilegios de base de datos');

select * from finish();
rollback;
