-- Pruebas de la Fase 4: recepción, seguimiento y cierre (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

-- ---------------------------------------------------------------------------
-- Datos: solicitud en gestión con una OC emitida (2 líneas)
-- ---------------------------------------------------------------------------
insert into public.areas (id, codigo, nombre) values
  ('40000000-0000-0000-0000-00000000000a', 'T4-A', 'Área T4'),
  ('40000000-0000-0000-0000-00000000000b', 'T4-B', 'Otra área T4');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('41000000-0000-0000-0000-00000000000a', 'T4-CC', 'CC T4', '40000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values ('42000000-0000-0000-0000-000000000001', 'T4 Suministros');

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('43000000-0000-0000-0000-000000000001', 'sol@t4.local',  '{"nombre_completo":"Sol"}',   'authenticated', 'authenticated'),
  ('43000000-0000-0000-0000-000000000002', 'apr@t4.local',  '{"nombre_completo":"Apr"}',   'authenticated', 'authenticated'),
  ('43000000-0000-0000-0000-000000000003', 'aprb@t4.local', '{"nombre_completo":"Apr B"}', 'authenticated', 'authenticated'),
  ('43000000-0000-0000-0000-000000000004', 'comp@t4.local', '{"nombre_completo":"Comp"}',  'authenticated', 'authenticated'),
  ('43000000-0000-0000-0000-000000000005', 'jefa@t4.local', '{"nombre_completo":"Jefa"}',  'authenticated', 'authenticated'),
  ('43000000-0000-0000-0000-000000000006', 'aud@t4.local',  '{"nombre_completo":"Aud"}',   'authenticated', 'authenticated'),
  ('43000000-0000-0000-0000-000000000007', 'sol2@t4.local', '{"nombre_completo":"Sol 2"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('43000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('43000000-0000-0000-0000-000000000002', 'APROBADOR', '40000000-0000-0000-0000-00000000000a'),
  ('43000000-0000-0000-0000-000000000003', 'APROBADOR', '40000000-0000-0000-0000-00000000000b'),
  ('43000000-0000-0000-0000-000000000004', 'COMPRADOR', null),
  ('43000000-0000-0000-0000-000000000005', 'JEFATURA', null),
  ('43000000-0000-0000-0000-000000000006', 'AUDITOR', null),
  ('43000000-0000-0000-0000-000000000007', 'SOLICITANTE', null);

insert into public.solicitudes (id, codigo, solicitante_id, area_id, centro_costo_id, categoria_id, titulo, descripcion,
                                fecha_requerida, estado, ronda, aprobada_en, comprador_id, asignada_en)
values ('44000000-0000-0000-0000-000000000001', 'PRB4-SOL-1', '43000000-0000-0000-0000-000000000001',
        '40000000-0000-0000-0000-00000000000a', '41000000-0000-0000-0000-00000000000a', '42000000-0000-0000-0000-000000000001',
        'Suministros T4', 'Prueba fase 4', current_date + 30, 'EN_GESTION', 1, now(), '43000000-0000-0000-0000-000000000004', now());
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('44000000-0000-0000-0000-000000000001', 'Toner', 10, 50);
insert into public.proveedores (id, identificacion, razon_social) values ('45000000-0000-0000-0000-000000000001', '0990000000444', 'Proveedor T4');
insert into public.ordenes_compra (id, codigo, solicitud_id, proveedor_id, comprador_id, estado, emitida_en, fecha_entrega)
values ('47000000-0000-0000-0000-000000000001', 'PRB4-OC-1', '44000000-0000-0000-0000-000000000001', '45000000-0000-0000-0000-000000000001',
        '43000000-0000-0000-0000-000000000004', 'EMITIDA', now() - interval '2 days', current_date + 5);
insert into public.oc_lineas (id, oc_id, orden, descripcion, cantidad, precio_unitario) values
  ('47100000-0000-0000-0000-000000000001', '47000000-0000-0000-0000-000000000001', 1, 'Toner negro', 4, 50),
  ('47100000-0000-0000-0000-000000000002', '47000000-0000-0000-0000-000000000001', 2, 'Toner color', 2, 60);

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.hoy() returns date language sql as $$ select (now() at time zone 'America/Guayaquil')::date $$;

-- ---------------------------------------------------------------------------
-- 1. Quién ve la OC emitida
-- ---------------------------------------------------------------------------
select pg_temp.como('43000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.ordenes_compra where id = '47000000-0000-0000-0000-000000000001'), 1, 'El Aprobador del área ve la OC emitida');
select pg_temp.como('43000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.ordenes_compra where id = '47000000-0000-0000-0000-000000000001'), 0, 'El Aprobador de otra área no la ve');
select pg_temp.como('43000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.mis_recepciones_pendientes()), 1, 'El solicitante tiene la OC pendiente de recibir');
select is((select sum(pendiente)::numeric from public.oc_pendientes('47000000-0000-0000-0000-000000000001')), 6::numeric, 'Pendiente inicial: 6 unidades');

-- ---------------------------------------------------------------------------
-- 2. Recepción: permisos y validaciones
-- ---------------------------------------------------------------------------
select pg_temp.como('43000000-0000-0000-0000-000000000004');
select throws_ok($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":4}]')$$, '42501', null, 'El comprador no puede confirmar la recepción');
select is((select count(*)::int from public.mis_recepciones_pendientes()), 0, 'El comprador no tiene recepciones pendientes');
select pg_temp.como('43000000-0000-0000-0000-000000000003');
select throws_ok($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":4}]')$$, '42501', null, 'El Aprobador de otra área no puede recibir');
select pg_temp.como('43000000-0000-0000-0000-000000000001');
select throws_like($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy() + 1, true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":1}]')$$, '%futura%', 'La fecha de recepción no puede ser futura');
select throws_like($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":5}]')$$, '%más de lo pendiente%', 'No se recibe más de lo pendiente');
select throws_like($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":0}]')$$, '%al menos una cantidad%', 'Debe recibir al menos una cantidad');
select throws_like($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000099","cantidad":1}]')$$, '%no pertenece%', 'Solo líneas de la misma orden');
select is(public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, 'Llegó una caja',
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":3}]'), 'RECEPCION_PARCIAL', 'El solicitante registra una recepción parcial');
select matches((select codigo from public.recepciones where oc_id = '47000000-0000-0000-0000-000000000001'), '^REC-\d{4}-\d{6}$', 'La recepción recibe código REC');
select is((select sum(pendiente)::numeric from public.oc_pendientes('47000000-0000-0000-0000-000000000001')), 3::numeric, 'Queda pendiente 3');
select throws_ok($$insert into public.recepciones (codigo, oc_id, fecha_recepcion) values ('X', '47000000-0000-0000-0000-000000000001', current_date)$$,
  '42501', null, 'Nadie registra recepciones sin pasar por la función');
select throws_ok($$update public.recepcion_lineas set cantidad = 4$$, '42501', null, 'Las recepciones no se pueden modificar');
reset role;
select throws_like($$update public.recepciones set conforme = false$$, '%no se puede%', 'Ni siquiera la base de datos permite alterar una recepción');
select ok(exists(select 1 from public.notificaciones where destinatario_id = '43000000-0000-0000-0000-000000000004' and tipo = 'OC_RECIBIDA'),
          'El comprador recibe aviso de la recepción');

-- ---------------------------------------------------------------------------
-- 3. Seguimiento de la entrega
-- ---------------------------------------------------------------------------
select pg_temp.como('43000000-0000-0000-0000-000000000001');
select throws_ok($$select public.oc_registrar_seguimiento('47000000-0000-0000-0000-000000000001', 'NOTA', 'Hola')$$, '42501', null,
          'El solicitante no registra seguimiento');
select pg_temp.como('43000000-0000-0000-0000-000000000004');
select throws_like($$select public.oc_registrar_seguimiento('47000000-0000-0000-0000-000000000001', 'RETRASO', 'Falta stock')$$, '%nueva fecha%',
          'Un retraso exige nueva fecha');
select lives_ok($$select public.oc_registrar_seguimiento('47000000-0000-0000-0000-000000000001', 'RETRASO', 'Falta stock de toner color', pg_temp.hoy() + 10)$$,
          'El comprador registra un retraso');
select is((select fecha_entrega from public.ordenes_compra where id = '47000000-0000-0000-0000-000000000001'), pg_temp.hoy() + 10,
          'La fecha de entrega se actualiza');
reset role;
select ok(exists(select 1 from public.notificaciones where destinatario_id = '43000000-0000-0000-0000-000000000001' and tipo = 'OC_SEGUIMIENTO'),
          'El solicitante recibe aviso del retraso');

-- ---------------------------------------------------------------------------
-- 4. Anulación y cierre
-- ---------------------------------------------------------------------------
select pg_temp.como('43000000-0000-0000-0000-000000000005');
select throws_ok($$select public.oc_anular('47000000-0000-0000-0000-000000000001', 'Ya no')$$, '42501', null,
          'No se anula una OC con recepciones');
select pg_temp.como('43000000-0000-0000-0000-000000000004');
select throws_like($$select public.oc_cerrar('47000000-0000-0000-0000-000000000001')$$, '%motivo%', 'Cerrar con saldo pendiente exige motivo');
select throws_like($$select public.solicitud_cerrar('44000000-0000-0000-0000-000000000001')$$, '%abiertas%', 'No se cierra la solicitud con OC abiertas');

-- El Aprobador del área recibe el saldo, no conforme
select pg_temp.como('43000000-0000-0000-0000-000000000002');
select throws_like($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), false, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":1},{"oc_linea_id":"47100000-0000-0000-0000-000000000002","cantidad":2}]')$$,
  '%no conformidad%', 'Una recepción no conforme exige describir el problema');
select is(public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), false, 'Una caja golpeada',
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":1},{"oc_linea_id":"47100000-0000-0000-0000-000000000002","cantidad":2,"observacion":"Caja golpeada"}]'),
  'RECIBIDA', 'El Aprobador del área completa la recepción');
create temp table t_rec as select id from public.recepciones where conforme = false;
select lives_ok($$select public.adjunto_preparar('RECEPCION', (select id from t_rec), 'guia.pdf', 'application/pdf', 500)$$,
          'Quien recibió adjunta la guía de remisión');
select pg_temp.como('43000000-0000-0000-0000-000000000004');
select throws_ok($$select public.adjunto_preparar('RECEPCION', (select id from t_rec), 'otro.pdf', 'application/pdf', 500)$$, '42501', null,
          'El comprador no adjunta en la recepción');
reset role;
select ok(exists(select 1 from public.notificaciones where destinatario_id = '43000000-0000-0000-0000-000000000005' and tipo = 'OC_RECEPCION_NO_CONFORME'),
          'La Jefatura recibe aviso de la no conformidad');
select pg_temp.como('43000000-0000-0000-0000-000000000001');
select throws_ok($$select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000001', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000001","cantidad":1}]')$$, '42501', null, 'No se recibe una OC ya recibida');
select throws_ok($$select public.oc_cerrar('47000000-0000-0000-0000-000000000001')$$, '42501', null, 'El solicitante no cierra la OC');

select pg_temp.como('43000000-0000-0000-0000-000000000004');
select pg_temp.como('43000000-0000-0000-0000-000000000001');
select throws_ok($$select public.solicitud_cerrar('44000000-0000-0000-0000-000000000001')$$, '42501', null, 'El solicitante no cierra la solicitud');
select pg_temp.como('43000000-0000-0000-0000-000000000004');
select lives_ok($$select public.oc_cerrar('47000000-0000-0000-0000-000000000001')$$, 'El comprador cierra la OC recibida');
reset role;
select is((select estado from public.solicitudes where id = '44000000-0000-0000-0000-000000000001'), 'CERRADA',
          'Al cerrar su última OC recibida, la solicitud se cierra sola');
select ok(exists(select 1 from public.historial_estados where registro_id = '44000000-0000-0000-0000-000000000001' and accion = 'CERRAR_AUTOMATICO'),
          'El cierre automático queda en el historial');

-- Una OC cerrada con saldo pendiente NO cierra la solicitud (cierre manual)
insert into public.solicitudes (id, codigo, solicitante_id, area_id, centro_costo_id, categoria_id, titulo, descripcion,
                                fecha_requerida, estado, ronda, aprobada_en, comprador_id, asignada_en)
values ('44000000-0000-0000-0000-000000000002', 'PRB4-SOL-2', '43000000-0000-0000-0000-000000000001',
        '40000000-0000-0000-0000-00000000000a', '41000000-0000-0000-0000-00000000000a', '42000000-0000-0000-0000-000000000001',
        'Saldo T4', 'Prueba saldo', current_date + 30, 'EN_GESTION', 1, now(), '43000000-0000-0000-0000-000000000004', now());
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('44000000-0000-0000-0000-000000000002', 'Papel', 10, 5);
insert into public.ordenes_compra (id, codigo, solicitud_id, proveedor_id, comprador_id, estado, emitida_en)
values ('47000000-0000-0000-0000-000000000002', 'PRB4-OC-2', '44000000-0000-0000-0000-000000000002', '45000000-0000-0000-0000-000000000001',
        '43000000-0000-0000-0000-000000000004', 'EMITIDA', now() - interval '1 day');
insert into public.oc_lineas (id, oc_id, orden, descripcion, cantidad, precio_unitario) values
  ('47100000-0000-0000-0000-000000000003', '47000000-0000-0000-0000-000000000002', 1, 'Papel', 10, 5);
select pg_temp.como('43000000-0000-0000-0000-000000000001');
select public.oc_registrar_recepcion('47000000-0000-0000-0000-000000000002', pg_temp.hoy(), true, null,
  '[{"oc_linea_id":"47100000-0000-0000-0000-000000000003","cantidad":6}]');
select pg_temp.como('43000000-0000-0000-0000-000000000004');
select lives_ok($$select public.oc_cerrar('47000000-0000-0000-0000-000000000002', 'El proveedor no tiene más stock')$$, 'Se cierra una OC con saldo pendiente');
select is((select estado from public.solicitudes where id = '44000000-0000-0000-0000-000000000002'), 'EN_GESTION',
          'Con saldo pendiente la solicitud no se cierra sola');
select lives_ok($$select public.solicitud_cerrar('44000000-0000-0000-0000-000000000002', 'Se acepta lo recibido')$$, 'El comprador la cierra manualmente');
reset role;
select ok(exists(select 1 from public.notificaciones where destinatario_id = '43000000-0000-0000-0000-000000000001' and tipo = 'SOLICITUD_CERRADA'),
          'El solicitante recibe aviso del cierre');

-- ---------------------------------------------------------------------------
-- 5. Consulta
-- ---------------------------------------------------------------------------
select pg_temp.como('43000000-0000-0000-0000-000000000006');
select is((select count(*)::int from public.recepciones where oc_id = '47000000-0000-0000-0000-000000000001'), 2, 'El Auditor ve las recepciones');
select pg_temp.como('43000000-0000-0000-0000-000000000007');
select is((select count(*)::int from public.recepciones), 0, 'Otro solicitante no ve recepciones ajenas');
select is((select count(*)::int from public.oc_seguimientos), 0, 'Otro solicitante no ve el seguimiento ajeno');
reset role;

select * from finish();
rollback;
