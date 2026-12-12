-- =============================================================================
-- Fase 6 · Comparador de cotizaciones, adjudicación y ahorros
-- Reglas:
--   * Cuadro comparativo por solicitud con criterios y pesos configurables
--     (Precio y Plazo se calculan solos; los demás los puntúa el comprador 0-10).
--   * La puntuación NO decide sola: el área solicitante (solicitante o Aprobador
--     del área) hace la validación técnica de cada oferta, y el comprador adjudica
--     con justificación solo ofertas que "Cumplen".
--   * El área ve las especificaciones de las ofertas, NO sus precios.
--   * Ahorro por OC emitida: negociado, frente al presupuesto, frente al precio
--     histórico y realizado (según lo recibido). Una sola ficha por OC y la suma
--     de presupuestos no puede superar lo aprobado en la solicitud (sin doble conteo).
--   * La Jefatura valida el ahorro; nunca el mismo comprador que lo registró.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Cotizaciones: datos para comparar, validación técnica y adjudicación
-- -----------------------------------------------------------------------------
alter table public.cotizaciones
  add column precio_inicial            numeric(14, 2) check (precio_inicial is null or precio_inicial > 0),
  add column garantia                  text check (garantia is null or length(garantia) <= 300),
  add column especificaciones          text check (especificaciones is null or length(especificaciones) <= 2000),
  add column exclusiones               text check (exclusiones is null or length(exclusiones) <= 1000),
  add column validacion_tecnica        text not null default 'PENDIENTE'
                                       check (validacion_tecnica in ('PENDIENTE', 'CUMPLE', 'NO_CUMPLE')),
  add column validacion_comentario     text check (validacion_comentario is null or length(validacion_comentario) <= 1000),
  add column validada_por              uuid references public.perfiles(id),
  add column validada_en               timestamptz,
  add column adjudicada                boolean not null default false,
  add column adjudicada_por            uuid references public.perfiles(id),
  add column adjudicada_en             timestamptz,
  add column justificacion_adjudicacion text check (justificacion_adjudicacion is null or length(justificacion_adjudicacion) <= 2000),
  add column puntaje_adjudicacion      numeric(5, 2),
  add column posicion_adjudicacion     integer;

grant insert (precio_inicial, garantia, especificaciones, exclusiones) on public.cotizaciones to authenticated;
grant update (precio_inicial, garantia, especificaciones, exclusiones) on public.cotizaciones to authenticated;

-- Una oferta adjudicada no se cambia; si cambia lo técnico, vuelve a validación
create or replace function app.proteger_cotizacion()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.adjudicada and new.adjudicada and (
       new.monto is distinct from old.monto or new.precio_inicial is distinct from old.precio_inicial
       or new.proveedor_id is distinct from old.proveedor_id or new.activo is distinct from old.activo
       or new.plazo_entrega_dias is distinct from old.plazo_entrega_dias
       or new.garantia is distinct from old.garantia or new.especificaciones is distinct from old.especificaciones
       or new.exclusiones is distinct from old.exclusiones or new.condiciones_pago is distinct from old.condiciones_pago) then
    raise exception 'La cotización está adjudicada: retire la adjudicación antes de modificarla';
  end if;
  if new.validacion_tecnica <> 'PENDIENTE' and new.validada_en is not distinct from old.validada_en and (
       new.proveedor_id is distinct from old.proveedor_id or new.especificaciones is distinct from old.especificaciones
       or new.garantia is distinct from old.garantia or new.exclusiones is distinct from old.exclusiones
       or new.plazo_entrega_dias is distinct from old.plazo_entrega_dias) then
    new.validacion_tecnica := 'PENDIENTE';
    new.validacion_comentario := null;
    new.validada_por := null;
    new.validada_en := null;
  end if;
  return new;
end;
$$;
create trigger proteger before update on public.cotizaciones
  for each row execute function app.proteger_cotizacion();

-- -----------------------------------------------------------------------------
-- Criterios de evaluación (catálogo que mantiene la Jefatura)
-- -----------------------------------------------------------------------------
create table public.criterios_evaluacion (
  id             uuid primary key default gen_random_uuid(),
  nombre         text not null unique check (length(trim(nombre)) between 2 and 80),
  descripcion    text check (descripcion is null or length(descripcion) <= 300),
  tipo           text not null default 'MANUAL' check (tipo in ('PRECIO', 'PLAZO', 'MANUAL')),
  peso_defecto   integer not null default 0 check (peso_defecto between 0 and 100),
  orden          integer not null default 10,
  activo         boolean not null default true,
  creado_en      timestamptz not null default now(),
  creado_por     uuid default auth.uid(),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid default auth.uid()
);
-- Solo un criterio automático de cada tipo
create unique index criterios_tipo_auto_idx on public.criterios_evaluacion(tipo) where tipo <> 'MANUAL';

insert into public.criterios_evaluacion (nombre, descripcion, tipo, peso_defecto, orden) values
  ('Precio', 'Se calcula solo: la oferta más baja obtiene 10.', 'PRECIO', 50, 1),
  ('Plazo de entrega', 'Se calcula solo: la entrega más rápida obtiene 10.', 'PLAZO', 20, 2),
  ('Garantía', 'Cobertura y duración de la garantía.', 'MANUAL', 10, 3),
  ('Condiciones de pago', 'Crédito, anticipos y forma de pago.', 'MANUAL', 10, 4),
  ('Servicio y respaldo', 'Soporte, servicio técnico y experiencia del proveedor.', 'MANUAL', 10, 5);

create trigger sellar before update on public.criterios_evaluacion for each row execute function app.sellar_actualizacion();
create trigger proteger_creacion before update on public.criterios_evaluacion for each row execute function app.proteger_creacion();
create trigger auditar after insert or update or delete on public.criterios_evaluacion for each row execute function app.registrar_auditoria();
create trigger sin_borrado before delete on public.criterios_evaluacion for each row execute function app.prohibir_borrado();

-- Pesos usados en una solicitud (si no hay, se usan los pesos por defecto)
create table public.solicitud_criterios (
  solicitud_id uuid not null references public.solicitudes(id),
  criterio_id  uuid not null references public.criterios_evaluacion(id),
  peso         integer not null check (peso between 0 and 100),
  primary key (solicitud_id, criterio_id)
);

-- Puntajes manuales (0 a 10) por oferta y criterio
create table public.cotizacion_puntajes (
  cotizacion_id uuid not null references public.cotizaciones(id),
  criterio_id   uuid not null references public.criterios_evaluacion(id),
  puntaje       numeric(4, 1) not null check (puntaje between 0 and 10),
  comentario    text check (comentario is null or length(comentario) <= 300),
  primary key (cotizacion_id, criterio_id)
);

create trigger auditar after insert or update or delete on public.solicitud_criterios for each row execute function app.registrar_auditoria();
create trigger auditar after insert or update or delete on public.cotizacion_puntajes for each row execute function app.registrar_auditoria();

-- -----------------------------------------------------------------------------
-- Ahorros (una ficha por OC emitida)
-- -----------------------------------------------------------------------------
create table public.ahorros (
  id                    uuid primary key default gen_random_uuid(),
  oc_id                 uuid not null unique references public.ordenes_compra(id),
  solicitud_id          uuid not null references public.solicitudes(id),
  comprador_id          uuid not null references public.perfiles(id),
  presupuesto           numeric(14, 2) not null check (presupuesto >= 0),
  precio_inicial        numeric(14, 2) not null check (precio_inicial > 0),
  precio_final          numeric(14, 2) not null check (precio_final > 0),
  precio_historico      numeric(14, 2) check (precio_historico is null or precio_historico > 0),
  precio_referencia     numeric(14, 2) check (precio_referencia is null or precio_referencia > 0),
  mejor_oferta          numeric(14, 2),
  ahorro_negociado      numeric(14, 2) generated always as (precio_inicial - precio_final) stored,
  ahorro_presupuesto    numeric(14, 2) generated always as (presupuesto - precio_final) stored,
  ahorro_historico      numeric(14, 2) generated always as (precio_historico - precio_final) stored,
  justificacion         text not null check (length(trim(justificacion)) between 10 and 2000),
  estado                text not null default 'REGISTRADO' check (estado in ('REGISTRADO', 'VALIDADO', 'RECHAZADO')),
  comentario_validacion text check (comentario_validacion is null or length(comentario_validacion) <= 1000),
  validado_por          uuid references public.perfiles(id),
  validado_en           timestamptz,
  creado_en             timestamptz not null default now(),
  actualizado_en        timestamptz not null default now()
);
create index ahorros_solicitud_idx on public.ahorros(solicitud_id);
create index ahorros_comprador_idx on public.ahorros(comprador_id);

create trigger auditar after insert or update or delete on public.ahorros for each row execute function app.registrar_auditoria();
create trigger sin_borrado before delete on public.ahorros for each row execute function app.prohibir_borrado();

-- Evidencia del ahorro como adjunto protegido
alter table public.adjuntos drop constraint adjuntos_entidad_check;
alter table public.adjuntos add constraint adjuntos_entidad_check
  check (entidad in ('SOLICITUD', 'COTIZACION', 'OC', 'RECEPCION', 'AHORRO'));

-- =============================================================================
-- Funciones de permiso
-- =============================================================================

-- ¿Ve la información de compra de esta solicitud? (Jefatura, Auditor o su comprador)
create or replace function app.ve_compra_de(p_solicitud uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.solicitudes s where s.id = p_solicitud
      and (app.ve_compras() or (s.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))));
$$;

-- ¿Hace la validación técnica? (el área que pidió: solicitante o Aprobador del área)
create or replace function app.valida_tecnica(p_solicitud uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.solicitudes s where s.id = p_solicitud and s.estado = 'EN_GESTION'
      and s.comprador_id is distinct from (select auth.uid())
      and (s.solicitante_id = (select auth.uid()) or app.tiene_rol('APROBADOR', s.area_id)));
$$;

create or replace function app.puede_ver_ahorro(p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select app.usuario_activo() and exists (
    select 1 from public.ahorros a where a.id = p_id
      and (app.ve_compras() or (a.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))));
$$;

create or replace function app.puede_ver_registro(p_entidad text, p_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case p_entidad
    when 'SOLICITUD'  then app.puede_ver_solicitud(p_id)
    when 'COTIZACION' then app.puede_ver_cotizacion(p_id)
    when 'OC'         then app.puede_ver_oc(p_id)
    when 'RECEPCION'  then app.puede_ver_recepcion(p_id)
    when 'AHORRO'     then app.puede_ver_ahorro(p_id)
    else false end;
$$;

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
      select 1 from public.ordenes_compra o where o.id = p_id and o.estado not in ('ANULADA', 'CERRADA')
        and o.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
    when 'RECEPCION' then exists (
      select 1 from public.recepciones r join public.ordenes_compra o on o.id = r.oc_id
      where r.id = p_id and r.recibido_por = (select auth.uid()) and o.estado <> 'CERRADA')
    when 'AHORRO' then exists (
      select 1 from public.ahorros a where a.id = p_id and a.estado <> 'VALIDADO'
        and a.comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))
    else false end;
$$;

-- Monto efectivamente recibido de una OC (cantidades recibidas × precio unitario)
create or replace function app.monto_recibido_oc(p_oc uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(round(rl.cantidad * l.precio_unitario, 2)), 0)
  from public.recepcion_lineas rl join public.oc_lineas l on l.id = rl.oc_linea_id
  where l.oc_id = p_oc and app.puede_ver_oc(p_oc);
$$;

-- =============================================================================
-- Cuadro comparativo (SECURITY INVOKER: respeta lo que cada usuario puede ver)
-- =============================================================================
create or replace function public.comparativo_puntajes(p_solicitud uuid)
returns table (cotizacion_id uuid, criterio_id uuid, puntaje numeric, peso integer)
language sql stable security invoker set search_path = ''
as $$
  with pesos as (
    select sc.criterio_id, sc.peso from public.solicitud_criterios sc
     where sc.solicitud_id = p_solicitud and sc.peso > 0
    union all
    select c.id, c.peso_defecto from public.criterios_evaluacion c
     where c.activo and c.peso_defecto > 0
       and not exists (select 1 from public.solicitud_criterios sc where sc.solicitud_id = p_solicitud)
  ),
  ofertas as (
    select c.* from public.cotizaciones c
     where c.solicitud_id = p_solicitud and c.activo and c.validacion_tecnica <> 'NO_CUMPLE'
  ),
  minimos as (
    select min(monto) as monto, min(plazo_entrega_dias) as plazo from ofertas
  )
  select o.id, p.criterio_id,
         round(case ce.tipo
           when 'PRECIO' then m.monto / o.monto * 10
           when 'PLAZO'  then case when o.plazo_entrega_dias is null then 0
                                   else (m.plazo + 1)::numeric / (o.plazo_entrega_dias + 1) * 10 end
           else coalesce((select cp.puntaje from public.cotizacion_puntajes cp
                           where cp.cotizacion_id = o.id and cp.criterio_id = p.criterio_id), 0)
         end, 2),
         p.peso
  from ofertas o cross join pesos p cross join minimos m
  join public.criterios_evaluacion ce on ce.id = p.criterio_id;
$$;

create or replace function public.comparativo_ranking(p_solicitud uuid)
returns table (cotizacion_id uuid, total numeric, posicion integer)
language sql stable security invoker set search_path = ''
as $$
  select t.cotizacion_id, t.total, (rank() over (order by t.total desc))::integer
  from (select cp.cotizacion_id, round(sum(cp.puntaje * cp.peso) / nullif(sum(cp.peso), 0), 2) as total
          from public.comparativo_puntajes(p_solicitud) cp group by cp.cotizacion_id) t;
$$;

-- =============================================================================
-- Acciones (API)
-- =============================================================================

-- Pesos de la solicitud: p_pesos = {"<criterio_id>": peso, ...}; deben sumar 100
create or replace function public.comparativo_guardar_pesos(p_solicitud uuid, p_pesos jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_total integer;
begin
  if not app.es_comprador_de(p_solicitud) then
    raise exception 'Solo el comprador asignado define los pesos' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.cotizaciones where solicitud_id = p_solicitud and adjudicada) then
    raise exception 'Ya hay una oferta adjudicada: retire la adjudicación para cambiar los pesos';
  end if;
  if jsonb_typeof(p_pesos) <> 'object' then
    raise exception 'Pesos no válidos';
  end if;
  if exists (select 1 from jsonb_each_text(p_pesos) e
              where e.value !~ '^[0-9]{1,3}$' or e.value::integer > 100
                 or not exists (select 1 from public.criterios_evaluacion c where c.id::text = e.key and c.activo)) then
    raise exception 'Cada peso debe ser un número entero de 0 a 100 para un criterio activo';
  end if;
  select coalesce(sum(e.value::integer), 0) into v_total from jsonb_each_text(p_pesos) e;
  if v_total <> 100 then
    raise exception 'Los pesos deben sumar 100 (suman %)', v_total;
  end if;
  delete from public.solicitud_criterios where solicitud_id = p_solicitud;
  insert into public.solicitud_criterios (solicitud_id, criterio_id, peso)
  select p_solicitud, e.key::uuid, e.value::integer from jsonb_each_text(p_pesos) e;
end;
$$;

-- Puntajes manuales: p_puntajes = [{"cotizacion_id", "criterio_id", "puntaje", "comentario"?}, ...]
create or replace function public.comparativo_guardar_puntajes(p_solicitud uuid, p_puntajes jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb;
  v_puntaje numeric;
begin
  if not app.es_comprador_de(p_solicitud) then
    raise exception 'Solo el comprador asignado puntúa las ofertas' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.cotizaciones where solicitud_id = p_solicitud and adjudicada) then
    raise exception 'Ya hay una oferta adjudicada: retire la adjudicación para cambiar los puntajes';
  end if;
  if jsonb_typeof(p_puntajes) <> 'array' then
    raise exception 'Puntajes no válidos';
  end if;
  for r in select * from jsonb_array_elements(p_puntajes) loop
    if not exists (select 1 from public.cotizaciones c
                    where c.id::text = r->>'cotizacion_id' and c.solicitud_id = p_solicitud and c.activo) then
      raise exception 'La oferta no pertenece a esta solicitud';
    end if;
    if not exists (select 1 from public.criterios_evaluacion c
                    where c.id::text = r->>'criterio_id' and c.activo and c.tipo = 'MANUAL') then
      raise exception 'Solo se puntúan a mano los criterios manuales';
    end if;
    if coalesce(r->>'puntaje', '') = '' then
      delete from public.cotizacion_puntajes
       where cotizacion_id = (r->>'cotizacion_id')::uuid and criterio_id = (r->>'criterio_id')::uuid;
      continue;
    end if;
    begin
      v_puntaje := (r->>'puntaje')::numeric;
    exception when others then
      raise exception 'El puntaje debe ser un número de 0 a 10';
    end;
    if v_puntaje < 0 or v_puntaje > 10 then
      raise exception 'El puntaje debe ser un número de 0 a 10';
    end if;
    insert into public.cotizacion_puntajes (cotizacion_id, criterio_id, puntaje, comentario)
    values ((r->>'cotizacion_id')::uuid, (r->>'criterio_id')::uuid, round(v_puntaje, 1), nullif(trim(r->>'comentario'), ''))
    on conflict (cotizacion_id, criterio_id) do update set puntaje = excluded.puntaje, comentario = excluded.comentario;
  end loop;
end;
$$;

-- Ofertas para validación técnica del área (sin precios)
create or replace function public.cotizaciones_para_validar(p_solicitud uuid)
returns table (id uuid, proveedor text, plazo_entrega_dias integer, garantia text, especificaciones text,
               exclusiones text, condiciones_pago text, validacion_tecnica text, validacion_comentario text,
               validada_por text, validada_en timestamptz, adjudicada boolean)
language sql stable security definer set search_path = ''
as $$
  select c.id, p.razon_social, c.plazo_entrega_dias, c.garantia, c.especificaciones, c.exclusiones,
         c.condiciones_pago, c.validacion_tecnica, c.validacion_comentario, v.nombre_completo, c.validada_en, c.adjudicada
  from public.cotizaciones c
  join public.proveedores p on p.id = c.proveedor_id
  left join public.perfiles v on v.id = c.validada_por
  where c.solicitud_id = p_solicitud and c.activo
    and (app.valida_tecnica(p_solicitud) or app.ve_compra_de(p_solicitud))
  order by p.razon_social;
$$;

create or replace function public.cotizacion_validar(p_id uuid, p_resultado text, p_comentario text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.cotizaciones;
  s public.solicitudes;
begin
  select * into c from public.cotizaciones where id = p_id for update;
  if not found or not c.activo or not app.valida_tecnica(c.solicitud_id) then
    raise exception 'Solo el área solicitante valida técnicamente las ofertas' using errcode = 'insufficient_privilege';
  end if;
  if p_resultado not in ('CUMPLE', 'NO_CUMPLE') then
    raise exception 'Resultado no válido';
  end if;
  if c.adjudicada then
    raise exception 'La oferta ya fue adjudicada';
  end if;
  if p_resultado = 'NO_CUMPLE' and length(trim(coalesce(p_comentario, ''))) < 5 then
    raise exception 'Indique por qué la oferta no cumple';
  end if;
  if length(coalesce(p_comentario, '')) > 1000 then
    raise exception 'El comentario es demasiado largo';
  end if;
  update public.cotizaciones
     set validacion_tecnica = p_resultado, validacion_comentario = nullif(trim(p_comentario), ''),
         validada_por = auth.uid(), validada_en = now()
   where id = p_id;
  select * into s from public.solicitudes where id = c.solicitud_id;
  perform app.notificar(s.comprador_id, 'VALIDACION_TECNICA',
    'Validación técnica: ' || s.codigo,
    (select razon_social from public.proveedores where id = c.proveedor_id) || ' · '
      || case p_resultado when 'CUMPLE' then 'Cumple' else 'No cumple' end,
    '/compras/comparativo/' || s.id);
end;
$$;

create or replace function public.cotizacion_adjudicar(p_id uuid, p_justificacion text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.cotizaciones;
  s public.solicitudes;
  v_total numeric;
  v_posicion integer;
begin
  select * into c from public.cotizaciones where id = p_id for update;
  if not found or not app.es_comprador_de(c.solicitud_id) then
    raise exception 'Solo el comprador asignado adjudica' using errcode = 'insufficient_privilege';
  end if;
  if not c.activo or c.adjudicada then
    raise exception 'La oferta no está disponible para adjudicar';
  end if;
  if c.validacion_tecnica <> 'CUMPLE' then
    raise exception 'Solo se adjudican ofertas que el área validó como "Cumple"';
  end if;
  if length(trim(coalesce(p_justificacion, ''))) < 10 or length(p_justificacion) > 2000 then
    raise exception 'Escriba la justificación de la adjudicación (mínimo 10 caracteres)';
  end if;
  select r.total, r.posicion into v_total, v_posicion from public.comparativo_ranking(c.solicitud_id) r where r.cotizacion_id = c.id;
  update public.cotizaciones
     set adjudicada = true, adjudicada_por = auth.uid(), adjudicada_en = now(),
         justificacion_adjudicacion = trim(p_justificacion), puntaje_adjudicacion = v_total, posicion_adjudicacion = v_posicion
   where id = p_id;
  select * into s from public.solicitudes where id = c.solicitud_id;
  perform app.registrar_estado(s.id, s.estado, s.estado, 'ADJUDICAR',
    (select razon_social from public.proveedores where id = c.proveedor_id)
      || coalesce(' · puesto ' || v_posicion || ' con ' || v_total || ' puntos', '') || ' · ' || trim(p_justificacion));
  perform app.notificar(s.solicitante_id, 'ADJUDICACION', 'Oferta adjudicada: ' || s.codigo,
    (select razon_social from public.proveedores where id = c.proveedor_id), '/solicitudes/' || s.id);
end;
$$;

create or replace function public.cotizacion_retirar_adjudicacion(p_id uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.cotizaciones;
  s public.solicitudes;
begin
  select * into c from public.cotizaciones where id = p_id for update;
  if not found or not app.es_comprador_de(c.solicitud_id) then
    raise exception 'Solo el comprador asignado retira la adjudicación' using errcode = 'insufficient_privilege';
  end if;
  if not c.adjudicada then
    raise exception 'La oferta no está adjudicada';
  end if;
  if exists (select 1 from public.ordenes_compra o where o.cotizacion_id = c.id and o.estado <> 'ANULADA') then
    raise exception 'Hay órdenes de compra con esta oferta: anúlelas antes de retirar la adjudicación';
  end if;
  if length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Indique el motivo';
  end if;
  update public.cotizaciones
     set adjudicada = false, adjudicada_por = null, adjudicada_en = null, justificacion_adjudicacion = null,
         puntaje_adjudicacion = null, posicion_adjudicacion = null
   where id = p_id;
  select * into s from public.solicitudes where id = c.solicitud_id;
  perform app.registrar_estado(s.id, s.estado, s.estado, 'RETIRAR_ADJUDICACION',
    (select razon_social from public.proveedores where id = c.proveedor_id) || ' · ' || trim(p_motivo));
end;
$$;

-- Registrar o corregir el ahorro de una OC (el comprador de la OC)
create or replace function public.ahorro_registrar(
  p_oc uuid, p_presupuesto numeric, p_precio_inicial numeric,
  p_precio_historico numeric, p_precio_referencia numeric, p_justificacion text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ordenes_compra;
  s public.solicitudes;
  a public.ahorros;
  v_mejor numeric;
  v_otros numeric;
  v_id uuid;
begin
  select * into o from public.ordenes_compra where id = p_oc for update;
  if not found or o.comprador_id <> auth.uid() or not app.tiene_rol('COMPRADOR') or not app.usuario_activo() then
    raise exception 'Solo el comprador de la OC registra su ahorro' using errcode = 'insufficient_privilege';
  end if;
  if not app.oc_emitida(o.estado) then
    raise exception 'El ahorro se registra sobre órdenes de compra emitidas';
  end if;
  select * into a from public.ahorros where oc_id = o.id for update;
  if found and a.estado = 'VALIDADO' then
    raise exception 'El ahorro ya fue validado por la Jefatura';
  end if;
  if p_presupuesto is null or p_presupuesto < 0 or p_precio_inicial is null or p_precio_inicial <= 0
     or (p_precio_historico is not null and p_precio_historico <= 0)
     or (p_precio_referencia is not null and p_precio_referencia <= 0) then
    raise exception 'Revise los montos: deben ser mayores que cero';
  end if;
  if length(trim(coalesce(p_justificacion, ''))) < 10 or length(p_justificacion) > 2000 then
    raise exception 'Explique cómo se obtuvo el ahorro (mínimo 10 caracteres)';
  end if;
  select * into s from public.solicitudes where id = o.solicitud_id;
  -- Sin doble conteo: el presupuesto de todas las OC no puede pasar lo aprobado
  select coalesce(sum(x.presupuesto), 0) into v_otros
    from public.ahorros x join public.ordenes_compra y on y.id = x.oc_id
   where x.solicitud_id = s.id and x.oc_id <> o.id and x.estado <> 'RECHAZADO' and y.estado <> 'ANULADA';
  if v_otros + p_presupuesto > s.monto_estimado then
    raise exception 'El presupuesto asignado a las OC de esta solicitud superaría lo aprobado (disponible: %)',
      to_char(greatest(s.monto_estimado - v_otros, 0), 'FM999G999G990D00');
  end if;
  select min(c.monto) into v_mejor from public.cotizaciones c
   where c.solicitud_id = s.id and c.activo and c.validacion_tecnica <> 'NO_CUMPLE';

  insert into public.ahorros as t (oc_id, solicitud_id, comprador_id, presupuesto, precio_inicial, precio_final,
                                   precio_historico, precio_referencia, mejor_oferta, justificacion)
  values (o.id, s.id, o.comprador_id, round(p_presupuesto, 2), round(p_precio_inicial, 2), o.monto_total,
          round(p_precio_historico, 2), round(p_precio_referencia, 2), v_mejor, trim(p_justificacion))
  on conflict (oc_id) do update set
    presupuesto = excluded.presupuesto, precio_inicial = excluded.precio_inicial, precio_final = excluded.precio_final,
    precio_historico = excluded.precio_historico, precio_referencia = excluded.precio_referencia,
    mejor_oferta = excluded.mejor_oferta, justificacion = excluded.justificacion,
    estado = 'REGISTRADO', comentario_validacion = null, validado_por = null, validado_en = null, actualizado_en = now()
  returning t.id into v_id;

  perform app.notificar_jefatura('AHORRO_POR_VALIDAR', 'Ahorro por validar: ' || o.codigo,
    'Ahorro negociado ' || to_char(p_precio_inicial - o.monto_total, 'FM999G999G990D00'), '/ahorros', array[auth.uid()]);
  return v_id;
end;
$$;

-- Validar o rechazar un ahorro (Jefatura; nunca quien lo registró)
create or replace function public.ahorro_validar(p_id uuid, p_aprobar boolean, p_comentario text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a public.ahorros;
begin
  if not app.tiene_rol('JEFATURA') or not app.usuario_activo() then
    raise exception 'Solo la Jefatura de Compras valida ahorros' using errcode = 'insufficient_privilege';
  end if;
  select * into a from public.ahorros where id = p_id for update;
  if not found or a.estado <> 'REGISTRADO' then
    raise exception 'El ahorro no está pendiente de validación';
  end if;
  if a.comprador_id = auth.uid() then
    raise exception 'No puede validar un ahorro que usted registró' using errcode = 'insufficient_privilege';
  end if;
  if not p_aprobar and length(trim(coalesce(p_comentario, ''))) < 5 then
    raise exception 'Indique el motivo del rechazo';
  end if;
  update public.ahorros
     set estado = case when p_aprobar then 'VALIDADO' else 'RECHAZADO' end,
         comentario_validacion = nullif(trim(p_comentario), ''), validado_por = auth.uid(), validado_en = now(),
         actualizado_en = now()
   where id = p_id;
  perform app.notificar(a.comprador_id, 'AHORRO_' || case when p_aprobar then 'VALIDADO' else 'RECHAZADO' end,
    'Ahorro ' || case when p_aprobar then 'validado' else 'rechazado' end || ': '
      || (select codigo from public.ordenes_compra where id = a.oc_id),
    nullif(trim(p_comentario), ''), '/ordenes/' || a.oc_id);
end;
$$;

-- Ahorros del período con su ahorro realizado (SECURITY INVOKER: cada uno ve lo suyo)
create or replace function public.ahorros_detalle(p_desde date, p_hasta date)
returns table (id uuid, oc_id uuid, oc_codigo text, oc_estado text, solicitud_codigo text, proveedor text,
               comprador text, categoria text, area text, emitida_en timestamptz, presupuesto numeric,
               precio_inicial numeric, precio_final numeric, precio_historico numeric, precio_referencia numeric,
               mejor_oferta numeric, ahorro_negociado numeric, ahorro_presupuesto numeric, ahorro_historico numeric,
               monto_recibido numeric, ahorro_realizado numeric, estado text, justificacion text)
language sql stable security invoker set search_path = ''
as $$
  select a.id, o.id, o.codigo, o.estado, s.codigo, p.razon_social, pc.nombre_completo, cat.nombre, ar.nombre,
         o.emitida_en, a.presupuesto, a.precio_inicial, a.precio_final, a.precio_historico, a.precio_referencia,
         a.mejor_oferta, a.ahorro_negociado, a.ahorro_presupuesto, a.ahorro_historico, r.recibido,
         case when o.estado in ('RECIBIDA', 'CERRADA', 'RECEPCION_PARCIAL') and a.precio_final > 0
              then round(a.ahorro_negociado * least(r.recibido / a.precio_final, 1), 2) else 0 end,
         a.estado, a.justificacion
  from public.ahorros a
  join public.ordenes_compra o on o.id = a.oc_id
  join public.solicitudes s on s.id = a.solicitud_id
  join public.proveedores p on p.id = o.proveedor_id
  left join public.perfiles pc on pc.id = a.comprador_id
  left join public.categorias_compra cat on cat.id = s.categoria_id
  left join public.areas ar on ar.id = s.area_id
  cross join lateral (select app.monto_recibido_oc(o.id) as recibido) r
  where o.estado <> 'ANULADA' and a.estado <> 'RECHAZADO'
    and o.emitida_en >= (p_desde::timestamp at time zone 'America/Guayaquil')
    and o.emitida_en <  ((p_hasta + 1)::timestamp at time zone 'America/Guayaquil')
  order by o.emitida_en desc;
$$;

-- =============================================================================
-- Permisos y RLS
-- =============================================================================
revoke all on function app.ve_compra_de(uuid), app.valida_tecnica(uuid), app.puede_ver_ahorro(uuid),
  app.monto_recibido_oc(uuid), app.proteger_cotizacion() from public;
grant execute on function app.ve_compra_de(uuid), app.valida_tecnica(uuid), app.puede_ver_ahorro(uuid),
  app.monto_recibido_oc(uuid) to authenticated, service_role;

revoke all on function public.comparativo_puntajes(uuid), public.comparativo_ranking(uuid),
  public.comparativo_guardar_pesos(uuid, jsonb), public.comparativo_guardar_puntajes(uuid, jsonb),
  public.cotizaciones_para_validar(uuid), public.cotizacion_validar(uuid, text, text),
  public.cotizacion_adjudicar(uuid, text), public.cotizacion_retirar_adjudicacion(uuid, text),
  public.ahorro_registrar(uuid, numeric, numeric, numeric, numeric, text), public.ahorro_validar(uuid, boolean, text),
  public.ahorros_detalle(date, date)
  from public, anon;
grant execute on function public.comparativo_puntajes(uuid), public.comparativo_ranking(uuid),
  public.comparativo_guardar_pesos(uuid, jsonb), public.comparativo_guardar_puntajes(uuid, jsonb),
  public.cotizaciones_para_validar(uuid), public.cotizacion_validar(uuid, text, text),
  public.cotizacion_adjudicar(uuid, text), public.cotizacion_retirar_adjudicacion(uuid, text),
  public.ahorro_registrar(uuid, numeric, numeric, numeric, numeric, text), public.ahorro_validar(uuid, boolean, text),
  public.ahorros_detalle(date, date)
  to authenticated;

revoke all on public.criterios_evaluacion, public.solicitud_criterios, public.cotizacion_puntajes, public.ahorros
  from anon, authenticated;
grant select on public.criterios_evaluacion, public.solicitud_criterios, public.cotizacion_puntajes, public.ahorros
  to authenticated;
grant insert (id, nombre, descripcion, tipo, peso_defecto, orden) on public.criterios_evaluacion to authenticated;
grant update (nombre, descripcion, peso_defecto, orden, activo) on public.criterios_evaluacion to authenticated;

alter table public.criterios_evaluacion enable row level security;
alter table public.solicitud_criterios  enable row level security;
alter table public.cotizacion_puntajes  enable row level security;
alter table public.ahorros              enable row level security;

create policy criterios_lectura on public.criterios_evaluacion
  for select to authenticated using (app.usuario_activo());
create policy criterios_alta on public.criterios_evaluacion
  for insert to authenticated with check (app.tiene_rol('JEFATURA') and tipo = 'MANUAL');
create policy criterios_cambio on public.criterios_evaluacion
  for update to authenticated using (app.tiene_rol('JEFATURA')) with check (app.tiene_rol('JEFATURA'));

create policy solicitud_criterios_lectura on public.solicitud_criterios
  for select to authenticated using (app.ve_compra_de(solicitud_id));
create policy cotizacion_puntajes_lectura on public.cotizacion_puntajes
  for select to authenticated using (app.puede_ver_cotizacion(cotizacion_id));
create policy ahorros_lectura on public.ahorros
  for select to authenticated using (
    app.usuario_activo() and (app.ve_compras() or (comprador_id = (select auth.uid()) and app.tiene_rol('COMPRADOR'))));
