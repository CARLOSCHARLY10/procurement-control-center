-- =============================================================================
-- Fase 3 · Asignación de comprador, proveedores, cotizaciones,
--          órdenes de compra (OC) y adjuntos protegidos
-- Reglas:
--   * Solo la Jefatura asigna comprador a una solicitud aprobada (no al solicitante).
--   * Solo el comprador asignado registra cotizaciones y crea OC de esa solicitud.
--   * La OC recibe código OC-AAAA-NNNNNN al emitirse. Si el total comprometido
--     de la solicitud supera el monto aprobado, la OC requiere aprobación de la
--     Jefatura (que no puede ser el comprador ni el solicitante).
--   * Adjuntos en un bucket privado: subir y descargar solo con permiso sobre el
--     registro; nunca se borran (se retiran) y cada descarga queda auditada.
--   * El Administrador no ve información de compras (separación de funciones).
--   * Campos referencia_externa reservados para una futura integración autorizada
--     con SAP/Ariba: ningún usuario puede escribirlos.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Separación de funciones: quién ve información de compras de toda la empresa
-- -----------------------------------------------------------------------------
create or replace function app.ve_compras()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.tiene_rol('JEFATURA') or app.tiene_rol('AUDITOR'); $$;

-- El Administrador deja de ver solicitudes de compra
create or replace function app.puede_ver_solicitud(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.solicitudes s
    where s.id = p_id
      and (
        s.solicitante_id = (select auth.uid())
        or app.ve_compras()
        or (s.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
        or (s.estado <> 'BORRADOR' or s.ronda > 0) and (
             app.tiene_rol('APROBADOR', s.area_id)
             or exists (select 1 from public.aprobaciones a
                        where a.solicitud_id = s.id and a.aprobador_id = (select auth.uid()))
           )
      )
  );
$$;

-- Nuevo estado de solicitud: EN_GESTION (aprobada y con comprador asignado)
alter table public.solicitudes drop constraint solicitudes_estado_check;
alter table public.solicitudes add constraint solicitudes_estado_check
  check (estado in ('BORRADOR', 'EN_APROBACION', 'APROBADA', 'EN_GESTION', 'RECHAZADA', 'ANULADA'));
alter table public.solicitudes add column asignada_en timestamptz;
create index solicitudes_comprador_idx on public.solicitudes(comprador_id);

-- -----------------------------------------------------------------------------
-- Proveedores
-- -----------------------------------------------------------------------------
create table public.proveedores (
  id                   uuid primary key default gen_random_uuid(),
  tipo_identificacion  text not null default 'RUC' check (tipo_identificacion in ('RUC', 'CEDULA', 'PASAPORTE', 'EXTERIOR')),
  identificacion       text not null unique check (identificacion ~ '^[A-Za-z0-9-]{5,20}$'),
  razon_social         text not null check (length(trim(razon_social)) between 2 and 200),
  nombre_comercial     text check (nombre_comercial is null or length(nombre_comercial) <= 200),
  contacto             text check (contacto is null or length(contacto) <= 120),
  email                text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono             text check (telefono is null or length(telefono) <= 40),
  direccion            text check (direccion is null or length(direccion) <= 300),
  ciudad               text check (ciudad is null or length(ciudad) <= 80),
  observaciones        text check (observaciones is null or length(observaciones) <= 2000),
  activo               boolean not null default true,
  referencia_externa   text,  -- código de proveedor en SAP/Ariba (futuro, solo integración)
  creado_en            timestamptz not null default now(),
  creado_por           uuid default auth.uid(),
  actualizado_en       timestamptz not null default now(),
  actualizado_por      uuid default auth.uid(),
  check (tipo_identificacion <> 'RUC' or identificacion ~ '^[0-9]{13}$'),
  check (tipo_identificacion <> 'CEDULA' or identificacion ~ '^[0-9]{10}$')
);

-- -----------------------------------------------------------------------------
-- Cotizaciones (por solicitud y proveedor)
-- -----------------------------------------------------------------------------
create table public.cotizaciones (
  id                 uuid primary key default gen_random_uuid(),
  solicitud_id       uuid not null references public.solicitudes(id),
  proveedor_id       uuid not null references public.proveedores(id),
  numero_proveedor   text check (numero_proveedor is null or length(numero_proveedor) <= 60),
  fecha              date not null default ((now() at time zone 'America/Guayaquil')::date),
  validez_hasta      date,
  monto              numeric(14, 2) not null check (monto > 0),
  moneda             text not null default 'USD' check (moneda ~ '^[A-Z]{3}$'),
  plazo_entrega_dias integer check (plazo_entrega_dias is null or plazo_entrega_dias between 0 and 3650),
  condiciones_pago   text check (condiciones_pago is null or length(condiciones_pago) <= 200),
  observaciones      text check (observaciones is null or length(observaciones) <= 2000),
  seleccionada       boolean not null default false,  -- la marca el sistema al emitir una OC con ella
  activo             boolean not null default true,   -- false = descartada
  creado_en          timestamptz not null default now(),
  creado_por         uuid default auth.uid(),
  actualizado_en     timestamptz not null default now(),
  actualizado_por    uuid default auth.uid(),
  check (validez_hasta is null or validez_hasta >= fecha)
);
create index cotizaciones_solicitud_idx on public.cotizaciones(solicitud_id);

-- -----------------------------------------------------------------------------
-- Órdenes de compra
-- -----------------------------------------------------------------------------
create table public.ordenes_compra (
  id                  uuid primary key default gen_random_uuid(),
  codigo              text unique,                       -- se asigna al emitir
  solicitud_id        uuid not null references public.solicitudes(id),
  proveedor_id        uuid not null references public.proveedores(id),
  cotizacion_id       uuid references public.cotizaciones(id),
  comprador_id        uuid not null default auth.uid() references public.perfiles(id),
  estado              text not null default 'BORRADOR'
                      check (estado in ('BORRADOR', 'EN_APROBACION', 'EMITIDA', 'ANULADA')),
  moneda              text not null default 'USD' check (moneda ~ '^[A-Z]{3}$'),
  monto_total         numeric(14, 2) not null default 0,
  fecha_entrega       date,
  lugar_entrega       text check (lugar_entrega is null or length(lugar_entrega) <= 300),
  condiciones_pago    text check (condiciones_pago is null or length(condiciones_pago) <= 200),
  observaciones       text check (observaciones is null or length(observaciones) <= 2000),
  requiere_aprobacion boolean not null default false,
  emitida_en          timestamptz,
  anulada_en          timestamptz,
  referencia_externa  text,  -- n.º de OC en SAP/Ariba (futuro, solo integración)
  creado_en           timestamptz not null default now(),
  creado_por          uuid default auth.uid(),
  actualizado_en      timestamptz not null default now(),
  actualizado_por     uuid default auth.uid()
);
create index ordenes_compra_solicitud_idx on public.ordenes_compra(solicitud_id);
create index ordenes_compra_comprador_idx on public.ordenes_compra(comprador_id);
create index ordenes_compra_estado_idx on public.ordenes_compra(estado);

create table public.oc_lineas (
  id                  uuid primary key default gen_random_uuid(),
  oc_id               uuid not null references public.ordenes_compra(id),
  orden               integer not null default 1,
  solicitud_linea_id  uuid references public.solicitud_lineas(id),
  descripcion         text not null check (length(trim(descripcion)) between 2 and 500),
  cantidad            numeric(14, 3) not null check (cantidad > 0),
  unidad              text not null default 'UND' check (length(trim(unidad)) between 1 and 20),
  precio_unitario     numeric(14, 2) not null check (precio_unitario >= 0),
  subtotal            numeric(16, 2) generated always as (round(cantidad * precio_unitario, 2)) stored
);
create index oc_lineas_oc_idx on public.oc_lineas(oc_id);

-- Historial y notificaciones ya existen (Fase 2); se reutilizan con entidad 'OC'

-- -----------------------------------------------------------------------------
-- Adjuntos protegidos
-- -----------------------------------------------------------------------------
create table public.adjuntos (
  id              uuid primary key default gen_random_uuid(),
  entidad         text not null check (entidad in ('SOLICITUD', 'COTIZACION', 'OC')),
  registro_id     uuid not null,
  nombre_archivo  text not null check (length(nombre_archivo) between 1 and 200),
  tipo_mime       text not null,
  tamano_bytes    bigint not null check (tamano_bytes between 1 and 10485760),
  ruta            text not null unique,
  cargado         boolean not null default false,
  activo          boolean not null default true,
  subido_por      uuid not null default auth.uid() references public.perfiles(id),
  subido_en       timestamptz not null default now(),
  retirado_por    uuid references public.perfiles(id),
  retirado_en     timestamptz
);
create index adjuntos_registro_idx on public.adjuntos(entidad, registro_id);

-- Tipos de archivo permitidos
create or replace function app.mime_permitido(p_mime text)
returns boolean language sql immutable set search_path = ''
as $$
  select p_mime = any (array[
    'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
    'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/csv'
  ]);
$$;

-- Bucket privado (10 MB por archivo y solo los tipos permitidos)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('adjuntos', 'adjuntos', false, 10485760, array[
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- =============================================================================
-- Triggers
-- =============================================================================
create trigger sellar before update on public.proveedores    for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.cotizaciones   for each row execute function app.sellar_actualizacion();
create trigger sellar before update on public.ordenes_compra for each row execute function app.sellar_actualizacion();
create trigger proteger_creacion before update on public.proveedores    for each row execute function app.proteger_creacion();
create trigger proteger_creacion before update on public.cotizaciones   for each row execute function app.proteger_creacion();
create trigger proteger_creacion before update on public.ordenes_compra for each row execute function app.proteger_creacion();

create trigger auditar after insert or update or delete on public.proveedores    for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.cotizaciones   for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.ordenes_compra for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.oc_lineas      for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.adjuntos       for each row execute function app.registrar_auditoria();

create trigger sin_borrado before delete on public.proveedores    for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.cotizaciones   for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.ordenes_compra for each row execute function app.prohibir_borrado();
create trigger sin_borrado before delete on public.adjuntos       for each row execute function app.prohibir_borrado();

-- Cotización: proveedor activo y solicitud en gestión del comprador
create or replace function app.validar_cotizacion()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.solicitud_id := old.solicitud_id;
  end if;
  if (tg_op = 'INSERT' or new.proveedor_id is distinct from old.proveedor_id)
     and not exists (select 1 from public.proveedores p where p.id = new.proveedor_id and p.activo) then
    raise exception 'El proveedor no existe o está inactivo';
  end if;
  return new;
end;
$$;
create trigger validar before insert or update on public.cotizaciones
  for each row execute function app.validar_cotizacion();

-- OC: proveedor activo; la cotización debe ser de la misma solicitud y proveedor
create or replace function app.validar_oc()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.solicitud_id := old.solicitud_id;
    new.comprador_id := old.comprador_id;
  end if;
  if (tg_op = 'INSERT' or new.proveedor_id is distinct from old.proveedor_id)
     and not exists (select 1 from public.proveedores p where p.id = new.proveedor_id and p.activo) then
    raise exception 'El proveedor no existe o está inactivo';
  end if;
  if new.cotizacion_id is not null and not exists (
       select 1 from public.cotizaciones c
       where c.id = new.cotizacion_id and c.solicitud_id = new.solicitud_id
         and c.proveedor_id = new.proveedor_id and c.activo) then
    raise exception 'La cotización no corresponde a esta solicitud y proveedor';
  end if;
  return new;
end;
$$;
create trigger validar before insert or update on public.ordenes_compra
  for each row execute function app.validar_oc();

-- Monto total de la OC = suma de sus líneas
create or replace function app.recalcular_oc()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.oc_id, old.oc_id);
begin
  update public.ordenes_compra o
     set monto_total = coalesce((select sum(l.subtotal) from public.oc_lineas l where l.oc_id = v_id), 0)
   where o.id = v_id;
  return null;
end;
$$;
create trigger recalcular after insert or update or delete on public.oc_lineas
  for each row execute function app.recalcular_oc();

-- =============================================================================
-- Funciones de permiso
-- =============================================================================
create or replace function app.es_comprador_de(p_solicitud uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.tiene_rol('COMPRADOR') and exists (
    select 1 from public.solicitudes s
    where s.id = p_solicitud and s.comprador_id = (select auth.uid()) and s.estado = 'EN_GESTION');
$$;

create or replace function app.puede_ver_proveedores()
returns boolean language sql stable security definer set search_path = ''
as $$ select app.ve_compras() or app.tiene_rol('COMPRADOR'); $$;

create or replace function app.puede_ver_cotizacion(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.cotizaciones c join public.solicitudes s on s.id = c.solicitud_id
    where c.id = p_id
      and (app.ve_compras() or (s.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))));
$$;

create or replace function app.puede_ver_oc(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.ordenes_compra o join public.solicitudes s on s.id = o.solicitud_id
    where o.id = p_id
      and (app.ve_compras()
           or (o.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
           or (o.estado = 'EMITIDA' and s.solicitante_id = (select auth.uid()))));
$$;

create or replace function app.puede_ver_registro(p_entidad text, p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case p_entidad
    when 'SOLICITUD'  then app.puede_ver_solicitud(p_id)
    when 'COTIZACION' then app.puede_ver_cotizacion(p_id)
    when 'OC'         then app.puede_ver_oc(p_id)
    else false end;
$$;

-- ¿Puede adjuntar o retirar archivos en este registro ahora?
create or replace function app.puede_adjuntar(p_entidad text, p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and case p_entidad
    when 'SOLICITUD' then exists (
      select 1 from public.solicitudes s where s.id = p_id
        and ((s.solicitante_id = (select auth.uid()) and s.estado = 'BORRADOR') or app.es_comprador_de(s.id)))
    when 'COTIZACION' then exists (
      select 1 from public.cotizaciones c where c.id = p_id and c.activo and app.es_comprador_de(c.solicitud_id))
    when 'OC' then exists (
      select 1 from public.ordenes_compra o where o.id = p_id and o.estado <> 'ANULADA'
        and o.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
    else false end;
$$;

-- Usadas por las políticas del bucket
create or replace function app.puede_subir_objeto(p_ruta text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.adjuntos a
    where a.ruta = p_ruta and a.subido_por = (select auth.uid()) and not a.cargado and a.activo
      and a.subido_en > now() - interval '1 hour'
      and app.puede_adjuntar(a.entidad, a.registro_id));
$$;

create or replace function app.puede_descargar_objeto(p_ruta text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.adjuntos a
    where a.ruta = p_ruta and a.activo and a.cargado
      and app.puede_ver_registro(a.entidad, a.registro_id));
$$;

create or replace function app.registrar_estado_oc(p_id uuid, p_antes text, p_despues text, p_accion text, p_comentario text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.historial_estados (entidad, registro_id, estado_anterior, estado_nuevo, accion, usuario_id, comentario)
  values ('OC', p_id, p_antes, p_despues, p_accion, auth.uid(), p_comentario);
$$;

create or replace function app.notificar_jefatura(p_tipo text, p_titulo text, p_mensaje text, p_enlace text, p_excluir uuid[])
returns void language sql security definer set search_path = ''
as $$
  select app.notificar(j.id, p_tipo, p_titulo, p_mensaje, p_enlace)
  from (select distinct ur.usuario_id as id from public.usuario_roles ur join public.perfiles p on p.id = ur.usuario_id
        where ur.rol = 'JEFATURA' and ur.activo and p.activo
          and ur.vigente_desde <= current_date and (ur.vigente_hasta is null or ur.vigente_hasta >= current_date)
          and not (ur.usuario_id = any (coalesce(p_excluir, '{}')))) j;
$$;

-- =============================================================================
-- Acciones (API)
-- =============================================================================

-- Compradores activos (para que la Jefatura asigne)
create or replace function public.compradores_disponibles()
returns table (id uuid, nombre_completo text)
language sql stable security definer set search_path = ''
as $$
  select distinct p.id, p.nombre_completo
  from public.perfiles p join public.usuario_roles ur on ur.usuario_id = p.id
  where app.tiene_rol('JEFATURA') and p.activo and ur.activo and ur.rol = 'COMPRADOR'
    and ur.vigente_desde <= current_date and (ur.vigente_hasta is null or ur.vigente_hasta >= current_date)
  order by p.nombre_completo;
$$;

-- Asignar (o reasignar) comprador
create or replace function public.solicitud_asignar(p_id uuid, p_comprador uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
begin
  if not app.tiene_rol('JEFATURA') then
    raise exception 'Solo la Jefatura de Compras asigna compradores' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.solicitudes where id = p_id for update;
  if not found or s.estado not in ('APROBADA', 'EN_GESTION') then
    raise exception 'Solo se asignan solicitudes aprobadas';
  end if;
  if not exists (select 1 from public.compradores_disponibles() c where c.id = p_comprador) then
    raise exception 'El usuario elegido no es un comprador activo';
  end if;
  if p_comprador = s.solicitante_id then
    raise exception 'El comprador no puede ser quien pidió la compra';
  end if;
  if s.comprador_id = p_comprador then
    return;
  end if;
  if exists (select 1 from public.ordenes_compra o where o.solicitud_id = s.id and o.estado in ('BORRADOR', 'EN_APROBACION')) then
    raise exception 'Hay órdenes de compra en curso: anúlelas o emítalas antes de reasignar';
  end if;

  update public.solicitudes set comprador_id = p_comprador, estado = 'EN_GESTION', asignada_en = now() where id = s.id;
  perform app.registrar_estado(s.id, s.estado, 'EN_GESTION',
    case when s.comprador_id is null then 'ASIGNAR' else 'REASIGNAR' end,
    (select nombre_completo from public.perfiles where id = p_comprador));
  perform app.notificar(p_comprador, 'SOLICITUD_ASIGNADA', 'Solicitud asignada: ' || s.codigo, s.titulo, '/solicitudes/' || s.id);
  perform app.notificar(s.solicitante_id, 'SOLICITUD_EN_GESTION', 'Su solicitud está en gestión de compra: ' || s.codigo,
    'Comprador: ' || (select nombre_completo from public.perfiles where id = p_comprador), '/solicitudes/' || s.id);
end;
$$;

-- Emitir OC (o enviarla a aprobación si excede el monto aprobado)
create or replace function public.oc_emitir(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  s public.solicitudes;
  v_comprometido numeric;
  v_estado text;
begin
  select * into o from public.ordenes_compra where id = p_id for update;
  if not found or o.comprador_id <> auth.uid() or not app.tiene_rol('COMPRADOR') or not app.usuario_activo() then
    raise exception 'No tiene permiso para emitir esta orden de compra' using errcode = 'insufficient_privilege';
  end if;
  if o.estado <> 'BORRADOR' then
    raise exception 'Solo se emiten órdenes en borrador';
  end if;
  select * into s from public.solicitudes where id = o.solicitud_id for update;
  if s.estado <> 'EN_GESTION' or s.comprador_id <> auth.uid() then
    raise exception 'La solicitud ya no está asignada a usted' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.oc_lineas where oc_id = o.id) or o.monto_total <= 0 then
    raise exception 'La orden de compra no tiene líneas con monto';
  end if;
  if not exists (select 1 from public.proveedores p where p.id = o.proveedor_id and p.activo) then
    raise exception 'El proveedor está inactivo';
  end if;

  select coalesce(sum(x.monto_total), 0) into v_comprometido
    from public.ordenes_compra x
   where x.solicitud_id = s.id and x.id <> o.id and x.estado in ('EMITIDA', 'EN_APROBACION');
  v_estado := case when v_comprometido + o.monto_total > s.monto_estimado then 'EN_APROBACION' else 'EMITIDA' end;

  update public.ordenes_compra
     set codigo = coalesce(codigo, app.siguiente_codigo('OC')),
         estado = v_estado,
         requiere_aprobacion = (v_estado = 'EN_APROBACION'),
         emitida_en = case when v_estado = 'EMITIDA' then now() end
   where id = o.id
   returning * into o;
  if o.cotizacion_id is not null then
    update public.cotizaciones set seleccionada = true where id = o.cotizacion_id;
  end if;

  if v_estado = 'EN_APROBACION' then
    perform app.registrar_estado_oc(o.id, 'BORRADOR', v_estado, 'ENVIAR_APROBACION',
      'Supera el monto aprobado: ' || to_char(v_comprometido + o.monto_total, 'FM999G999G990D00') || ' > ' || to_char(s.monto_estimado, 'FM999G999G990D00'));
    perform app.notificar_jefatura('OC_APROBACION_PENDIENTE', 'OC por aprobar (excede lo aprobado): ' || o.codigo,
      s.codigo || ' · ' || o.moneda || ' ' || to_char(o.monto_total, 'FM999G999G990D00'), '/ordenes/' || o.id,
      array[o.comprador_id, s.solicitante_id]);
  else
    perform app.registrar_estado_oc(o.id, 'BORRADOR', v_estado, 'EMITIR', null);
    perform app.notificar(s.solicitante_id, 'OC_EMITIDA', 'Orden de compra emitida: ' || o.codigo,
      'Para su solicitud ' || s.codigo, '/ordenes/' || o.id);
  end if;
  return v_estado;
end;
$$;

-- Decisión de la Jefatura sobre una OC que excede lo aprobado
create or replace function public.oc_decidir(p_id uuid, p_decision text, p_comentario text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  s public.solicitudes;
  v_coment text := nullif(trim(p_comentario), '');
  v_estado text;
begin
  if p_decision not in ('APROBAR', 'DEVOLVER') then
    raise exception 'Decisión no válida';
  end if;
  if p_decision = 'DEVOLVER' and v_coment is null then
    raise exception 'Indique el motivo';
  end if;
  select * into o from public.ordenes_compra where id = p_id for update;
  if not found or o.estado <> 'EN_APROBACION' then
    raise exception 'La orden de compra no está pendiente de aprobación';
  end if;
  select * into s from public.solicitudes where id = o.solicitud_id;
  if not app.tiene_rol('JEFATURA') or auth.uid() in (o.comprador_id, s.solicitante_id) then
    raise exception 'No tiene permiso para decidir esta orden de compra' using errcode = 'insufficient_privilege';
  end if;

  v_estado := case p_decision when 'APROBAR' then 'EMITIDA' else 'BORRADOR' end;
  update public.ordenes_compra
     set estado = v_estado, emitida_en = case when v_estado = 'EMITIDA' then now() end
   where id = o.id;
  perform app.registrar_estado_oc(o.id, 'EN_APROBACION', v_estado, p_decision, v_coment);
  perform app.notificar(o.comprador_id, 'OC_' || v_estado,
    case v_estado when 'EMITIDA' then 'OC aprobada y emitida: ' else 'OC devuelta para corregir: ' end || o.codigo,
    coalesce(v_coment, s.codigo), '/ordenes/' || o.id);
  if v_estado = 'EMITIDA' then
    perform app.notificar(s.solicitante_id, 'OC_EMITIDA', 'Orden de compra emitida: ' || o.codigo,
      'Para su solicitud ' || s.codigo, '/ordenes/' || o.id);
  end if;
  return v_estado;
end;
$$;

-- Anular OC (comprador antes de emitirla; Jefatura en cualquier estado)
create or replace function public.oc_anular(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  v_motivo text := nullif(trim(p_motivo), '');
begin
  if v_motivo is null then
    raise exception 'Indique el motivo de la anulación';
  end if;
  select * into o from public.ordenes_compra where id = p_id for update;
  if not found or not app.usuario_activo() or not (
       (o.comprador_id = auth.uid() and app.tiene_rol('COMPRADOR') and o.estado in ('BORRADOR', 'EN_APROBACION'))
       or (app.tiene_rol('JEFATURA') and o.estado <> 'ANULADA')) then
    raise exception 'No tiene permiso para anular esta orden de compra en su estado actual' using errcode = 'insufficient_privilege';
  end if;
  update public.ordenes_compra set estado = 'ANULADA', anulada_en = now() where id = o.id;
  perform app.registrar_estado_oc(o.id, o.estado, 'ANULADA', 'ANULAR', v_motivo);
  if o.comprador_id <> auth.uid() then
    perform app.notificar(o.comprador_id, 'OC_ANULADA', 'OC anulada: ' || coalesce(o.codigo, 'borrador'), v_motivo, '/ordenes/' || o.id);
  end if;
end;
$$;

-- OC que la Jefatura puede decidir ahora
create or replace function public.mis_oc_por_aprobar()
returns table (oc_id uuid)
language sql stable security definer set search_path = ''
as $$
  select o.id from public.ordenes_compra o join public.solicitudes s on s.id = o.solicitud_id
  where o.estado = 'EN_APROBACION' and app.tiene_rol('JEFATURA')
    and auth.uid() <> o.comprador_id and auth.uid() <> s.solicitante_id;
$$;

-- Adjuntos: reservar la ruta antes de subir el archivo
create or replace function public.adjunto_preparar(p_entidad text, p_registro uuid, p_nombre text, p_mime text, p_tamano bigint)
returns table (id uuid, ruta text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_nombre text := left(regexp_replace(trim(p_nombre), '[\/\\\x00-\x1f]', '_', 'g'), 200);
  v_ruta text;
begin
  if not app.puede_adjuntar(p_entidad, p_registro) then
    raise exception 'No tiene permiso para adjuntar archivos aquí' using errcode = 'insufficient_privilege';
  end if;
  if not app.mime_permitido(p_mime) then
    raise exception 'Tipo de archivo no permitido. Use PDF, imagen, Word, Excel o texto';
  end if;
  if p_tamano is null or p_tamano < 1 or p_tamano > 10485760 then
    raise exception 'El archivo debe pesar como máximo 10 MB';
  end if;
  if coalesce(v_nombre, '') = '' then
    raise exception 'Nombre de archivo no válido';
  end if;
  v_ruta := lower(p_entidad) || '/' || p_registro || '/' || v_id;
  insert into public.adjuntos (id, entidad, registro_id, nombre_archivo, tipo_mime, tamano_bytes, ruta)
  values (v_id, p_entidad, p_registro, v_nombre, p_mime, p_tamano, v_ruta);
  return query select v_id, v_ruta;
end;
$$;

-- Adjuntos: confirmar que el archivo quedó guardado
create or replace function public.adjunto_confirmar(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a public.adjuntos;
begin
  select * into a from public.adjuntos where id = p_id for update;
  if not found or a.subido_por <> auth.uid() or a.cargado then
    raise exception 'Adjunto no válido' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'adjuntos' and o.name = a.ruta) then
    raise exception 'El archivo no se recibió; intente nuevamente';
  end if;
  update public.adjuntos set cargado = true where id = a.id;
end;
$$;

-- Adjuntos: retirar (no se borra; queda en auditoría)
create or replace function public.adjunto_retirar(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a public.adjuntos;
begin
  select * into a from public.adjuntos where id = p_id for update;
  if not found or not a.activo or a.subido_por <> auth.uid() or not app.puede_adjuntar(a.entidad, a.registro_id) then
    raise exception 'No tiene permiso para retirar este archivo' using errcode = 'insufficient_privilege';
  end if;
  update public.adjuntos set activo = false, retirado_por = auth.uid(), retirado_en = now() where id = a.id;
end;
$$;

-- Anular solicitud: la Jefatura también puede anular en gestión si no hay OC vigentes
create or replace function public.solicitud_anular(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
  v_motivo text := nullif(trim(p_motivo), '');
begin
  if v_motivo is null then
    raise exception 'Indique el motivo de la anulación';
  end if;
  select * into s from public.solicitudes where id = p_id for update;
  if not found or not app.usuario_activo() then
    raise exception 'No tiene permiso para anular esta solicitud' using errcode = 'insufficient_privilege';
  end if;
  if not (
       (s.solicitante_id = auth.uid() and s.estado in ('BORRADOR', 'EN_APROBACION'))
       or (app.tiene_rol('JEFATURA') and s.estado in ('BORRADOR', 'EN_APROBACION', 'APROBADA', 'EN_GESTION'))
     ) then
    raise exception 'No tiene permiso para anular esta solicitud en su estado actual' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.ordenes_compra o where o.solicitud_id = s.id and o.estado <> 'ANULADA') then
    raise exception 'La solicitud tiene órdenes de compra vigentes; anúlelas primero';
  end if;

  update public.aprobaciones set decision = 'OMITIDA'
   where solicitud_id = s.id and decision = 'PENDIENTE';
  update public.solicitudes set estado = 'ANULADA', cerrada_en = now(), nivel_actual = null where id = s.id;
  perform app.registrar_estado(s.id, s.estado, 'ANULADA', 'ANULAR', v_motivo);
  if s.solicitante_id <> auth.uid() then
    perform app.notificar(s.solicitante_id, 'SOLICITUD_ANULADA', 'Solicitud anulada: ' || coalesce(s.codigo, s.titulo), v_motivo, '/solicitudes/' || s.id);
  end if;
end;
$$;

revoke all on function public.compradores_disponibles() from public, anon;
revoke all on function public.solicitud_asignar(uuid, uuid) from public, anon;
revoke all on function public.oc_emitir(uuid) from public, anon;
revoke all on function public.oc_decidir(uuid, text, text) from public, anon;
revoke all on function public.oc_anular(uuid, text) from public, anon;
revoke all on function public.mis_oc_por_aprobar() from public, anon;
revoke all on function public.adjunto_preparar(text, uuid, text, text, bigint) from public, anon;
revoke all on function public.adjunto_confirmar(uuid) from public, anon;
revoke all on function public.adjunto_retirar(uuid) from public, anon;
revoke all on function public.solicitud_anular(uuid, text) from public, anon;
grant execute on function public.compradores_disponibles() to authenticated;
grant execute on function public.solicitud_asignar(uuid, uuid) to authenticated;
grant execute on function public.oc_emitir(uuid) to authenticated;
grant execute on function public.oc_decidir(uuid, text, text) to authenticated;
grant execute on function public.oc_anular(uuid, text) to authenticated;
grant execute on function public.mis_oc_por_aprobar() to authenticated;
grant execute on function public.adjunto_preparar(text, uuid, text, text, bigint) to authenticated;
grant execute on function public.adjunto_confirmar(uuid) to authenticated;
grant execute on function public.adjunto_retirar(uuid) to authenticated;
grant execute on function public.solicitud_anular(uuid, text) to authenticated;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;

-- =============================================================================
-- Permisos y RLS
-- =============================================================================
revoke all on public.proveedores, public.cotizaciones, public.ordenes_compra, public.oc_lineas, public.adjuntos
  from anon, authenticated;

grant select on public.proveedores to authenticated;
grant insert (id, tipo_identificacion, identificacion, razon_social, nombre_comercial, contacto, email, telefono, direccion, ciudad, observaciones)
  on public.proveedores to authenticated;
grant update (tipo_identificacion, identificacion, razon_social, nombre_comercial, contacto, email, telefono, direccion, ciudad, observaciones, activo)
  on public.proveedores to authenticated;

grant select on public.cotizaciones to authenticated;
grant insert (id, solicitud_id, proveedor_id, numero_proveedor, fecha, validez_hasta, monto, plazo_entrega_dias, condiciones_pago, observaciones)
  on public.cotizaciones to authenticated;
grant update (proveedor_id, numero_proveedor, fecha, validez_hasta, monto, plazo_entrega_dias, condiciones_pago, observaciones, activo)
  on public.cotizaciones to authenticated;

grant select on public.ordenes_compra to authenticated;
grant insert (id, solicitud_id, proveedor_id, cotizacion_id, fecha_entrega, lugar_entrega, condiciones_pago, observaciones)
  on public.ordenes_compra to authenticated;
grant update (proveedor_id, cotizacion_id, fecha_entrega, lugar_entrega, condiciones_pago, observaciones)
  on public.ordenes_compra to authenticated;

grant select, delete on public.oc_lineas to authenticated;
grant insert (id, oc_id, orden, solicitud_linea_id, descripcion, cantidad, unidad, precio_unitario) on public.oc_lineas to authenticated;
grant update (orden, descripcion, cantidad, unidad, precio_unitario) on public.oc_lineas to authenticated;

grant select on public.adjuntos to authenticated;  -- altas y cambios solo por funciones

alter table public.proveedores    enable row level security;
alter table public.cotizaciones   enable row level security;
alter table public.ordenes_compra enable row level security;
alter table public.oc_lineas      enable row level security;
alter table public.adjuntos       enable row level security;

-- proveedores: compradores, Jefatura y Auditor consultan; compradores y Jefatura registran
create policy proveedores_lectura on public.proveedores
  for select to authenticated using (app.puede_ver_proveedores());
create policy proveedores_alta on public.proveedores
  for insert to authenticated with check (app.tiene_rol('COMPRADOR') or app.tiene_rol('JEFATURA'));
create policy proveedores_cambio on public.proveedores
  for update to authenticated
  using (app.tiene_rol('COMPRADOR') or app.tiene_rol('JEFATURA'))
  with check (app.tiene_rol('COMPRADOR') or app.tiene_rol('JEFATURA'));

-- cotizaciones: visibles para el comprador asignado y Jefatura/Auditor; las registra el comprador asignado
create policy cotizaciones_lectura on public.cotizaciones
  for select to authenticated using (
    (app.usuario_activo() and (app.ve_compras() or (app.tiene_rol('COMPRADOR') and exists (
      select 1 from public.solicitudes s where s.id = solicitud_id and s.comprador_id = (select auth.uid()))))));
create policy cotizaciones_alta on public.cotizaciones
  for insert to authenticated with check (app.es_comprador_de(solicitud_id) and not seleccionada and activo);
create policy cotizaciones_cambio on public.cotizaciones
  for update to authenticated
  using (app.es_comprador_de(solicitud_id) and not seleccionada)
  with check (app.es_comprador_de(solicitud_id));

-- órdenes de compra
create policy oc_lectura on public.ordenes_compra
  for select to authenticated using (
    (comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
    or app.puede_ver_oc(id));
create policy oc_alta on public.ordenes_compra
  for insert to authenticated
  with check (comprador_id = (select auth.uid()) and estado = 'BORRADOR' and codigo is null
              and app.es_comprador_de(solicitud_id));
create policy oc_cambio_borrador on public.ordenes_compra
  for update to authenticated
  using (comprador_id = (select auth.uid()) and estado = 'BORRADOR' and app.es_comprador_de(solicitud_id))
  with check (comprador_id = (select auth.uid()) and estado = 'BORRADOR');

create policy oc_lineas_lectura on public.oc_lineas
  for select to authenticated using (app.puede_ver_oc(oc_id));
create policy oc_lineas_escritura on public.oc_lineas
  for all to authenticated
  using (exists (select 1 from public.ordenes_compra o where o.id = oc_id and o.estado = 'BORRADOR'
                 and o.comprador_id = (select auth.uid()) and app.es_comprador_de(o.solicitud_id)))
  with check (exists (select 1 from public.ordenes_compra o where o.id = oc_id and o.estado = 'BORRADOR'
                 and o.comprador_id = (select auth.uid()) and app.es_comprador_de(o.solicitud_id))
              and (solicitud_linea_id is null or exists (
                 select 1 from public.solicitud_lineas l join public.ordenes_compra o on o.solicitud_id = l.solicitud_id
                 where l.id = solicitud_linea_id and o.id = oc_id)));

-- adjuntos: se ven con su registro
create policy adjuntos_lectura on public.adjuntos
  for select to authenticated using (cargado and app.puede_ver_registro(entidad, registro_id));

-- historial de OC
create policy historial_lectura_oc on public.historial_estados
  for select to authenticated using (entidad = 'OC' and app.puede_ver_oc(registro_id));

-- -----------------------------------------------------------------------------
-- Bucket privado de adjuntos: sin acceso anónimo, sin cambios ni borrados
-- -----------------------------------------------------------------------------
create policy adjuntos_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'adjuntos' and app.puede_subir_objeto(name));
create policy adjuntos_descargar on storage.objects
  for select to authenticated
  using (bucket_id = 'adjuntos' and app.puede_descargar_objeto(name));
