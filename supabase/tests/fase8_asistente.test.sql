-- Pruebas: asistente del solicitante, presupuesto, licitación y adjuntos (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

insert into public.areas (id, codigo, nombre) values ('80000000-0000-0000-0000-00000000000a', 'T8-A', 'Área T8');
insert into public.centros_costo (id, codigo, nombre, area_id) values
  ('81000000-0000-0000-0000-00000000000a', 'T8-CC', 'CC T8', '80000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values
  ('82000000-0000-0000-0000-000000000001', 'T8 Tecnología'),
  ('82000000-0000-0000-0000-000000000002', 'T8 Servicios');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('83000000-0000-0000-0000-000000000001', 'sol@t8.local',  '{"nombre_completo":"Sol"}',  'authenticated', 'authenticated'),
  ('83000000-0000-0000-0000-000000000002', 'apr@t8.local',  '{"nombre_completo":"Apr"}',  'authenticated', 'authenticated'),
  ('83000000-0000-0000-0000-000000000003', 'otro@t8.local', '{"nombre_completo":"Otro"}', 'authenticated', 'authenticated'),
  ('83000000-0000-0000-0000-000000000005', 'jefa@t8.local', '{"nombre_completo":"Jefa"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol, area_id) values
  ('83000000-0000-0000-0000-000000000001', 'SOLICITANTE', null),
  ('83000000-0000-0000-0000-000000000003', 'SOLICITANTE', null),
  ('83000000-0000-0000-0000-000000000002', 'APROBADOR', '80000000-0000-0000-0000-00000000000a'),
  ('83000000-0000-0000-0000-000000000005', 'JEFATURA', null);
update public.reglas_aprobacion set activo = false;

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
-- Crea un borrador completo del asistente con una línea de cantidad 1 y el precio dado
create function pg_temp.borrador(p_id uuid, p_cat uuid, p_precio numeric, p_conoc text) returns void language sql as $$
  insert into public.solicitudes (id, origen, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, tipo_compra,
                                  especificaciones, criterios_aceptacion, lugar_entrega, conocimiento_valor)
  values (p_id, 'ASISTENTE', '81000000-0000-0000-0000-00000000000a', p_cat, 'Compra T8',
          'Necesidad de prueba para el área T8 con detalle suficiente', (now() at time zone 'America/Guayaquil')::date + 60, 'NO_RECURRENTE',
          'Especificación de prueba con más de veinte caracteres', 'Conformidad del área', 'Oficina matriz', p_conoc);
  insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values (p_id, 'Ítem', 1, p_precio);
$$;

select pg_temp.como('83000000-0000-0000-0000-000000000001');

-- ---------------------------------------------------------------------------
-- 1. Borradores progresivos
-- ---------------------------------------------------------------------------
select lives_ok($$insert into public.solicitudes (id, origen, asistente_paso, necesidad_tipo, titulo, descripcion)
  values ('84000000-0000-0000-0000-000000000001', 'ASISTENTE', 2, 'PRODUCTO', 'Laptops', 'Laptops para el equipo comercial')$$,
  'Un borrador del asistente se guarda sin centro de costo, categoría ni fecha');
select throws_like($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000001')$$, '%centro de costo%',
  'Para enviar sigue siendo obligatorio el centro de costo');
update public.solicitudes set centro_costo_id = '81000000-0000-0000-0000-00000000000a' where id = '84000000-0000-0000-0000-000000000001';
select is((select area_id from public.solicitudes where id = '84000000-0000-0000-0000-000000000001'), '80000000-0000-0000-0000-00000000000a'::uuid,
  'El área se toma del centro de costo al elegirlo');
select throws_like($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000001')$$, '%categoría%', 'También la categoría');
select throws_ok($$update public.solicitudes set necesidad_tipo = 'LICITACION' where id = '84000000-0000-0000-0000-000000000001'$$, '23514', null,
  'Licitación no es un tipo de necesidad ni de compra');
select throws_ok($$update public.solicitudes set tipo_compra = 'LICITACION' where id = '84000000-0000-0000-0000-000000000001'$$, '23514', null,
  'Licitación no es un tipo de compra');
select lives_ok($$update public.solicitudes set tipo_compra = 'PROYECTO_INVERSION' where id = '84000000-0000-0000-0000-000000000001'$$,
  'Proyecto / inversión es un tipo de compra válido');
insert into public.solicitudes (id, origen, titulo, descripcion) values ('84000000-0000-0000-0000-000000000002', 'ASISTENTE', 'Descartado', 'Borrador que se descarta');
select lives_ok($$select public.solicitud_anular('84000000-0000-0000-0000-000000000002', 'Ya no se necesita')$$,
  'Un borrador incompleto del asistente se puede anular');
select is(public.dias_compra('82000000-0000-0000-0000-000000000001', 'NORMAL', 'PROYECTO_INVERSION'), 15, 'Proyecto / inversión: 15 días hábiles por defecto');

-- ---------------------------------------------------------------------------
-- 2. Umbral de licitación (USD 50.000)
-- ---------------------------------------------------------------------------
select pg_temp.borrador('84000000-0000-0000-0000-000000000011', '82000000-0000-0000-0000-000000000001', 49999, 'CONOCIDO');
select pg_temp.borrador('84000000-0000-0000-0000-000000000012', '82000000-0000-0000-0000-000000000002', 50000, 'REFERENCIAL');
select pg_temp.borrador('84000000-0000-0000-0000-000000000013', '82000000-0000-0000-0000-000000000002', 0, 'DESCONOCIDO');
select is((select licitacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000011'), 'NO_REQUIERE', 'USD 49.999 no activa la licitación');
select is((select licitacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000012'), 'REQUIERE', 'USD 50.000 sí activa la licitación');
select is((select licitacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000013'), 'POR_DETERMINAR', 'Valor desconocido: queda por determinar');
update public.solicitudes set valor_total_necesidad = 80000 where id = '84000000-0000-0000-0000-000000000011';
select is((select licitacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000011'), 'REQUIERE',
  'Si es parte de una necesidad mayor, cuenta el valor total');
update public.solicitudes set valor_total_necesidad = null where id = '84000000-0000-0000-0000-000000000011';
select throws_ok($$update public.solicitudes set licitacion = 'NO_REQUIERE' where id = '84000000-0000-0000-0000-000000000012'$$, '42501', null,
  'Nadie puede quitar la marca de licitación a mano');

-- ---------------------------------------------------------------------------
-- 3. Presupuesto: sin valor conocido se puede registrar
-- ---------------------------------------------------------------------------
select lives_ok($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000013')$$, 'Sin conocer el costo, la solicitud se envía');
select is((select licitacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000013'), 'POR_DETERMINAR',
  'Enviada sin valor, sigue pendiente de evaluación por Compras');
insert into public.solicitudes (id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, tipo_compra,
                                especificaciones, criterios_aceptacion, lugar_entrega, conocimiento_valor)
values ('84000000-0000-0000-0000-000000000014', '81000000-0000-0000-0000-00000000000a', '82000000-0000-0000-0000-000000000001', 'Sin precio',
        'Necesidad sin precio pero declarada como conocida', current_date + 60, 'NO_RECURRENTE',
        'Especificación de prueba con más de veinte caracteres', 'Conformidad', 'Oficina', 'CONOCIDO');
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values ('84000000-0000-0000-0000-000000000014', 'Ítem', 1, 0);
select throws_like($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000014')$$, '%mayor que cero%',
  'Si dice conocer el valor, el monto no puede ser cero');
select lives_ok($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000011')$$, 'Una compra con valor conocido se envía');

-- ---------------------------------------------------------------------------
-- 4. Información pendiente de confirmar
-- ---------------------------------------------------------------------------
insert into public.solicitudes (id, origen, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida, tipo_compra, conocimiento_valor, lugar_entrega)
values ('84000000-0000-0000-0000-000000000021', 'ASISTENTE', '81000000-0000-0000-0000-00000000000a', '82000000-0000-0000-0000-000000000002',
        'Estudio de mercado', 'Conocer precios de mercado de servicios de limpieza para las oficinas', current_date + 60,
        'NO_RECURRENTE', 'DESCONOCIDO', 'Oficinas');
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, unidad, precio_estimado) values ('84000000-0000-0000-0000-000000000021', 'Estudio', 1, 'SERV', 0);
select throws_like($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000021')$$, '%especificaciones%',
  'Sin especificaciones ni declararlas pendientes no se envía');
update public.solicitudes set pendientes_confirmar = '{ESPECIFICACIONES,CRITERIOS_ACEPTACION}', estudio_mercado = true, sin_intencion_compra = true,
       apoyo_compras = '{ESTUDIO_MERCADO}' where id = '84000000-0000-0000-0000-000000000021';
select lives_ok($$select public.solicitud_enviar('84000000-0000-0000-0000-000000000021')$$,
  'Un estudio de mercado con datos marcados "pendiente de confirmar" se envía');
select throws_ok($$update public.solicitudes set apoyo_compras = '{ADJUDICAR}' where id = '84000000-0000-0000-0000-000000000001'$$, '23514', null,
  'Solo se aceptan expectativas de apoyo conocidas (no hay "adjudicar")');

-- ---------------------------------------------------------------------------
-- 5. Fraccionamiento: dos solicitudes que juntas pasan el umbral
-- ---------------------------------------------------------------------------
select pg_temp.borrador('84000000-0000-0000-0000-000000000031', '82000000-0000-0000-0000-000000000001', 30000, 'CONOCIDO');
select pg_temp.borrador('84000000-0000-0000-0000-000000000032', '82000000-0000-0000-0000-000000000001', 30000, 'CONOCIDO');
select public.solicitud_enviar('84000000-0000-0000-0000-000000000031');
reset role;
select is((select alerta_fragmentacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000031'), true,
  'Con la de USD 49.999 ya enviada en la misma área y categoría, se alerta posible fraccionamiento');
select is((select licitacion from public.solicitudes where id = '84000000-0000-0000-0000-000000000031'), 'POR_DETERMINAR',
  'Con alerta de fraccionamiento, Compras determina el procedimiento');
select ok(exists (select 1 from public.notificaciones where destinatario_id = '83000000-0000-0000-0000-000000000005' and tipo = 'LICITACION'),
  'La Jefatura recibe aviso de licitación o fraccionamiento');

-- ---------------------------------------------------------------------------
-- 6. Adjuntos: extensión, descripción y permisos
-- ---------------------------------------------------------------------------
select pg_temp.como('83000000-0000-0000-0000-000000000001');
select throws_like($$select * from public.adjunto_preparar('SOLICITUD', '84000000-0000-0000-0000-000000000001', 'factura.pdf.exe', 'application/pdf', 1000)$$,
  '%extensión%', 'Un ejecutable disfrazado de PDF se rechaza en la base de datos');
select throws_like($$select * from public.adjunto_preparar('SOLICITUD', '84000000-0000-0000-0000-000000000001', 'programa.exe', 'application/x-msdownload', 1000)$$,
  '%no permitido%', 'Un ejecutable se rechaza');
select lives_ok($$select * from public.adjunto_preparar('SOLICITUD', '84000000-0000-0000-0000-000000000001', 'equipo actual.JPEG', 'image/jpeg', 2000,
  'Fotografía del equipo que necesitamos reemplazar', 'FOTOGRAFIA')$$, 'Una foto se acepta con su descripción y tipo');
select pg_temp.como('83000000-0000-0000-0000-000000000003');
select throws_ok($$select public.adjunto_describir((select id from public.adjuntos where nombre_archivo = 'equipo actual.JPEG'), 'x', 'OTRO')$$,
  '42501', null, 'Otro usuario no puede cambiar la descripción de un adjunto ajeno');

select * from finish();
rollback;
