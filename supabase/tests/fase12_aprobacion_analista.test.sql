-- Pruebas: el Analista de Compras revisa y aprueba las solicitudes (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

insert into public.areas (id, codigo, nombre) values ('c0000000-0000-0000-0000-00000000000a', 'T12-A', 'Área T12');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('c1000000-0000-0000-0000-00000000000a', 'T12-CC', 'CC T12', 'c0000000-0000-0000-0000-00000000000a');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('c3000000-0000-0000-0000-000000000001', 'sol@t12.local',  '{"nombre_completo":"Sol T12"}',   'authenticated', 'authenticated'),
  ('c3000000-0000-0000-0000-000000000002', 'jef@t12.local',  '{"nombre_completo":"Jefa T12"}',  'authenticated', 'authenticated'),
  ('c3000000-0000-0000-0000-000000000003', 'ana@t12.local',  '{"nombre_completo":"Ana T12"}',   'authenticated', 'authenticated'),
  ('c3000000-0000-0000-0000-000000000004', 'apr@t12.local',  '{"nombre_completo":"Apr T12"}',   'authenticated', 'authenticated'),
  ('c3000000-0000-0000-0000-000000000005', 'otro@t12.local', '{"nombre_completo":"Otro T12"}',  'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('c3000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('c3000000-0000-0000-0000-000000000002', 'JEFATURA', null),
  ('c3000000-0000-0000-0000-000000000003', 'COMPRADOR', null),
  ('c3000000-0000-0000-0000-000000000004', 'APROBADOR', 'c0000000-0000-0000-0000-00000000000a'),
  ('c3000000-0000-0000-0000-000000000005', 'COMPRADOR', null);
insert into public.categorias_compra (id, nombre, comprador_defecto_id) values
  ('c2000000-0000-0000-0000-000000000001', 'T12 Con analista', 'c3000000-0000-0000-0000-000000000003'),
  ('c2000000-0000-0000-0000-000000000002', 'T12 Sin analista', null);

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.borrador(p_id uuid, p_cat uuid) returns void language sql as $$
  insert into public.solicitudes (id, origen, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, tipo_compra,
                                  especificaciones, criterios_aceptacion, lugar_entrega, conocimiento_valor)
  values (p_id, 'ASISTENTE', 'c1000000-0000-0000-0000-00000000000a', p_cat, 'Compra T12',
          'Necesidad de prueba para el área T12 con detalle suficiente', (now() at time zone 'America/Guayaquil')::date + 60, 'NO_RECURRENTE',
          'Especificación de prueba con más de veinte caracteres', 'Conformidad del área', 'Oficina matriz', 'CONOCIDO');
  insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values (p_id, 'Ítem', 2, 500);
$$;

-- 1. Configuración
select is(app.aprobacion_por_analista(), true, 'Por defecto aprueba el Analista de Compras');
select pg_temp.como('c3000000-0000-0000-0000-000000000002');
update public.configuracion_flujo set aprobacion_por_analista = false;
reset role;
select is(app.aprobacion_por_analista(), true, 'La Jefatura no cambia el flujo (solo el administrador)');
select is((select count(*)::int from public.roles where codigo = 'APROBADOR'), 1, 'El rol Aprobador se conserva');

-- 2. Envío con analista por defecto de la categoría
select pg_temp.como('c3000000-0000-0000-0000-000000000001');
select pg_temp.borrador('c4000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001');
select lives_ok($$select public.solicitud_enviar('c4000000-0000-0000-0000-000000000001')$$, 'Se envía sin necesitar aprobadores');
reset role;
select is((select tipo_aprobador || ':' || aprobador_id from public.aprobaciones where solicitud_id = 'c4000000-0000-0000-0000-000000000001'),
  'ANALISTA_COMPRAS:c3000000-0000-0000-0000-000000000003', 'Un solo nivel: el analista por defecto de la categoría');
select is((select comprador_id from public.solicitudes where id = 'c4000000-0000-0000-0000-000000000001'),
  'c3000000-0000-0000-0000-000000000003'::uuid, 'La solicitud queda con su analista');
select is((select count(*)::int from public.notificaciones where destinatario_id = 'c3000000-0000-0000-0000-000000000003'
            and titulo like 'Solicitud por revisar y aprobar%'), 1, 'El analista recibe el aviso');
select is((select count(*)::int from public.notificaciones where destinatario_id = 'c3000000-0000-0000-0000-000000000004'), 0,
  'El aprobador del área ya no recibe la solicitud');

select pg_temp.como('c3000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.mis_aprobaciones_pendientes() where solicitud_id = 'c4000000-0000-0000-0000-000000000001'), 1,
  'Está en la bandeja del analista');
select is((select count(*)::int from public.solicitudes where id = 'c4000000-0000-0000-0000-000000000001'), 1, 'El analista ve la solicitud');
select pg_temp.como('c3000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.mis_aprobaciones_pendientes()), 0, 'No está en la bandeja del aprobador');
select throws_ok($$select public.solicitud_decidir('c4000000-0000-0000-0000-000000000001', 'APROBAR')$$, '42501', null,
  'El aprobador ya no puede decidirla');
select pg_temp.como('c3000000-0000-0000-0000-000000000005');
select throws_ok($$select public.solicitud_decidir('c4000000-0000-0000-0000-000000000001', 'APROBAR')$$, '42501', null,
  'Otro analista no asignado no puede decidirla');

-- 3. Devolver con preguntas y reenviar: vuelve al mismo analista
select pg_temp.como('c3000000-0000-0000-0000-000000000003');
select throws_like($$select public.solicitud_decidir('c4000000-0000-0000-0000-000000000001', 'DEVOLVER')$$, '%motivo%',
  'Devolver exige las preguntas o el motivo');
select is(public.solicitud_decidir('c4000000-0000-0000-0000-000000000001', 'DEVOLVER', '¿Qué capacidad de almacenamiento necesitan?'), 'BORRADOR',
  'El analista devuelve la solicitud con preguntas');
reset role;
select ok((select titulo from public.notificaciones where destinatario_id = 'c3000000-0000-0000-0000-000000000001' order by creado_en desc limit 1)
  like '%devolvió la solicitud con preguntas%', 'El solicitante recibe las preguntas');
select pg_temp.como('c3000000-0000-0000-0000-000000000001');
select lives_ok($$select public.solicitud_enviar('c4000000-0000-0000-0000-000000000001')$$, 'El solicitante corrige y reenvía');
reset role;
select is((select aprobador_id from public.aprobaciones where solicitud_id = 'c4000000-0000-0000-0000-000000000001' and ronda = 2),
  'c3000000-0000-0000-0000-000000000003'::uuid, 'Vuelve al mismo analista');

-- 4. Aprobar: pasa directo a gestión
select pg_temp.como('c3000000-0000-0000-0000-000000000003');
select is(public.solicitud_decidir('c4000000-0000-0000-0000-000000000001', 'APROBAR', 'Requerimiento completo'), 'EN_GESTION',
  'Aprobada por el analista pasa a gestión de compra');
reset role;
select is((select estado || ':' || comprador_id || ':' || (aprobada_en is not null) || ':' || (asignada_en is not null)
           from public.solicitudes where id = 'c4000000-0000-0000-0000-000000000001'),
  'EN_GESTION:c3000000-0000-0000-0000-000000000003:true:true', 'Queda con fecha de aprobación, de asignación y su analista');

-- 5. Sin analista en la categoría: la Jefatura lo asigna
select pg_temp.como('c3000000-0000-0000-0000-000000000001');
select pg_temp.borrador('c4000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000002');
select lives_ok($$select public.solicitud_enviar('c4000000-0000-0000-0000-000000000002')$$, 'Sin analista por defecto también se envía');
reset role;
select is((select count(*)::int from public.notificaciones where destinatario_id = 'c3000000-0000-0000-0000-000000000002'
            and titulo like 'Asigne un analista%'), 1, 'La Jefatura recibe el aviso para asignar el analista');
select pg_temp.como('c3000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.solicitudes_sin_analista() where solicitud_id = 'c4000000-0000-0000-0000-000000000002'), 1,
  'Aparece en «sin analista» para la Jefatura');
select pg_temp.como('c3000000-0000-0000-0000-000000000003');
select throws_ok($$select public.solicitud_asignar('c4000000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000003')$$, '42501', null,
  'Un analista no se asigna solo');
select pg_temp.como('c3000000-0000-0000-0000-000000000002');
select throws_like($$select public.solicitud_asignar('c4000000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000001')$$,
  '%no es un analista%', 'Solo se asigna a un Analista de Compras');
select lives_ok($$select public.solicitud_asignar('c4000000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000005')$$,
  'La Jefatura asigna el analista');
reset role;
select is((select estado || ':' || comprador_id from public.solicitudes where id = 'c4000000-0000-0000-0000-000000000002'),
  'EN_APROBACION:c3000000-0000-0000-0000-000000000005', 'Sigue en revisión, ahora con su analista');
select pg_temp.como('c3000000-0000-0000-0000-000000000005');
select is(public.solicitud_decidir('c4000000-0000-0000-0000-000000000002', 'RECHAZAR', 'No corresponde a una compra'), 'RECHAZADA',
  'El analista puede rechazar');

-- 6. Compra urgente: si el analista aprueba antes de verificar, espera a la Jefatura
reset role;
select pg_temp.como('c3000000-0000-0000-0000-000000000001');
select pg_temp.borrador('c4000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-000000000001');
select public.solicitud_enviar('c4000000-0000-0000-0000-000000000003');
reset role;
update public.solicitudes set aprobacion_gerencia_requiere_verificar = true where id = 'c4000000-0000-0000-0000-000000000003';
insert into public.adjuntos (entidad, registro_id, nombre_archivo, tipo_mime, tamano_bytes, ruta, cargado, subido_por, tipo_documento)
values ('SOLICITUD', 'c4000000-0000-0000-0000-000000000003', 'aprobacion.pdf', 'application/pdf', 1000, 'prueba/t12/a.pdf', true,
        'c3000000-0000-0000-0000-000000000001', 'APROBACION_GERENCIA');
select pg_temp.como('c3000000-0000-0000-0000-000000000003');
select is(public.solicitud_decidir('c4000000-0000-0000-0000-000000000003', 'APROBAR'), 'APROBADA',
  'Urgente sin verificar: queda aprobada, aún no en gestión');
select pg_temp.como('c3000000-0000-0000-0000-000000000002');
select lives_ok($$select public.solicitud_verificar_aprobacion('c4000000-0000-0000-0000-000000000003')$$, 'La Jefatura verifica la aprobación');
reset role;
select is((select estado || ':' || comprador_id from public.solicitudes where id = 'c4000000-0000-0000-0000-000000000003'),
  'EN_GESTION:c3000000-0000-0000-0000-000000000003', 'Al verificar pasa a gestión con el analista que aprobó');

-- 7. Las solicitudes enviadas con el flujo anterior lo terminan igual
update public.configuracion_flujo set aprobacion_por_analista = false;
select pg_temp.como('c3000000-0000-0000-0000-000000000001');
select pg_temp.borrador('c4000000-0000-0000-0000-000000000004', 'c2000000-0000-0000-0000-000000000001');
select public.solicitud_enviar('c4000000-0000-0000-0000-000000000004');
reset role;
update public.configuracion_flujo set aprobacion_por_analista = true;
select pg_temp.como('c3000000-0000-0000-0000-000000000004');
select is(public.solicitud_decidir('c4000000-0000-0000-0000-000000000004', 'APROBAR'), 'APROBADA',
  'Una solicitud pendiente del flujo anterior la sigue aprobando el aprobador');

select * from finish();
rollback;
