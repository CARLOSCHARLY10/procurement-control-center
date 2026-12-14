-- Pruebas de la Fase 2: solicitudes y aprobaciones (pgTAP). Ejecutar con: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

-- Estas pruebas cubren el flujo de aprobadores por reglas (se puede reactivar).
-- El flujo con el Analista de Compras se prueba en fase12_aprobacion_analista.
update public.configuracion_flujo set aprobacion_por_analista = false;

-- ---------------------------------------------------------------------------
-- Datos de prueba
-- ---------------------------------------------------------------------------
insert into public.areas (id, codigo, nombre) values
  ('20000000-0000-0000-0000-00000000000a', 'T2-A', 'Área A'),
  ('20000000-0000-0000-0000-00000000000b', 'T2-B', 'Área B'),
  ('20000000-0000-0000-0000-00000000000c', 'T2-C', 'Área C sin aprobador');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('21000000-0000-0000-0000-00000000000a', 'T2-CC-A', 'CC A', '20000000-0000-0000-0000-00000000000a'),
  ('21000000-0000-0000-0000-00000000000b', 'T2-CC-B', 'CC B', '20000000-0000-0000-0000-00000000000b'),
  ('21000000-0000-0000-0000-00000000000c', 'T2-CC-C', 'CC C', '20000000-0000-0000-0000-00000000000c');
insert into public.categorias_compra (id, nombre) values ('22000000-0000-0000-0000-000000000001', 'T2 Tecnología');

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('23000000-0000-0000-0000-000000000001', 'sol@t2.local',   '{"nombre_completo":"Sol A"}',     'authenticated', 'authenticated'),
  ('23000000-0000-0000-0000-000000000002', 'sol2@t2.local',  '{"nombre_completo":"Sol B"}',     'authenticated', 'authenticated'),
  ('23000000-0000-0000-0000-000000000003', 'apr@t2.local',   '{"nombre_completo":"Apr A"}',     'authenticated', 'authenticated'),
  ('23000000-0000-0000-0000-000000000004', 'aprb@t2.local',  '{"nombre_completo":"Apr B"}',     'authenticated', 'authenticated'),
  ('23000000-0000-0000-0000-000000000005', 'jefa@t2.local',  '{"nombre_completo":"Jefa"}',      'authenticated', 'authenticated'),
  ('23000000-0000-0000-0000-000000000006', 'comp@t2.local',  '{"nombre_completo":"Comprador"}', 'authenticated', 'authenticated'),
  ('23000000-0000-0000-0000-000000000007', 'admin@t2.local', '{"nombre_completo":"Admin"}',     'authenticated', 'authenticated');

insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('23000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('23000000-0000-0000-0000-000000000002', 'SOLICITANTE', null),
  ('23000000-0000-0000-0000-000000000003', 'APROBADOR',   '20000000-0000-0000-0000-00000000000a'),
  ('23000000-0000-0000-0000-000000000004', 'APROBADOR',   '20000000-0000-0000-0000-00000000000b'),
  ('23000000-0000-0000-0000-000000000005', 'JEFATURA',    null),
  ('23000000-0000-0000-0000-000000000006', 'COMPRADOR',   null),
  ('23000000-0000-0000-0000-000000000007', 'ADMIN',       null);

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;

-- Reglas existentes de otras pruebas no deben interferir
update public.reglas_aprobacion set activo = false;


-- Completa la ficha técnica obligatoria (Fase 6+) antes de enviar
create function pg_temp.ficha(p uuid) returns void language sql security definer as $f$
  update public.solicitudes
     set descripcion = descripcion || ' para la operación diaria del área',
         especificaciones = 'Especificaciones técnicas detalladas del bien', criterios_aceptacion = 'Se acepta si cumple lo especificado',
         lugar_entrega = 'Bodega central', tipo_compra = coalesce(tipo_compra, 'NO_RECURRENTE'), fecha_requerida = greatest(fecha_requerida, (now() at time zone 'America/Guayaquil')::date + 45)
   where id = p;
$f$;

-- ---------------------------------------------------------------------------
-- 1. Creación de borradores
-- ---------------------------------------------------------------------------
select pg_temp.como('23000000-0000-0000-0000-000000000001');
select lives_ok($$
  insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
  values ('24000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001',
          'Laptops', 'Renovación de equipos', current_date + 30)$$, 'Solicitante crea un borrador');
select lives_ok($$
  insert into public.solicitudes (centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
  values ('21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001',
          'Desde la app', 'Alta devolviendo el id', current_date + 30) returning id$$,
  'Solicitante crea un borrador y recibe su id (como lo hace la aplicación)');
select is((select area_id from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'),
          '20000000-0000-0000-0000-00000000000a'::uuid, 'El área se toma del centro de costo');
select is((select codigo from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), null,
          'El borrador aún no tiene código');
select throws_ok($$
  insert into public.solicitudes (centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, estado)
  values ('21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001', 'X', 'Y', current_date, 'APROBADA')$$,
  '42501', null, 'No se puede crear una solicitud ya aprobada');
select throws_like($$
  insert into public.solicitudes (centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
  values ('21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001', 'Pasada', 'Fecha', (now() at time zone 'America/Guayaquil')::date - 1)$$,
  '%anterior a hoy%', 'La fecha requerida no puede ser pasada');
select lives_ok($$
  insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, unidad, precio_estimado) values
  ('24000000-0000-0000-0000-000000000001', 'Laptop', 2, 'UND', 400),
  ('24000000-0000-0000-0000-000000000001', 'Mouse', 2, 'UND', 25.50)$$, 'Solicitante agrega líneas');
select is((select monto_estimado from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), 851.00::numeric(14,2),
          'El monto estimado es la suma de las líneas');
select throws_ok($$update public.solicitudes set estado = 'APROBADA' where id = '24000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'El solicitante no puede cambiar el estado directamente');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000006');
select throws_ok($$
  insert into public.solicitudes (centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
  values ('21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001', 'Compra', 'Propia', current_date + 5)$$,
  '42501', null, 'Un comprador sin rol solicitante no crea solicitudes');
reset role;

-- Visibilidad de borradores
select pg_temp.como('23000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), 0,
          'Otro solicitante no ve el borrador ajeno');
reset role;
select pg_temp.como('23000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), 0,
          'El aprobador no ve borradores nunca enviados');
reset role;

-- ---------------------------------------------------------------------------
-- 2. Envío sin reglas: un nivel con el aprobador del área
-- ---------------------------------------------------------------------------
select pg_temp.como('23000000-0000-0000-0000-000000000003');
select throws_ok($$select public.solicitud_enviar('24000000-0000-0000-0000-000000000001')$$, '42501', null,
  'Nadie más que el solicitante puede enviarla');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000001');
select pg_temp.ficha('24000000-0000-0000-0000-000000000001');
select matches(public.solicitud_enviar('24000000-0000-0000-0000-000000000001'), '^SOL-\d{4}-\d{6}$',
  'Al enviar se asigna un código único SOL-AAAA-NNNNNN');
select is((select estado from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), 'EN_APROBACION',
  'Queda en aprobación');
select is((select count(*)::int from public.aprobaciones where solicitud_id = '24000000-0000-0000-0000-000000000001'), 1,
  'Sin reglas, se crea un nivel de aprobación del área');
update public.solicitudes set titulo = 'Cambiado' where id = '24000000-0000-0000-0000-000000000001';
select is((select titulo from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), 'Laptops',
  'Una solicitud enviada ya no se puede editar');
select throws_ok($$insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado)
  values ('24000000-0000-0000-0000-000000000001', 'Extra', 1, 1)$$, '42501', null, 'Ni agregarle líneas');
select throws_ok($$select public.solicitud_decidir('24000000-0000-0000-0000-000000000001', 'APROBAR')$$, '42501', null,
  'El solicitante no puede aprobar su propia solicitud');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'), 0,
  'El aprobador de otra área no la ve');
select throws_ok($$select public.solicitud_decidir('24000000-0000-0000-0000-000000000001', 'APROBAR')$$, '42501', null,
  'El aprobador de otra área no puede decidir');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.mis_aprobaciones_pendientes()), 1, 'El aprobador del área la tiene en su bandeja');
select is((select count(*)::int from public.notificaciones where tipo = 'APROBACION_PENDIENTE'), 1, 'Y recibió una notificación');
select throws_like($$select public.solicitud_decidir('24000000-0000-0000-0000-000000000001', 'DEVOLVER', '  ')$$,
  '%motivo%', 'Devolver exige indicar el motivo');
select is(public.solicitud_decidir('24000000-0000-0000-0000-000000000001', 'DEVOLVER', 'Agregar especificaciones'), 'BORRADOR',
  'El aprobador la devuelve para corregir');
reset role;

-- ---------------------------------------------------------------------------
-- 3. Corrección y reenvío: conserva el código
-- ---------------------------------------------------------------------------
select pg_temp.como('23000000-0000-0000-0000-000000000001');
select lives_ok($$update public.solicitudes set descripcion = 'Renovación de equipos, i7 16GB' where id = '24000000-0000-0000-0000-000000000001'$$,
  'Devuelta, el solicitante puede corregirla');
select is((select n.tipo from public.notificaciones n order by creado_en desc limit 1), 'SOLICITUD_BORRADOR',
  'El solicitante fue notificado de la devolución');
select is(public.solicitud_enviar('24000000-0000-0000-0000-000000000001'),
          (select codigo from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'),
  'Al reenviar conserva el mismo código');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000003');
select is(public.solicitud_decidir('24000000-0000-0000-0000-000000000001', 'APROBAR', null), 'APROBADA',
  'El aprobador del área la aprueba');
reset role;
select is((select count(*)::int from public.notificaciones n
           where n.destinatario_id = '23000000-0000-0000-0000-000000000005' and n.tipo = 'SOLICITUD_POR_ASIGNAR'), 1,
  'La Jefatura recibe aviso de solicitud aprobada por asignar');

-- ---------------------------------------------------------------------------
-- 4. Reglas: dos niveles a partir de 1.000
-- ---------------------------------------------------------------------------
select pg_temp.como('23000000-0000-0000-0000-000000000001');
select throws_ok($$insert into public.reglas_aprobacion (nombre, nivel, tipo_aprobador) values ('Mía', 1, 'JEFATURA')$$,
  '42501', null, 'Un solicitante no puede crear reglas de aprobación');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000007');
select lives_ok($$insert into public.reglas_aprobacion (nombre, nivel, tipo_aprobador, monto_desde) values
  ('Área, todo monto', 1, 'APROBADOR_AREA', 0),
  ('Jefatura desde 1.000', 2, 'JEFATURA', 1000)$$, 'El administrador configura reglas por niveles');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000001');
insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
values ('24000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001',
        'Servidor', 'Servidor de archivos', current_date + 15);
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado)
values ('24000000-0000-0000-0000-000000000002', 'Servidor', 1, 5000);
select pg_temp.ficha('24000000-0000-0000-0000-000000000002');
select ok(public.solicitud_enviar('24000000-0000-0000-0000-000000000002') > (select codigo from public.solicitudes where id = '24000000-0000-0000-0000-000000000001'),
  'La segunda solicitud recibe el siguiente número');
select is((select niveles_total from public.solicitudes where id = '24000000-0000-0000-0000-000000000002'), 2,
  'Por monto, requiere dos niveles');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000005');
select throws_ok($$select public.solicitud_decidir('24000000-0000-0000-0000-000000000002', 'APROBAR')$$, '42501', null,
  'La Jefatura no puede saltarse el primer nivel');
reset role;
select pg_temp.como('23000000-0000-0000-0000-000000000003');
select is(public.solicitud_decidir('24000000-0000-0000-0000-000000000002', 'APROBAR'), 'EN_APROBACION',
  'Aprobado el nivel 1, pasa al nivel 2');
select throws_ok($$select public.solicitud_decidir('24000000-0000-0000-0000-000000000002', 'APROBAR')$$, '42501', null,
  'El aprobador del área no puede aprobar también el nivel 2');
reset role;
select pg_temp.como('23000000-0000-0000-0000-000000000005');
select is(public.solicitud_decidir('24000000-0000-0000-0000-000000000002', 'APROBAR', 'Ok presupuesto'), 'APROBADA',
  'La Jefatura aprueba el nivel 2 y la solicitud queda aprobada');
select ok((select count(*) from public.solicitudes where id in ('24000000-0000-0000-0000-000000000001', '24000000-0000-0000-0000-000000000002')) = 2,
  'La Jefatura ve todas las solicitudes');
reset role;

-- ---------------------------------------------------------------------------
-- 5. Rechazo, anulación y área sin aprobador
-- ---------------------------------------------------------------------------
select pg_temp.como('23000000-0000-0000-0000-000000000001');
insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
values ('24000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-00000000000a', '22000000-0000-0000-0000-000000000001',
        'Sillas', 'Sillas ergonómicas', current_date + 10);
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado)
values ('24000000-0000-0000-0000-000000000003', 'Silla', 3, 100);
select pg_temp.ficha('24000000-0000-0000-0000-000000000003');
select lives_ok($$select public.solicitud_enviar('24000000-0000-0000-0000-000000000003')$$, 'Envía una tercera solicitud');
reset role;
select pg_temp.como('23000000-0000-0000-0000-000000000003');
select is(public.solicitud_decidir('24000000-0000-0000-0000-000000000003', 'RECHAZAR', 'No hay presupuesto'), 'RECHAZADA',
  'El aprobador la rechaza con motivo');
reset role;

select pg_temp.como('23000000-0000-0000-0000-000000000002');
insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida)
values ('24000000-0000-0000-0000-000000000004', '21000000-0000-0000-0000-00000000000c', '22000000-0000-0000-0000-000000000001',
        'Papel', 'Resmas', current_date + 3);
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado)
values ('24000000-0000-0000-0000-000000000004', 'Resma', 10, 5);
reset role;
select pg_temp.como('23000000-0000-0000-0000-000000000007');
update public.reglas_aprobacion set activo = false;
reset role;
select pg_temp.como('23000000-0000-0000-0000-000000000002');
select pg_temp.ficha('24000000-0000-0000-0000-000000000004');
select throws_like($$select public.solicitud_enviar('24000000-0000-0000-0000-000000000004')$$, '%No hay un aprobador activo%',
  'No se puede enviar si el área no tiene aprobador configurado');
select lives_ok($$select public.solicitud_anular('24000000-0000-0000-0000-000000000004', 'Ya no se necesita')$$,
  'El solicitante anula su borrador con motivo');
select throws_like($$select public.solicitud_anular('24000000-0000-0000-0000-000000000004', 'otra vez')$$, '%estado actual%',
  'Una solicitud anulada no se puede volver a anular');
reset role;

-- ---------------------------------------------------------------------------
-- 6. Historial y notificaciones
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.historial_estados where registro_id = '24000000-0000-0000-0000-000000000001'), 4,
  'El historial registra enviar, devolver, reenviar y aprobar');
select throws_like($$delete from public.historial_estados$$, '%no se puede modificar%', 'El historial de estados es inalterable');

select pg_temp.como('23000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.notificaciones where destinatario_id <> '23000000-0000-0000-0000-000000000001'), 0,
  'Cada usuario solo ve sus notificaciones');
reset role;

select * from finish();
rollback;
