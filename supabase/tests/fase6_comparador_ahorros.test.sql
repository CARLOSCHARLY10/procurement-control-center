-- Pruebas de la Fase 6: comparador de cotizaciones, adjudicación y ahorros (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(50);

-- ---------------------------------------------------------------------------
-- Datos: solicitud en gestión (aprobado 1.000) con tres ofertas
-- ---------------------------------------------------------------------------
insert into public.areas (id, codigo, nombre) values ('60000000-0000-0000-0000-00000000000a', 'T6-A', 'Área T6');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('61000000-0000-0000-0000-00000000000a', 'T6-CC', 'CC T6', '60000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values ('62000000-0000-0000-0000-000000000001', 'T6 Equipos');

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('63000000-0000-0000-0000-000000000001', 'sol@t6.local',  '{"nombre_completo":"Sol"}',   'authenticated', 'authenticated'),
  ('63000000-0000-0000-0000-000000000002', 'apr@t6.local',  '{"nombre_completo":"Apr"}',   'authenticated', 'authenticated'),
  ('63000000-0000-0000-0000-000000000004', 'comp@t6.local', '{"nombre_completo":"Comp"}',  'authenticated', 'authenticated'),
  ('63000000-0000-0000-0000-000000000005', 'jefa@t6.local', '{"nombre_completo":"Jefa"}',  'authenticated', 'authenticated'),
  ('63000000-0000-0000-0000-000000000006', 'aud@t6.local',  '{"nombre_completo":"Aud"}',   'authenticated', 'authenticated'),
  ('63000000-0000-0000-0000-000000000007', 'sol2@t6.local', '{"nombre_completo":"Sol 2"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('63000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('63000000-0000-0000-0000-000000000002', 'APROBADOR', '60000000-0000-0000-0000-00000000000a'),
  ('63000000-0000-0000-0000-000000000004', 'COMPRADOR', null),
  ('63000000-0000-0000-0000-000000000005', 'JEFATURA', null),
  ('63000000-0000-0000-0000-000000000006', 'AUDITOR', null),
  ('63000000-0000-0000-0000-000000000007', 'SOLICITANTE', null);

insert into public.solicitudes (id, codigo, solicitante_id, area_id, centro_costo_id, categoria_id, titulo, descripcion,
                                fecha_requerida, estado, ronda, aprobada_en, comprador_id, asignada_en)
values ('64000000-0000-0000-0000-000000000001', 'PRB6-SOL-1', '63000000-0000-0000-0000-000000000001',
        '60000000-0000-0000-0000-00000000000a', '61000000-0000-0000-0000-00000000000a', '62000000-0000-0000-0000-000000000001',
        'Laptops T6', 'Prueba fase 6', current_date + 30, 'EN_GESTION', 1, now(), '63000000-0000-0000-0000-000000000004', now());
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('64000000-0000-0000-0000-000000000001', 'Laptop', 10, 100);
insert into public.proveedores (id, identificacion, razon_social) values
  ('65000000-0000-0000-0000-000000000001', '0990000000661', 'Proveedor A'),
  ('65000000-0000-0000-0000-000000000002', '0990000000662', 'Proveedor B'),
  ('65000000-0000-0000-0000-000000000003', '0990000000663', 'Proveedor C');

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.criterio(p_nombre text) returns uuid language sql as $$
  select id from public.criterios_evaluacion where nombre = p_nombre $$;

-- ---------------------------------------------------------------------------
-- 1. Ofertas con datos para comparar
-- ---------------------------------------------------------------------------
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select lives_ok($$insert into public.cotizaciones (id, solicitud_id, proveedor_id, monto, precio_inicial, plazo_entrega_dias, garantia, especificaciones) values
  ('66000000-0000-0000-0000-000000000001', '64000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000001', 900, 1000, 10, '2 años', 'Core i7, 16 GB'),
  ('66000000-0000-0000-0000-000000000002', '64000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000002', 800, null, 20, '1 año', 'Core i5, 16 GB'),
  ('66000000-0000-0000-0000-000000000003', '64000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000003', 700, null, 5, null, 'Core i3, 8 GB')$$,
  'El comprador registra ofertas con precio inicial, garantía y especificaciones');
select is((select count(*)::int from public.cotizaciones where validacion_tecnica = 'PENDIENTE'), 3, 'Las ofertas nacen pendientes de validación técnica');

-- ---------------------------------------------------------------------------
-- 2. Validación técnica del área (sin ver precios)
-- ---------------------------------------------------------------------------
select pg_temp.como('63000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.cotizaciones_para_validar('64000000-0000-0000-0000-000000000001')), 3, 'El solicitante ve las ofertas para validar');
select is((select count(*)::int from public.cotizaciones), 0, 'El solicitante no ve las cotizaciones con precios');
select ok(not exists (select 1 from information_schema.routines r join information_schema.parameters p using (specific_name)
            where r.routine_name = 'cotizaciones_para_validar' and p.parameter_name = 'monto'), 'La vista de validación no incluye precios');
select pg_temp.como('63000000-0000-0000-0000-000000000007');
select is((select count(*)::int from public.cotizaciones_para_validar('64000000-0000-0000-0000-000000000001')), 0, 'Otro solicitante no ve nada');
select throws_ok($$select public.cotizacion_validar('66000000-0000-0000-0000-000000000001', 'CUMPLE', null)$$, '42501', null, 'Otro solicitante no valida');
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select throws_ok($$select public.cotizacion_validar('66000000-0000-0000-0000-000000000001', 'CUMPLE', null)$$, '42501', null, 'El comprador no valida técnicamente');
select pg_temp.como('63000000-0000-0000-0000-000000000001');
select throws_like($$select public.cotizacion_validar('66000000-0000-0000-0000-000000000003', 'NO_CUMPLE', '')$$, '%por qué%', 'No cumple exige el motivo');
select lives_ok($$select public.cotizacion_validar('66000000-0000-0000-0000-000000000001', 'CUMPLE', 'Ok')$$, 'El solicitante valida A');
select pg_temp.como('63000000-0000-0000-0000-000000000002');
select lives_ok($$select public.cotizacion_validar('66000000-0000-0000-0000-000000000002', 'CUMPLE', null)$$, 'El Aprobador del área valida B');
select lives_ok($$select public.cotizacion_validar('66000000-0000-0000-0000-000000000003', 'NO_CUMPLE', 'Procesador insuficiente')$$, 'C no cumple');
reset role;
select ok(exists(select 1 from public.notificaciones where destinatario_id = '63000000-0000-0000-0000-000000000004' and tipo = 'VALIDACION_TECNICA'),
          'El comprador recibe aviso de la validación');

-- ---------------------------------------------------------------------------
-- 3. Criterios, pesos y ranking
-- ---------------------------------------------------------------------------
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.comparativo_ranking('64000000-0000-0000-0000-000000000001')), 2, 'Las ofertas que no cumplen no entran al ranking');
select throws_like(format($$select public.comparativo_guardar_pesos('64000000-0000-0000-0000-000000000001', '{"%s":60,"%s":30}')$$,
  pg_temp.criterio('Precio'), pg_temp.criterio('Plazo de entrega')), '%sumar 100%', 'Los pesos deben sumar 100');
select lives_ok(format($$select public.comparativo_guardar_pesos('64000000-0000-0000-0000-000000000001', '{"%s":50,"%s":30,"%s":20}')$$,
  pg_temp.criterio('Precio'), pg_temp.criterio('Plazo de entrega'), pg_temp.criterio('Garantía')), 'El comprador define los pesos');
select throws_like(format($$select public.comparativo_guardar_puntajes('64000000-0000-0000-0000-000000000001',
  '[{"cotizacion_id":"66000000-0000-0000-0000-000000000001","criterio_id":"%s","puntaje":5}]')$$, pg_temp.criterio('Precio')),
  '%manuales%', 'El precio no se puntúa a mano');
select throws_like(format($$select public.comparativo_guardar_puntajes('64000000-0000-0000-0000-000000000001',
  '[{"cotizacion_id":"66000000-0000-0000-0000-000000000001","criterio_id":"%s","puntaje":11}]')$$, pg_temp.criterio('Garantía')),
  '%0 a 10%', 'El puntaje va de 0 a 10');
select lives_ok(format($$select public.comparativo_guardar_puntajes('64000000-0000-0000-0000-000000000001',
  '[{"cotizacion_id":"66000000-0000-0000-0000-000000000001","criterio_id":"%1$s","puntaje":5},
    {"cotizacion_id":"66000000-0000-0000-0000-000000000002","criterio_id":"%1$s","puntaje":10}]')$$, pg_temp.criterio('Garantía')),
  'El comprador puntúa la garantía');
select is((select total from public.comparativo_ranking('64000000-0000-0000-0000-000000000001') where cotizacion_id = '66000000-0000-0000-0000-000000000001'),
          8.45, 'Puntaje ponderado de A = 8,45');
select is((select cotizacion_id from public.comparativo_ranking('64000000-0000-0000-0000-000000000001') where posicion = 1),
          '66000000-0000-0000-0000-000000000002'::uuid, 'B queda primera (8,57)');
select pg_temp.como('63000000-0000-0000-0000-000000000001');
select throws_ok(format($$select public.comparativo_guardar_pesos('64000000-0000-0000-0000-000000000001', '{"%s":100}')$$, pg_temp.criterio('Precio')),
  '42501', null, 'El solicitante no cambia los pesos');
select pg_temp.como('63000000-0000-0000-0000-000000000006');
select is((select count(*)::int from public.comparativo_ranking('64000000-0000-0000-0000-000000000001')), 2, 'El Auditor consulta el cuadro');

-- ---------------------------------------------------------------------------
-- 4. Adjudicación (la decide el comprador, con justificación)
-- ---------------------------------------------------------------------------
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select throws_like($$select public.cotizacion_adjudicar('66000000-0000-0000-0000-000000000003', 'Es la más barata')$$, '%Cumple%',
          'No se adjudica una oferta que no cumple');
select throws_like($$select public.cotizacion_adjudicar('66000000-0000-0000-0000-000000000001', 'ok')$$, '%justificación%', 'La adjudicación exige justificación');
select lives_ok($$select public.cotizacion_adjudicar('66000000-0000-0000-0000-000000000001', 'Mejor garantía técnica y menor plazo')$$,
          'El comprador adjudica A (segunda en puntaje) justificándolo');
select is((select posicion_adjudicacion from public.cotizaciones where id = '66000000-0000-0000-0000-000000000001'), 2, 'Queda registrado que era la segunda');
select throws_like($$update public.cotizaciones set monto = 850 where id = '66000000-0000-0000-0000-000000000001'$$, '%adjudicada%',
          'Una oferta adjudicada no se modifica');
select throws_like(format($$select public.comparativo_guardar_pesos('64000000-0000-0000-0000-000000000001', '{"%s":100}')$$, pg_temp.criterio('Precio')),
          '%adjudicada%', 'Con adjudicación no se cambian los pesos');
select pg_temp.como('63000000-0000-0000-0000-000000000001');
select throws_ok($$select public.cotizacion_adjudicar('66000000-0000-0000-0000-000000000002', 'Me gusta más esta')$$, '42501', null,
          'El solicitante no adjudica');
reset role;
select ok(exists(select 1 from public.historial_estados where registro_id = '64000000-0000-0000-0000-000000000001' and accion = 'ADJUDICAR'),
          'La adjudicación queda en el historial');

-- Si el comprador cambia lo técnico, la oferta vuelve a validación
select pg_temp.como('63000000-0000-0000-0000-000000000004');
update public.cotizaciones set especificaciones = 'Core i5, 32 GB' where id = '66000000-0000-0000-0000-000000000002';
select is((select validacion_tecnica from public.cotizaciones where id = '66000000-0000-0000-0000-000000000002'), 'PENDIENTE',
          'Cambiar la especificación devuelve la oferta a validación');

-- OC emitida con la oferta adjudicada (900)
reset role;
insert into public.ordenes_compra (id, codigo, solicitud_id, proveedor_id, cotizacion_id, comprador_id, estado, emitida_en)
values ('67000000-0000-0000-0000-000000000001', 'PRB6-OC-1', '64000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000001',
        '66000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000004', 'EMITIDA', now());
insert into public.oc_lineas (id, oc_id, descripcion, cantidad, precio_unitario) values
  ('67100000-0000-0000-0000-000000000001', '67000000-0000-0000-0000-000000000001', 'Laptop', 10, 90);
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select throws_like($$select public.cotizacion_retirar_adjudicacion('66000000-0000-0000-0000-000000000001', 'Cambio de opinión')$$, '%órdenes de compra%',
          'No se retira la adjudicación si ya hay OC');

-- ---------------------------------------------------------------------------
-- 5. Ahorros
-- ---------------------------------------------------------------------------
select pg_temp.como('63000000-0000-0000-0000-000000000001');
select throws_ok($$select public.ahorro_registrar('67000000-0000-0000-0000-000000000001', 1000, 1000, null, null, 'Negociación directa')$$,
          '42501', null, 'El solicitante no registra ahorros');
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select throws_like($$select public.ahorro_registrar('67000000-0000-0000-0000-000000000001', 1001, 1000, null, null, 'Negociación directa')$$,
          '%superaría%', 'El presupuesto no puede pasar lo aprobado (sin doble conteo)');
select lives_ok($$select public.ahorro_registrar('67000000-0000-0000-0000-000000000001', 1000, 1000, 950, null, 'Se negoció 10 % de descuento')$$,
          'El comprador registra el ahorro');
select is((select array[ahorro_negociado, ahorro_presupuesto, ahorro_historico, mejor_oferta] from public.ahorros),
          array[100, 100, 50, 800]::numeric[], 'Ahorros negociado, vs. presupuesto, vs. histórico y mejor oferta que cumple');
create temp table t_ahorro as select id from public.ahorros;
grant select on t_ahorro to authenticated;
select lives_ok($$select public.adjunto_preparar('AHORRO', (select id from t_ahorro), 'negociacion.pdf', 'application/pdf', 500)$$,
          'El comprador adjunta la evidencia del ahorro');
select is((select ahorro_realizado from public.ahorros_detalle(current_date - 1, current_date + 1)), 0::numeric,
          'Sin recepción, el ahorro realizado es cero');
reset role;
select ok(exists(select 1 from public.notificaciones where destinatario_id = '63000000-0000-0000-0000-000000000005' and tipo = 'AHORRO_POR_VALIDAR'),
          'La Jefatura recibe aviso del ahorro por validar');

-- Recepción de 5 de 10 unidades: se realiza la mitad del ahorro
insert into public.recepciones (id, codigo, oc_id, fecha_recepcion, recibido_por)
values ('68000000-0000-0000-0000-000000000001', 'PRB6-REC-1', '67000000-0000-0000-0000-000000000001', current_date, '63000000-0000-0000-0000-000000000001');
insert into public.recepcion_lineas (recepcion_id, oc_linea_id, cantidad)
values ('68000000-0000-0000-0000-000000000001', '67100000-0000-0000-0000-000000000001', 5);
update public.ordenes_compra set estado = 'RECEPCION_PARCIAL' where id = '67000000-0000-0000-0000-000000000001';
select pg_temp.como('63000000-0000-0000-0000-000000000005');
select is((select ahorro_realizado from public.ahorros_detalle(current_date - 1, current_date + 1)), 50::numeric,
          'Con la mitad recibida se realiza la mitad del ahorro');

select pg_temp.como('63000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.ahorros), 0, 'El solicitante no ve los ahorros');
select pg_temp.como('63000000-0000-0000-0000-000000000006');
select is((select count(*)::int from public.ahorros), 1, 'El Auditor ve los ahorros');
select throws_ok($$select public.ahorro_validar((select id from t_ahorro), true, null)$$, '42501', null, 'El Auditor no valida ahorros');
select pg_temp.como('63000000-0000-0000-0000-000000000005');
select throws_like($$select public.ahorro_validar((select id from t_ahorro), false, '')$$, '%motivo%', 'Rechazar exige motivo');
select lives_ok($$select public.ahorro_validar((select id from t_ahorro), true, 'Conforme con la evidencia')$$, 'La Jefatura valida el ahorro');
select pg_temp.como('63000000-0000-0000-0000-000000000004');
select throws_like($$select public.ahorro_registrar('67000000-0000-0000-0000-000000000001', 1000, 1200, null, null, 'Cambio posterior al cierre')$$,
          '%validado%', 'Un ahorro validado ya no se modifica');

-- ---------------------------------------------------------------------------
-- 6. Catálogo de criterios y acceso anónimo
-- ---------------------------------------------------------------------------
select throws_ok($$insert into public.criterios_evaluacion (nombre, tipo) values ('Sostenibilidad', 'MANUAL')$$, '42501', null,
          'El comprador no crea criterios');
select pg_temp.como('63000000-0000-0000-0000-000000000005');
select lives_ok($$insert into public.criterios_evaluacion (nombre, tipo, peso_defecto) values ('Sostenibilidad', 'MANUAL', 0)$$,
          'La Jefatura crea criterios manuales');
reset role;
set local role anon;
select throws_ok($$select * from public.comparativo_ranking('64000000-0000-0000-0000-000000000001')$$, '42501', null,
          'Un visitante anónimo no consulta el comparativo');

select * from finish();
rollback;
