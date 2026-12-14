-- Pruebas: compras urgentes del asistente — correo obligatorio, aprobación de la gerencia
-- clasificada y verificada por la Jefatura de Compras antes de gestionar (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.areas (id, codigo, nombre) values ('a0000000-0000-0000-0000-00000000000a', 'T10-A', 'Área T10');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('a1000000-0000-0000-0000-00000000000a', 'T10-CC', 'CC T10', 'a0000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values ('a2000000-0000-0000-0000-000000000001', 'T10 Equipos');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('a3000000-0000-0000-0000-000000000001', 'sol@t10.local',  '{"nombre_completo":"Sol T10"}',  'authenticated', 'authenticated'),
  ('a3000000-0000-0000-0000-000000000002', 'jef@t10.local',  '{"nombre_completo":"Jefa T10"}', 'authenticated', 'authenticated'),
  ('a3000000-0000-0000-0000-000000000003', 'com@t10.local',  '{"nombre_completo":"Comp T10"}', 'authenticated', 'authenticated'),
  ('a3000000-0000-0000-0000-000000000004', 'apr@t10.local',  '{"nombre_completo":"Apr T10"}',  'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('a3000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('a3000000-0000-0000-0000-000000000002', 'JEFATURA', null),
  ('a3000000-0000-0000-0000-000000000003', 'COMPRADOR', null),
  ('a3000000-0000-0000-0000-000000000004', 'APROBADOR', 'a0000000-0000-0000-0000-00000000000a');
update public.reglas_aprobacion set activo = false;

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.hoy() returns date language sql as $$ select (now() at time zone 'America/Guayaquil')::date $$;

select pg_temp.como('a3000000-0000-0000-0000-000000000001');
insert into public.solicitudes (id, origen, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad,
                                especificaciones, criterios_aceptacion, lugar_entrega, conocimiento_valor,
                                criterio_prioridad_id, justificacion_urgencia, impacto_no_compra, respuestas_asistente)
values ('a4000000-0000-0000-0000-000000000001', 'ASISTENTE', 'a1000000-0000-0000-0000-00000000000a', 'a2000000-0000-0000-0000-000000000001',
        'Bomba de agua T10', 'Reposición de la bomba de agua dañada del edificio', app.sumar_dias_habiles(pg_temp.hoy(), 5), 'URGENTE',
        'Bomba centrífuga 2 HP con instalación incluida', 'Bomba instalada y funcionando', 'Edificio matriz', 'CONOCIDO',
        (select id from public.criterios_prioridad where prioridad = 'URGENTE' order by orden limit 1),
        'La bomba principal se quemó el lunes y el edificio no tiene agua desde entonces', 'Se suspende la atención al público',
        '{"estado":{"r":{"urg_aprobacion":"GERENCIA_GENERAL"}}}');
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('a4000000-0000-0000-0000-000000000001', 'Bomba', 1, 900);
reset role;
insert into public.adjuntos (id, entidad, registro_id, nombre_archivo, tipo_mime, tamano_bytes, ruta, cargado, subido_por, tipo_documento)
values ('a5000000-0000-0000-0000-000000000001', 'SOLICITUD', 'a4000000-0000-0000-0000-000000000001', 'cualquier-cosa.pdf', 'application/pdf', 1000,
        'prueba/t10/doc.pdf', true, 'a3000000-0000-0000-0000-000000000001', 'OTRO');
select pg_temp.como('a3000000-0000-0000-0000-000000000001');

-- 1. Envío
select throws_like($$select public.solicitud_enviar('a4000000-0000-0000-0000-000000000001')$$, '%al menos un correo%',
  'Una compra urgente del asistente sin correos a informar no se envía');
update public.solicitudes set correos_informar = array['gerencia@t10.local'] where id = 'a4000000-0000-0000-0000-000000000001';
select throws_like($$select public.solicitud_enviar('a4000000-0000-0000-0000-000000000001')$$, '%«Aprobación de la gerencia»%',
  'Si declara la aprobación de la gerencia, un documento «Otro» no basta');
select throws_ok($$update public.solicitudes set aprobacion_gerencia_verificada_en = now() where id = 'a4000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'El solicitante no puede marcar la aprobación como verificada');
select throws_ok($$update public.solicitudes set aprobacion_gerencia_requiere_verificar = false where id = 'a4000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'El solicitante no puede quitar la exigencia de verificación');
select lives_ok($$select public.adjunto_describir('a5000000-0000-0000-0000-000000000001', 'Correo del gerente general', 'APROBACION_GERENCIA')$$,
  'El solicitante clasifica el adjunto como «Aprobación de la gerencia»');
select lives_ok($$select public.solicitud_enviar('a4000000-0000-0000-0000-000000000001')$$, 'Con correo y aprobación clasificada, se envía');
select is((select aprobacion_gerencia_requiere_verificar from public.solicitudes where id = 'a4000000-0000-0000-0000-000000000001'), true,
  'Queda marcada para que Compras verifique la aprobación');

-- 2. Gestión: no se asigna comprador hasta verificar
reset role;
update public.solicitudes set estado = 'APROBADA', aprobada_en = now() where id = 'a4000000-0000-0000-0000-000000000001' and estado <> 'APROBADA';
select pg_temp.como('a3000000-0000-0000-0000-000000000002');
select throws_like($$select public.solicitud_asignar('a4000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000003')$$,
  '%verificar la aprobación de la gerencia%', 'Sin verificar, la Jefatura no puede asignar el comprador');
select pg_temp.como('a3000000-0000-0000-0000-000000000003');
select throws_ok($$select public.solicitud_verificar_aprobacion('a4000000-0000-0000-0000-000000000001')$$, '42501', null,
  'Un comprador no puede verificar la aprobación');
select pg_temp.como('a3000000-0000-0000-0000-000000000002');
select lives_ok($$select public.solicitud_verificar_aprobacion('a4000000-0000-0000-0000-000000000001')$$, 'La Jefatura de Compras verifica la aprobación');
select is((select aprobacion_gerencia_verificada_por from public.solicitudes where id = 'a4000000-0000-0000-0000-000000000001'),
  'a3000000-0000-0000-0000-000000000002'::uuid, 'Queda registrado quién verificó');
select is((select count(*)::int from public.historial_estados where registro_id = 'a4000000-0000-0000-0000-000000000001'
            and accion = 'VERIFICAR_APROBACION_GERENCIA'), 1, 'La verificación queda en el historial');
select lives_ok($$select public.solicitud_asignar('a4000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000003')$$,
  'Verificada, se asigna el comprador');

select * from finish();
rollback;
