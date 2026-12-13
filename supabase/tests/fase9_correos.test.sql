-- Pruebas: personas a informar y registro de envíos del resumen por correo (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into public.areas (id, codigo, nombre) values ('90000000-0000-0000-0000-00000000000a', 'T9-A', 'Área T9');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('91000000-0000-0000-0000-00000000000a', 'T9-CC', 'CC T9', '90000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values ('92000000-0000-0000-0000-000000000001', 'T9 Servicios');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('93000000-0000-0000-0000-000000000001', 'sol@t9.local',  '{"nombre_completo":"Sol"}',  'authenticated', 'authenticated'),
  ('93000000-0000-0000-0000-000000000002', 'apr@t9.local',  '{"nombre_completo":"Apr"}',  'authenticated', 'authenticated'),
  ('93000000-0000-0000-0000-000000000003', 'otro@t9.local', '{"nombre_completo":"Otro"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('93000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('93000000-0000-0000-0000-000000000003', 'SOLICITANTE', null),
  ('93000000-0000-0000-0000-000000000002', 'APROBADOR', '90000000-0000-0000-0000-00000000000a');
update public.reglas_aprobacion set activo = false;

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

select pg_temp.como('93000000-0000-0000-0000-000000000001');
insert into public.solicitudes (id, origen, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, tipo_compra,
                                especificaciones, criterios_aceptacion, lugar_entrega, conocimiento_valor, correos_informar)
values ('94000000-0000-0000-0000-000000000001', 'ASISTENTE', '91000000-0000-0000-0000-00000000000a', '92000000-0000-0000-0000-000000000001',
        'Mantenimiento T9', 'Necesidad de prueba para el área T9 con detalle suficiente', (now() at time zone 'America/Guayaquil')::date + 60,
        'NO_RECURRENTE', 'Especificación de prueba con más de veinte caracteres', 'Conformidad del área', 'Oficina matriz', 'CONOCIDO',
        array['gerencia@t9.local', 'finanzas@t9.local']);
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('94000000-0000-0000-0000-000000000001', 'Ítem', 1, 500);

select is((select correos_informar from public.solicitudes where id = '94000000-0000-0000-0000-000000000001'),
  array['gerencia@t9.local', 'finanzas@t9.local'], 'El solicitante guarda los correos a informar');
select throws_ok($$update public.solicitudes set correos_informar = array['no-es-correo'] where id = '94000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'Rechaza un correo con formato no válido');
select throws_ok($$update public.solicitudes set correos_informar = array['Gerencia@T9.local'] where id = '94000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'Los correos se guardan en minúsculas');
select throws_ok($$update public.solicitudes set correos_informar = array(select 'p' || g || '@t9.local' from generate_series(1, 11) g) where id = '94000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'Máximo 10 personas a informar');

select throws_ok($$insert into public.correos_resumen (solicitud_id, destinatarios, asunto, estado)
  values ('94000000-0000-0000-0000-000000000001', array['gerencia@t9.local'], 'Resumen', 'ENVIADO')$$,
  '42501', null, 'No se registra un envío de una solicitud que sigue en borrador');

select lives_ok($$select public.solicitud_enviar('94000000-0000-0000-0000-000000000001')$$, 'La solicitud se envía');
select lives_ok($$insert into public.correos_resumen (solicitud_id, destinatarios, rechazados, asunto, estado)
  values ('94000000-0000-0000-0000-000000000001', array['gerencia@t9.local'], array['alguien@gmail.com'], 'Resumen T9', 'ENVIADO')$$,
  'El solicitante registra el envío del resumen de su solicitud enviada');
select is((select count(*)::int from public.correos_resumen where solicitud_id = '94000000-0000-0000-0000-000000000001'), 1, 'El solicitante ve el registro');
select throws_ok($$update public.correos_resumen set estado = 'ERROR'$$, '42501', null, 'El registro de envíos no se puede modificar');
select throws_ok($$delete from public.correos_resumen$$, '42501', null, 'El registro de envíos no se puede borrar');

select pg_temp.como('93000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.correos_resumen where solicitud_id = '94000000-0000-0000-0000-000000000001'), 0,
  'Otro solicitante no ve a quién se informó');

select * from finish();
rollback;
