-- Pruebas: ficha técnica, criterios de prioridad y tiempos de compra (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into public.areas (id, codigo, nombre) values ('70000000-0000-0000-0000-00000000000a', 'T7-A', 'Área T7');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('71000000-0000-0000-0000-00000000000a', 'T7-CC', 'CC T7', '70000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre, dias_atencion, tipo_compra_defecto) values
  ('72000000-0000-0000-0000-000000000001', 'T7 Suministros', null, null),
  ('72000000-0000-0000-0000-000000000002', 'T7 Importaciones', 30, null),
  ('72000000-0000-0000-0000-000000000003', 'T7 Útiles de oficina', null, 'RECURRENTE');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('73000000-0000-0000-0000-000000000001', 'sol@t7.local',  '{"nombre_completo":"Sol"}',  'authenticated', 'authenticated'),
  ('73000000-0000-0000-0000-000000000002', 'apr@t7.local',  '{"nombre_completo":"Apr"}',  'authenticated', 'authenticated'),
  ('73000000-0000-0000-0000-000000000005', 'jefa@t7.local', '{"nombre_completo":"Jefa"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('73000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('73000000-0000-0000-0000-000000000002', 'APROBADOR', '70000000-0000-0000-0000-00000000000a'),
  ('73000000-0000-0000-0000-000000000005', 'JEFATURA', null);
update public.reglas_aprobacion set activo = false;

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.hoy() returns date language sql as $$ select (now() at time zone 'America/Guayaquil')::date $$;
create function pg_temp.criterio(p_prioridad text) returns uuid language sql as $$
  select id from public.criterios_prioridad where prioridad = p_prioridad order by orden limit 1 $$;

-- ---------------------------------------------------------------------------
-- 1. Tiempos de compra
-- ---------------------------------------------------------------------------
select is(app.sumar_dias_habiles('2026-12-11', 1), '2026-12-14'::date, 'Un día hábil después del viernes es el lunes');
select is(app.sumar_dias_habiles('2026-12-14', 5), '2026-12-21'::date, 'Cinco días hábiles saltan el fin de semana');
select pg_temp.como('73000000-0000-0000-0000-000000000001');
select is(public.fecha_minima_compra('72000000-0000-0000-0000-000000000001', 'NORMAL', 'NO_RECURRENTE'), app.sumar_dias_habiles(pg_temp.hoy(), 15),
          'No recurrente: 15 días hábiles');
select is(public.dias_compra('72000000-0000-0000-0000-000000000001', 'NORMAL', 'RECURRENTE'), 7, 'Recurrente: 7 días hábiles');
select is(public.dias_compra('72000000-0000-0000-0000-000000000001', 'URGENTE', 'NO_RECURRENTE'), 2, 'Urgente: 2 días hábiles, manda sobre el tipo');
select is(public.dias_compra('72000000-0000-0000-0000-000000000003', 'NORMAL', null), 7, 'Sin tipo elegido se usa el de la categoría');
select is(public.dias_compra('72000000-0000-0000-0000-000000000002', 'NORMAL', 'RECURRENTE'), 30, 'Una categoría con plazo propio mayor lo impone');
select is(public.dias_compra('72000000-0000-0000-0000-000000000002', 'URGENTE', 'RECURRENTE'), 2, 'La urgencia no espera el plazo de la categoría');

-- ---------------------------------------------------------------------------
-- 2. Ficha técnica obligatoria al enviar
-- ---------------------------------------------------------------------------
insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
values ('74000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-00000000000a', '72000000-0000-0000-0000-000000000001',
        'Guantes', 'Guantes', pg_temp.hoy() + 60);
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('74000000-0000-0000-0000-000000000001', 'Guantes', 100, 2);
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, '%describa la necesidad%',
          'Sin describir la necesidad no se envía');
update public.solicitudes set descripcion = 'Guantes de nitrilo para el personal de bodega que manipula químicos'
 where id = '74000000-0000-0000-0000-000000000001';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, '%especificaciones%',
          'Sin especificaciones no se envía');
update public.solicitudes set especificaciones = 'Nitrilo 8 mil, talla M y L, sin polvo, norma EN 374'
 where id = '74000000-0000-0000-0000-000000000001';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, '%criterios de aceptación%',
          'Sin criterios de aceptación no se envía');
update public.solicitudes set criterios_aceptacion = 'Certificado EN 374 y muestra aprobada por seguridad'
 where id = '74000000-0000-0000-0000-000000000001';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, '%lugar de entrega%',
          'Sin lugar de entrega no se envía');
update public.solicitudes set lugar_entrega = 'Bodega Guayaquil' where id = '74000000-0000-0000-0000-000000000001';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, '%tipo de compra%',
          'Debe indicar si la compra es recurrente');
update public.solicitudes set tipo_compra = 'NO_RECURRENTE', fecha_requerida = pg_temp.hoy() + 3
 where id = '74000000-0000-0000-0000-000000000001';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, '%fecha más temprana posible%',
          'Una fecha antes del tiempo de compra no se acepta');
update public.solicitudes set fecha_requerida = public.fecha_minima_compra(categoria_id, 'NORMAL', 'NO_RECURRENTE')
 where id = '74000000-0000-0000-0000-000000000001';
select lives_ok($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000001')$$, 'Con la ficha completa y fecha real se envía');
select is((select fecha_minima from public.solicitudes where id = '74000000-0000-0000-0000-000000000001'),
          app.sumar_dias_habiles(pg_temp.hoy(), 15), 'Queda registrada la fecha mínima calculada');

-- ---------------------------------------------------------------------------
-- 3. Urgente: criterio, justificación, impacto y respaldo (sin tipo de compra)
-- ---------------------------------------------------------------------------
select throws_ok($$insert into public.solicitudes (centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad)
  values ('71000000-0000-0000-0000-00000000000a', '72000000-0000-0000-0000-000000000001', 'X', 'X', current_date + 30, 'ALTA')$$, '23514', null,
          'Ya no existe la prioridad Alta (solo Recurrente, No recurrente o Urgente)');
insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad,
                                especificaciones, criterios_aceptacion, lugar_entrega)
values ('74000000-0000-0000-0000-000000000002', '71000000-0000-0000-0000-00000000000a', '72000000-0000-0000-0000-000000000002',
        'Repuesto bomba', 'Repuesto para la bomba principal de agua de la planta', app.sumar_dias_habiles(pg_temp.hoy(), 2), 'URGENTE',
        'Sello mecánico 1.5 pulgadas compatible con bomba Grundfos CR32', 'Prueba de funcionamiento sin fugas', 'Planta Durán');
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('74000000-0000-0000-0000-000000000002', 'Sello', 2, 300);
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000002')$$, '%elija el criterio%',
          'Urgente exige elegir el criterio');
update public.solicitudes set criterio_prioridad_id = pg_temp.criterio('ALTA') where id = '74000000-0000-0000-0000-000000000002';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000002')$$, '%no corresponde%',
          'Un criterio antiguo de Alta ya no sirve');
update public.solicitudes set criterio_prioridad_id = pg_temp.criterio('URGENTE'), justificacion_urgencia = 'Se daña'
 where id = '74000000-0000-0000-0000-000000000002';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000002')$$, '%justifique la urgencia%',
          'La justificación debe tener hechos concretos');
update public.solicitudes set justificacion_urgencia = 'El sello actual gotea desde el lunes; mantenimiento estima falla total en 10 días'
 where id = '74000000-0000-0000-0000-000000000002';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000002')$$, '%qué pasa si%',
          'Debe explicar el impacto de no comprar');
update public.solicitudes set impacto_no_compra = 'Sin agua de proceso se detiene la línea 2'
 where id = '74000000-0000-0000-0000-000000000002';
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000002')$$, '%respaldo%',
          'Urgente no pide tipo de compra pero sí respaldo, y no espera los 30 días de la categoría');

insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, prioridad,
                                especificaciones, criterios_aceptacion, lugar_entrega, criterio_prioridad_id, justificacion_urgencia, impacto_no_compra, tipo_compra)
values ('74000000-0000-0000-0000-000000000003', '71000000-0000-0000-0000-00000000000a', '72000000-0000-0000-0000-000000000001',
        'Extintores', 'Recarga de extintores vencidos detectados en inspección', app.sumar_dias_habiles(pg_temp.hoy(), 2), 'URGENTE',
        'Recarga PQS 10 lb con certificado y etiqueta de inspección', 'Certificado de recarga por extintor', 'Oficinas matriz',
        pg_temp.criterio('URGENTE'), 'Inspección del Cuerpo de Bomberos encontró 12 extintores vencidos; da 5 días', 'Multa y clausura del local', 'NO_RECURRENTE');
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('74000000-0000-0000-0000-000000000003', 'Recarga', 12, 15);
select throws_like($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000003')$$, '%respaldo%',
          'Urgente exige documento de respaldo');
reset role;
insert into public.adjuntos (entidad, registro_id, nombre_archivo, tipo_mime, tamano_bytes, ruta, cargado, subido_por)
values ('SOLICITUD', '74000000-0000-0000-0000-000000000003', 'acta-bomberos.pdf', 'application/pdf', 1000, 'prueba/t7/acta.pdf', true,
        '73000000-0000-0000-0000-000000000001');
select pg_temp.como('73000000-0000-0000-0000-000000000001');
select lives_ok($$select public.solicitud_enviar('74000000-0000-0000-0000-000000000003')$$, 'Con respaldo, la urgencia se envía');

-- ---------------------------------------------------------------------------
-- 4. Configuración: solo la Jefatura
-- ---------------------------------------------------------------------------
select throws_ok($$insert into public.criterios_prioridad (prioridad, nombre) values ('URGENTE', 'Porque sí')$$, '42501', null,
          'El solicitante no crea criterios de prioridad');
update public.plazos_compra set dias_habiles = 1 where prioridad = 'NO_RECURRENTE';
select is((select dias_habiles from public.plazos_compra where prioridad = 'NO_RECURRENTE'), 15, 'El solicitante no cambia los plazos');
select pg_temp.como('73000000-0000-0000-0000-000000000005');
update public.plazos_compra set dias_habiles = 12 where prioridad = 'NO_RECURRENTE';
select is((select dias_habiles from public.plazos_compra where prioridad = 'NO_RECURRENTE'), 12, 'La Jefatura ajusta el plazo de no recurrentes');
select lives_ok($$insert into public.criterios_prioridad (prioridad, nombre) values ('URGENTE', 'Corte de energía en planta')$$,
          'La Jefatura agrega criterios de urgencia');
select throws_ok($$insert into public.criterios_prioridad (prioridad, nombre) values ('ALTA', 'Lanzamiento comercial')$$, '23514', null,
          'Ya no hay criterios para Alta, Media o Baja');
reset role;
set local role anon;
select throws_ok($$select public.fecha_minima_compra('72000000-0000-0000-0000-000000000001', 'NORMAL', 'RECURRENTE')$$, '42501', null,
          'Un visitante anónimo no consulta plazos');

select * from finish();
rollback;
