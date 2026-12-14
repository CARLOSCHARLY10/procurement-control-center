-- Pruebas de la Fase 3: comprador, proveedores, cotizaciones, OC y adjuntos (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(57);

-- ---------------------------------------------------------------------------
-- Datos de prueba
-- ---------------------------------------------------------------------------
insert into public.areas (id, codigo, nombre) values ('30000000-0000-0000-0000-00000000000a', 'T3-A', 'Área T3');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('31000000-0000-0000-0000-00000000000a', 'T3-CC', 'CC T3', '30000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values ('32000000-0000-0000-0000-000000000001', 'T3 Equipos');

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('33000000-0000-0000-0000-000000000001', 'sol@t3.local',   '{"nombre_completo":"Sol"}',     'authenticated', 'authenticated'),
  ('33000000-0000-0000-0000-000000000002', 'jefa@t3.local',  '{"nombre_completo":"Jefa"}',    'authenticated', 'authenticated'),
  ('33000000-0000-0000-0000-000000000003', 'comp@t3.local',  '{"nombre_completo":"Comp"}',    'authenticated', 'authenticated'),
  ('33000000-0000-0000-0000-000000000004', 'comp2@t3.local', '{"nombre_completo":"Comp Dos"}','authenticated', 'authenticated'),
  ('33000000-0000-0000-0000-000000000005', 'admin@t3.local', '{"nombre_completo":"Admin"}',   'authenticated', 'authenticated'),
  ('33000000-0000-0000-0000-000000000006', 'aud@t3.local',   '{"nombre_completo":"Auditor"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol) values
  ('33000000-0000-0000-0000-000000000001', 'SOLICITANTE'),
  ('33000000-0000-0000-0000-000000000002', 'JEFATURA'),
  ('33000000-0000-0000-0000-000000000003', 'COMPRADOR'),
  ('33000000-0000-0000-0000-000000000004', 'COMPRADOR'),
  ('33000000-0000-0000-0000-000000000005', 'ADMIN'),
  ('33000000-0000-0000-0000-000000000006', 'AUDITOR');

-- Solicitud aprobada por USD 1.000 (creada directamente para la prueba)
insert into public.solicitudes (id, codigo, solicitante_id, area_id, centro_costo_id, categoria_id, titulo, descripcion,
                                fecha_requerida, estado, ronda, aprobada_en)
values ('34000000-0000-0000-0000-000000000001', 'PRB3-SOL-1', '33000000-0000-0000-0000-000000000001',
        '30000000-0000-0000-0000-00000000000a', '31000000-0000-0000-0000-00000000000a', '32000000-0000-0000-0000-000000000001',
        'Equipos T3', 'Prueba de fase 3', current_date + 30, 'APROBADA', 1, now());
insert into public.solicitud_lineas (id, solicitud_id, orden, descripcion, cantidad, unidad, precio_estimado) values
  ('34100000-0000-0000-0000-000000000001', '34000000-0000-0000-0000-000000000001', 1, 'Equipo', 2, 'UND', 500);

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

select is((select monto_estimado from public.solicitudes where id = '34000000-0000-0000-0000-000000000001'), 1000.00::numeric,
          'La solicitud de prueba vale USD 1.000');

-- ---------------------------------------------------------------------------
-- 1. Separación de funciones: el Administrador no ve compras
-- ---------------------------------------------------------------------------
select pg_temp.como('33000000-0000-0000-0000-000000000005');
select is((select count(*)::int from public.solicitudes where id = '34000000-0000-0000-0000-000000000001'), 0,
          'El Administrador no ve solicitudes de compra');
select throws_ok($$insert into public.proveedores (identificacion, razon_social) values ('0990000000001', 'Admin SA')$$,
  '42501', null, 'El Administrador no registra proveedores');
reset role;

-- ---------------------------------------------------------------------------
-- 2. Asignación de comprador
-- ---------------------------------------------------------------------------
select pg_temp.como('33000000-0000-0000-0000-000000000003');
select throws_ok($$select public.solicitud_asignar('34000000-0000-0000-0000-000000000001', '33000000-0000-0000-0000-000000000003')$$,
  '42501', null, 'Un comprador no puede asignarse solicitudes');
select is((select count(*)::int from public.solicitudes where id = '34000000-0000-0000-0000-000000000001'), 0,
          'El comprador no ve solicitudes que no le asignaron');
select pg_temp.como('33000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.compradores_disponibles()), 2, 'La Jefatura ve los compradores disponibles');
select throws_like($$select public.solicitud_asignar('34000000-0000-0000-0000-000000000001', '33000000-0000-0000-0000-000000000001')$$,
  '%no es un analista de compras activo%', 'No se puede asignar a alguien sin rol Comprador');
select lives_ok($$select public.solicitud_asignar('34000000-0000-0000-0000-000000000001', '33000000-0000-0000-0000-000000000003')$$,
  'La Jefatura asigna el comprador');
reset role;
select is((select estado from public.solicitudes where id = '34000000-0000-0000-0000-000000000001'), 'EN_GESTION',
          'La solicitud queda En gestión');
select ok(exists(select 1 from public.notificaciones where destinatario_id = '33000000-0000-0000-0000-000000000003' and tipo = 'SOLICITUD_ASIGNADA'),
          'El comprador recibe aviso de la asignación');
select ok(exists(select 1 from public.historial_estados where registro_id = '34000000-0000-0000-0000-000000000001' and accion = 'ASIGNAR'),
          'La asignación queda en el historial');

-- ---------------------------------------------------------------------------
-- 3. Proveedores
-- ---------------------------------------------------------------------------
select pg_temp.como('33000000-0000-0000-0000-000000000001');
select throws_ok($$insert into public.proveedores (identificacion, razon_social) values ('0990000000002', 'Sol SA')$$,
  '42501', null, 'Un solicitante no registra proveedores');
select pg_temp.como('33000000-0000-0000-0000-000000000003');
select throws_ok($$insert into public.proveedores (identificacion, razon_social) values ('099000000', 'RUC corto')$$,
  '23514', null, 'El RUC debe tener 13 dígitos');
select lives_ok($$insert into public.proveedores (id, identificacion, razon_social, email) values
  ('35000000-0000-0000-0000-000000000001', '0990000000001', 'Tecno Uno SA', 'ventas@uno.test'),
  ('35000000-0000-0000-0000-000000000002', '0990000000002', 'Tecno Dos SA', null)$$, 'El comprador registra proveedores');
select throws_ok($$insert into public.proveedores (identificacion, razon_social) values ('0990000000001', 'Duplicado')$$,
  '23505', null, 'No se repite la identificación del proveedor');
select throws_ok($$update public.proveedores set referencia_externa = 'SAP-1' where id = '35000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'Nadie escribe la referencia SAP/Ariba (reservada a la integración)');
select pg_temp.como('33000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.proveedores), 0, 'Un solicitante no ve proveedores');

-- ---------------------------------------------------------------------------
-- 4. Cotizaciones
-- ---------------------------------------------------------------------------
select pg_temp.como('33000000-0000-0000-0000-000000000004');
select throws_ok($$insert into public.cotizaciones (solicitud_id, proveedor_id, monto) values
  ('34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000001', 900)$$,
  '42501', null, 'Otro comprador no registra cotizaciones en una solicitud ajena');
select pg_temp.como('33000000-0000-0000-0000-000000000003');
select lives_ok($$insert into public.cotizaciones (id, solicitud_id, proveedor_id, monto, numero_proveedor) values
  ('36000000-0000-0000-0000-000000000001', '34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000001', 900, 'COT-77'),
  ('36000000-0000-0000-0000-000000000002', '34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000002', 950, null)$$,
  'El comprador asignado registra dos cotizaciones');
select pg_temp.como('33000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.cotizaciones where solicitud_id = '34000000-0000-0000-0000-000000000001'), 0,
          'Otro comprador no ve esas cotizaciones');
select pg_temp.como('33000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.cotizaciones), 0, 'El solicitante no ve las cotizaciones');
select pg_temp.como('33000000-0000-0000-0000-000000000006');
select is((select count(*)::int from public.cotizaciones where solicitud_id = '34000000-0000-0000-0000-000000000001'), 2,
          'El Auditor ve las cotizaciones');

-- ---------------------------------------------------------------------------
-- 5. Órdenes de compra
-- ---------------------------------------------------------------------------
select pg_temp.como('33000000-0000-0000-0000-000000000004');
select throws_ok($$insert into public.ordenes_compra (solicitud_id, proveedor_id) values
  ('34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'Otro comprador no crea OC de una solicitud ajena');
select pg_temp.como('33000000-0000-0000-0000-000000000003');
select throws_like($$insert into public.ordenes_compra (solicitud_id, proveedor_id, cotizacion_id) values
  ('34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000002', '36000000-0000-0000-0000-000000000001')$$,
  '%no corresponde%', 'La cotización debe ser del mismo proveedor');
select lives_ok($$insert into public.ordenes_compra (id, solicitud_id, proveedor_id, cotizacion_id) values
  ('37000000-0000-0000-0000-000000000001', '34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000001', '36000000-0000-0000-0000-000000000001')
  returning id$$, 'El comprador crea una OC en borrador');
select lives_ok($$insert into public.oc_lineas (oc_id, orden, solicitud_linea_id, descripcion, cantidad, unidad, precio_unitario) values
  ('37000000-0000-0000-0000-000000000001', 1, '34100000-0000-0000-0000-000000000001', 'Equipo', 2, 'UND', 450)$$,
  'El comprador agrega líneas a su OC');
select is((select monto_total from public.ordenes_compra where id = '37000000-0000-0000-0000-000000000001'), 900.00::numeric,
          'El total de la OC se calcula de sus líneas');
select throws_ok($$update public.ordenes_compra set estado = 'EMITIDA' where id = '37000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'El estado de la OC no se cambia directamente');
select throws_ok($$update public.ordenes_compra set monto_total = 1 where id = '37000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'El monto de la OC no se cambia directamente');
select pg_temp.como('33000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.ordenes_compra), 0, 'El solicitante no ve OC en borrador');

select pg_temp.como('33000000-0000-0000-0000-000000000004');
select throws_ok($$select public.oc_emitir('37000000-0000-0000-0000-000000000001')$$, '42501', null, 'Otro comprador no emite la OC');
select pg_temp.como('33000000-0000-0000-0000-000000000003');
select is(public.oc_emitir('37000000-0000-0000-0000-000000000001'), 'EMITIDA', 'Dentro del monto aprobado la OC se emite directo');
select matches((select codigo from public.ordenes_compra where id = '37000000-0000-0000-0000-000000000001'), '^OC-\d{4}-\d{6}$',
          'La OC emitida recibe código OC-AAAA-NNNNNN');
select ok((select seleccionada from public.cotizaciones where id = '36000000-0000-0000-0000-000000000001'),
          'La cotización usada queda marcada como seleccionada');
select is((select count(*)::int from public.oc_lineas where oc_id = '37000000-0000-0000-0000-000000000001'
           and descripcion = 'Equipo'), 1, 'El comprador ve las líneas de su OC');
update public.oc_lineas set precio_unitario = 1 where oc_id = '37000000-0000-0000-0000-000000000001';
select is((select monto_total from public.ordenes_compra where id = '37000000-0000-0000-0000-000000000001'), 900.00::numeric,
          'Una OC emitida no se puede modificar');
select throws_ok($$select public.oc_anular('37000000-0000-0000-0000-000000000001', 'Error')$$, '42501', null,
          'El comprador no anula una OC ya emitida');

select pg_temp.como('33000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.ordenes_compra), 1, 'El solicitante ve la OC emitida de su solicitud');
select ok(exists(select 1 from public.historial_estados where entidad = 'OC' and accion = 'EMITIR'), 'El solicitante ve el historial de la OC');

-- Segunda OC que excede lo aprobado (900 + 300 > 1.000)
select pg_temp.como('33000000-0000-0000-0000-000000000003');
insert into public.ordenes_compra (id, solicitud_id, proveedor_id) values
  ('37000000-0000-0000-0000-000000000002', '34000000-0000-0000-0000-000000000001', '35000000-0000-0000-0000-000000000002');
insert into public.oc_lineas (oc_id, descripcion, cantidad, precio_unitario) values ('37000000-0000-0000-0000-000000000002', 'Instalación', 1, 300);
select is(public.oc_emitir('37000000-0000-0000-0000-000000000002'), 'EN_APROBACION', 'Si excede lo aprobado la OC pasa a aprobación');
select throws_ok($$select public.oc_decidir('37000000-0000-0000-0000-000000000002', 'APROBAR')$$, '42501', null,
          'El comprador no aprueba su propia OC');
select pg_temp.como('33000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.mis_oc_por_aprobar()), 1, 'La Jefatura ve la OC por aprobar');
select throws_like($$select public.oc_decidir('37000000-0000-0000-0000-000000000002', 'DEVOLVER')$$, '%motivo%',
          'Devolver una OC exige motivo');
select is(public.oc_decidir('37000000-0000-0000-0000-000000000002', 'APROBAR', 'Ampliación autorizada'), 'EMITIDA',
          'La Jefatura aprueba y la OC queda emitida');
select throws_like($$select public.solicitud_anular('34000000-0000-0000-0000-000000000001', 'Ya no')$$, '%órdenes de compra vigentes%',
          'No se anula una solicitud con OC vigentes');
select lives_ok($$select public.oc_anular('37000000-0000-0000-0000-000000000002', 'Proveedor no entregará')$$,
          'La Jefatura puede anular una OC emitida');
reset role;

-- ---------------------------------------------------------------------------
-- 6. Adjuntos protegidos
-- ---------------------------------------------------------------------------
select pg_temp.como('33000000-0000-0000-0000-000000000001');
select throws_ok($$select public.adjunto_preparar('COTIZACION', '36000000-0000-0000-0000-000000000002', 'cot.pdf', 'application/pdf', 1000)$$,
  '42501', null, 'El solicitante no adjunta en cotizaciones');
select pg_temp.como('33000000-0000-0000-0000-000000000003');
select throws_like($$select public.adjunto_preparar('COTIZACION', '36000000-0000-0000-0000-000000000002', 'virus.exe', 'application/x-msdownload', 1000)$$,
  '%no permitido%', 'Solo se aceptan tipos de archivo permitidos');
select throws_like($$select public.adjunto_preparar('COTIZACION', '36000000-0000-0000-0000-000000000002', 'grande.pdf', 'application/pdf', 20000000)$$,
  '%10 MB%', 'Máximo 10 MB por archivo');
select throws_ok($$insert into public.adjuntos (entidad, registro_id, nombre_archivo, tipo_mime, tamano_bytes, ruta)
  values ('OC', '37000000-0000-0000-0000-000000000001', 'x.pdf', 'application/pdf', 10, 'oc/x')$$,
  '42501', null, 'Nadie registra adjuntos sin pasar por las funciones');

create temp table t_adj as
  select * from public.adjunto_preparar('COTIZACION', '36000000-0000-0000-0000-000000000002', 'cotizacion.pdf', 'application/pdf', 1000);
select throws_like($$select public.adjunto_confirmar((select id from t_adj))$$, '%no se recibió%',
          'No se confirma un adjunto cuyo archivo no llegó');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('adjuntos', (select ruta from t_adj))$$,
          'El comprador sube el archivo a la ruta reservada');
select lives_ok($$select public.adjunto_confirmar((select id from t_adj))$$, 'El adjunto queda confirmado');

select pg_temp.como('33000000-0000-0000-0000-000000000004');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('adjuntos', 'cotizacion/otra-ruta/archivo')$$,
          '42501', null, 'Nadie sube archivos fuera de una ruta reservada para él');
select is((select count(*)::int from storage.objects where bucket_id = 'adjuntos'), 0, 'Otro comprador no puede descargar el archivo');
select pg_temp.como('33000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.adjuntos), 0, 'El solicitante no ve adjuntos de cotizaciones');
select pg_temp.como('33000000-0000-0000-0000-000000000002');
select is((select count(*)::int from storage.objects where bucket_id = 'adjuntos'), 1, 'La Jefatura puede descargar el archivo');
reset role;

select * from finish();
rollback;
