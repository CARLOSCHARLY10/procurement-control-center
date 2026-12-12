-- Pruebas de la Fase 5: indicadores respetan los permisos de cada usuario (pgTAP)
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

insert into public.areas (id, codigo, nombre) values ('50000000-0000-0000-0000-00000000000a', 'T5-A', 'Área T5');
insert into public.centros_costo (id, codigo, nombre, area_id) values ('51000000-0000-0000-0000-00000000000a', 'T5-CC', 'CC T5', '50000000-0000-0000-0000-00000000000a');
insert into public.categorias_compra (id, nombre) values ('52000000-0000-0000-0000-000000000001', 'T5 Categoría');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('53000000-0000-0000-0000-000000000001', 'sol@t5.local',   '{"nombre_completo":"Sol"}',   'authenticated', 'authenticated'),
  ('53000000-0000-0000-0000-000000000002', 'sol2@t5.local',  '{"nombre_completo":"Sol 2"}', 'authenticated', 'authenticated'),
  ('53000000-0000-0000-0000-000000000003', 'comp@t5.local',  '{"nombre_completo":"Comp"}',  'authenticated', 'authenticated'),
  ('53000000-0000-0000-0000-000000000004', 'comp2@t5.local', '{"nombre_completo":"Comp 2"}','authenticated', 'authenticated'),
  ('53000000-0000-0000-0000-000000000005', 'aud@t5.local',   '{"nombre_completo":"Aud"}',   'authenticated', 'authenticated'),
  ('53000000-0000-0000-0000-000000000006', 'admin@t5.local', '{"nombre_completo":"Admin"}', 'authenticated', 'authenticated');
insert into public.usuario_roles (usuario_id, rol) values
  ('53000000-0000-0000-0000-000000000001', 'SOLICITANTE'), ('53000000-0000-0000-0000-000000000002', 'SOLICITANTE'),
  ('53000000-0000-0000-0000-000000000003', 'COMPRADOR'), ('53000000-0000-0000-0000-000000000004', 'COMPRADOR'),
  ('53000000-0000-0000-0000-000000000005', 'AUDITOR'), ('53000000-0000-0000-0000-000000000006', 'ADMIN');
insert into public.proveedores (id, identificacion, razon_social) values ('55000000-0000-0000-0000-000000000001', '0990000000555', 'Proveedor T5');

-- Dos solicitudes (de dos solicitantes y dos compradores), cada una con una OC recibida
insert into public.solicitudes (id, codigo, solicitante_id, area_id, centro_costo_id, categoria_id, titulo, descripcion, fecha_requerida,
                                estado, ronda, enviada_en, aprobada_en, comprador_id, asignada_en)
select ('54000000-0000-0000-0000-00000000000' || n)::uuid, 'PRB5-SOL-' || n, u.sol, '50000000-0000-0000-0000-00000000000a',
       '51000000-0000-0000-0000-00000000000a', '52000000-0000-0000-0000-000000000001', 'T5 ' || n, 'Prueba', current_date + 30,
       'EN_GESTION', 1, now() - interval '5 days', now() - interval '4 days', u.comp, now() - interval '3 days'
from (values (1, '53000000-0000-0000-0000-000000000001'::uuid, '53000000-0000-0000-0000-000000000003'::uuid),
             (2, '53000000-0000-0000-0000-000000000002'::uuid, '53000000-0000-0000-0000-000000000004'::uuid)) u(n, sol, comp);
insert into public.solicitud_lineas (solicitud_id, descripcion, cantidad, precio_estimado) values
  ('54000000-0000-0000-0000-000000000001', 'Item', 1, 1000), ('54000000-0000-0000-0000-000000000002', 'Item', 1, 500);
insert into public.ordenes_compra (id, codigo, solicitud_id, proveedor_id, comprador_id, estado, emitida_en, fecha_entrega, recibida_en) values
  ('57000000-0000-0000-0000-000000000001', 'PRB5-OC-1', '54000000-0000-0000-0000-000000000001', '55000000-0000-0000-0000-000000000001',
   '53000000-0000-0000-0000-000000000003', 'RECIBIDA', now() - interval '2 days', current_date + 10, now() - interval '1 day'),
  ('57000000-0000-0000-0000-000000000002', 'PRB5-OC-2', '54000000-0000-0000-0000-000000000002', '55000000-0000-0000-0000-000000000001',
   '53000000-0000-0000-0000-000000000004', 'EMITIDA', now() - interval '2 days', (now() at time zone 'America/Guayaquil')::date - 1, null);
insert into public.oc_lineas (oc_id, descripcion, cantidad, precio_unitario) values
  ('57000000-0000-0000-0000-000000000001', 'Item', 1, 900), ('57000000-0000-0000-0000-000000000002', 'Item', 1, 400);

create function pg_temp.como(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
$$;
create function pg_temp.ind() returns jsonb language sql as $$
  select public.indicadores_compras(current_date - 30, current_date + 1)
$$;

select pg_temp.como('53000000-0000-0000-0000-000000000005');
select ok((pg_temp.ind() ->> 'monto_oc')::numeric >= 1300, 'El Auditor ve el monto de todas las OC');
select ok((pg_temp.ind() ->> 'oc_atrasadas')::int >= 1, 'El Auditor ve las OC atrasadas');
select is((select (e ->> 'monto')::numeric from jsonb_array_elements(pg_temp.ind() -> 'por_area') e where e ->> 'nombre' = 'Área T5'), 1300::numeric,
          'Monto por área correcto');
select is((select (e ->> 'monto')::numeric from jsonb_array_elements(pg_temp.ind() -> 'top_proveedores') e where e ->> 'nombre' = 'Proveedor T5'), 1300::numeric,
          'Monto por proveedor correcto');

select pg_temp.como('53000000-0000-0000-0000-000000000003');
select is((pg_temp.ind() ->> 'monto_oc')::numeric, 900::numeric, 'El comprador solo cuenta sus propias OC');
select is((pg_temp.ind() ->> 'diferencia_vs_aprobado')::numeric, 100::numeric, 'Diferencia vs. aprobado: 1.000 - 900');
select is((pg_temp.ind() ->> 'entregas_a_tiempo')::int, 1, 'La OC recibida antes de la fecha cuenta como a tiempo');

select pg_temp.como('53000000-0000-0000-0000-000000000002');
select is((pg_temp.ind() ->> 'monto_oc')::numeric, 400::numeric, 'El solicitante solo cuenta las OC de sus solicitudes');
select is((pg_temp.ind() ->> 'solicitudes_enviadas')::int, 1, 'El solicitante solo cuenta sus solicitudes');

select pg_temp.como('53000000-0000-0000-0000-000000000006');
select is((pg_temp.ind() ->> 'monto_oc')::numeric, 0::numeric, 'El Administrador no ve montos de compras');
select is((pg_temp.ind() ->> 'solicitudes_enviadas')::int, 0, 'El Administrador no ve solicitudes');
reset role;

set local role anon;
select throws_ok($$select public.indicadores_compras(current_date, current_date)$$, '42501', null, 'Sin sesión no se consultan indicadores');
reset role;

select * from finish();
rollback;
