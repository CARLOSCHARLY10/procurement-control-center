-- =============================================================================
-- Asistente guiado del solicitante
--   * Solo agrega columnas, valores permitidos y funciones. No borra datos ni
--     columnas, y las solicitudes existentes quedan igual (origen FORMULARIO).
--   * Borradores progresivos: un borrador puede guardarse antes de elegir centro
--     de costo, categoría o fecha. Para enviar, siguen siendo obligatorios.
--   * Tipos de compra institucionales: Recurrente, No recurrente y Proyecto /
--     inversión. La urgencia sigue siendo una marca aparte (no es un tipo).
--     La licitación NO es un tipo de compra: es una marca que calcula la base
--     de datos según el valor (umbral USD 50.000).
--   * Presupuesto separado en: planificación anual, estimación económica,
--     disponibilidad presupuestaria. La autorización del gasto es el flujo de
--     aprobación (no la marca el solicitante).
--   * Adjuntos: descripción y tipo de documento; validación de extensión en la
--     base de datos además del tipo MIME y el tamaño.
-- Requiere haber ejecutado antes 20261212000010_prioridad_normal_urgente.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Proyecto / inversión como tercer tipo de compra (se agrega a los existentes)
-- -----------------------------------------------------------------------------
alter table public.solicitudes drop constraint if exists solicitudes_tipo_compra_check;
alter table public.solicitudes add constraint solicitudes_tipo_compra_check
  check (tipo_compra is null or tipo_compra in ('RECURRENTE', 'NO_RECURRENTE', 'PROYECTO_INVERSION'));
alter table public.categorias_compra drop constraint if exists categorias_compra_tipo_compra_defecto_check;
alter table public.categorias_compra add constraint categorias_compra_tipo_compra_defecto_check
  check (tipo_compra_defecto is null or tipo_compra_defecto in ('RECURRENTE', 'NO_RECURRENTE', 'PROYECTO_INVERSION'));
alter table public.plazos_compra drop constraint if exists plazos_compra_prioridad_check;
alter table public.plazos_compra add constraint plazos_compra_prioridad_check
  check (prioridad in ('URGENTE', 'RECURRENTE', 'NO_RECURRENTE', 'PROYECTO_INVERSION'));
insert into public.plazos_compra (prioridad, dias_habiles, descripcion) values
  ('PROYECTO_INVERSION', 15, 'Proyectos o inversiones: evaluación técnica y económica, cotizaciones y aprobación. Ajustable por la Jefatura.')
on conflict (prioridad) do nothing;

-- -----------------------------------------------------------------------------
-- 2. Datos del asistente en la solicitud
-- -----------------------------------------------------------------------------
alter table public.solicitudes
  add column origen                     text not null default 'FORMULARIO' check (origen in ('FORMULARIO', 'ASISTENTE')),
  add column asistente_paso             integer check (asistente_paso is null or asistente_paso between 1 and 10),
  add column necesidad_tipo             text check (necesidad_tipo is null or necesidad_tipo in
                                          ('PRODUCTO', 'SERVICIO', 'RENOVACION', 'ESTUDIO_MERCADO', 'COMPARAR_OFERTAS', 'PROYECTO', 'OTRO')),
  -- Respuestas a las preguntas condicionales (cambian según el tipo de necesidad)
  add column respuestas_asistente       jsonb not null default '{}'::jsonb
                                          check (jsonb_typeof(respuestas_asistente) = 'object' and pg_column_size(respuestas_asistente) <= 20000),
  add column justificacion              text check (justificacion is null or length(justificacion) <= 2000),
  -- Presupuesto: cada concepto por separado
  add column planificacion_anual        text check (planificacion_anual is null or planificacion_anual in ('SI', 'NO', 'NO_SEGURO')),
  add column conocimiento_valor         text check (conocimiento_valor is null or conocimiento_valor in ('CONOCIDO', 'REFERENCIAL', 'DESCONOCIDO', 'EVALUACION')),
  add column disponibilidad_presupuesto text check (disponibilidad_presupuesto is null or disponibilidad_presupuesto in ('CONFIRMADA', 'NO', 'PENDIENTE', 'NO_EVALUADA')),
  add column partida_presupuestaria     text check (partida_presupuestaria is null or length(partida_presupuestaria) <= 120),
  add column referencia_monto           text check (referencia_monto is null or length(referencia_monto) <= 500),
  -- Si esta solicitud es parte de una necesidad mayor, su valor total (para el umbral)
  add column valor_total_necesidad      numeric(14, 2) check (valor_total_necesidad is null or valor_total_necesidad >= 0),
  -- Qué espera el solicitante del área de Compras (no autoriza nada)
  add column apoyo_compras              text[] not null default '{}' check (
                                          apoyo_compras <@ array['PROVEEDORES', 'ESTUDIO_MERCADO', 'COTIZACIONES', 'COMPARAR_PROPUESTAS', 'NEGOCIAR',
                                                                 'RENOVACION', 'LICITACION', 'SEGUIMIENTO', 'ASESORIA']::text[]),
  add column estudio_mercado            boolean not null default false,
  add column sin_intencion_compra       boolean not null default false,
  -- Datos que el solicitante declaró que no conoce (Compras los confirmará)
  add column pendientes_confirmar       text[] not null default '{}' check (
                                          pendientes_confirmar <@ array['ESPECIFICACIONES', 'CRITERIOS_ACEPTACION', 'LUGAR_ENTREGA', 'CANTIDAD',
                                                                        'VALOR', 'PROVEEDOR', 'FECHA_VENCIMIENTO', 'ALCANCE']::text[]),
  -- Calculados por la base de datos (nadie los escribe directamente)
  add column licitacion                 text not null default 'POR_DETERMINAR' check (licitacion in ('REQUIERE', 'NO_REQUIERE', 'POR_DETERMINAR')),
  add column licitacion_motivo          text,
  add column alerta_fragmentacion       boolean not null default false;

-- Borradores progresivos: centro de costo, categoría, área y fecha pueden faltar
-- mientras la solicitud está en borrador (o si se anula un borrador); en los demás
-- estados son obligatorios.
alter table public.solicitudes
  alter column area_id drop not null,
  alter column centro_costo_id drop not null,
  alter column categoria_id drop not null,
  alter column fecha_requerida drop not null;
alter table public.solicitudes add constraint solicitudes_datos_basicos_envio
  check (estado in ('BORRADOR', 'ANULADA') or (area_id is not null and centro_costo_id is not null and categoria_id is not null and fecha_requerida is not null));

grant insert (origen, asistente_paso, necesidad_tipo, respuestas_asistente, justificacion, planificacion_anual, conocimiento_valor,
              disponibilidad_presupuesto, partida_presupuestaria, referencia_monto, valor_total_necesidad, apoyo_compras,
              estudio_mercado, sin_intencion_compra, pendientes_confirmar)
  on public.solicitudes to authenticated;
grant update (asistente_paso, necesidad_tipo, respuestas_asistente, justificacion, planificacion_anual, conocimiento_valor,
              disponibilidad_presupuesto, partida_presupuestaria, referencia_monto, valor_total_necesidad, apoyo_compras,
              estudio_mercado, sin_intencion_compra, pendientes_confirmar)
  on public.solicitudes to authenticated;

-- Área desde el centro de costo; en borrador se aceptan datos aún vacíos
create or replace function app.completar_solicitud()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_area uuid;
begin
  if new.centro_costo_id is null then
    if new.estado not in ('BORRADOR', 'ANULADA') then
      raise exception 'Seleccione el centro de costo';
    end if;
    new.area_id := null;
  else
    select cc.area_id into v_area from public.centros_costo cc where cc.id = new.centro_costo_id and cc.activo;
    if v_area is null then
      raise exception 'El centro de costo no existe o está inactivo';
    end if;
    new.area_id := v_area;
  end if;
  if new.categoria_id is not null and not exists (select 1 from public.categorias_compra c where c.id = new.categoria_id and c.activo) then
    raise exception 'La categoría no existe o está inactiva';
  end if;
  if new.fecha_requerida is not null
     and (tg_op = 'INSERT' or new.fecha_requerida is distinct from old.fecha_requerida)
     and new.fecha_requerida < (now() at time zone 'America/Guayaquil')::date then
    raise exception 'La fecha requerida no puede ser anterior a hoy';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Licitación: umbral institucional USD 50.000 (calculado, no lo elige nadie)
-- -----------------------------------------------------------------------------
create or replace function app.umbral_licitacion()
returns numeric language sql immutable set search_path = ''
as $$ select 50000::numeric $$;

-- Valor total que cuenta para el umbral: el mayor entre las líneas y el valor de
-- la necesidad completa declarada. Si el valor no se conoce, no se asume nada.
create or replace function app.evaluar_licitacion(p_monto numeric, p_total_necesidad numeric, p_conocimiento text, p_moneda text)
returns table (estado text, motivo text)
language sql immutable set search_path = ''
as $$
  select
    case
      when coalesce(p_moneda, 'USD') <> 'USD' then 'POR_DETERMINAR'
      when greatest(coalesce(p_monto, 0), coalesce(p_total_necesidad, 0)) >= app.umbral_licitacion() then 'REQUIERE'
      when p_conocimiento in ('DESCONOCIDO', 'EVALUACION') then 'POR_DETERMINAR'
      when greatest(coalesce(p_monto, 0), coalesce(p_total_necesidad, 0)) <= 0 then 'POR_DETERMINAR'
      else 'NO_REQUIERE'
    end,
    case
      when coalesce(p_moneda, 'USD') <> 'USD' then 'Valor en otra moneda: Compras determinará si supera el umbral'
      when greatest(coalesce(p_monto, 0), coalesce(p_total_necesidad, 0)) >= app.umbral_licitacion()
        then 'Valor total estimado igual o mayor a USD 50.000'
      when p_conocimiento in ('DESCONOCIDO', 'EVALUACION') then 'Valor desconocido: Compras determinará el procedimiento'
      when greatest(coalesce(p_monto, 0), coalesce(p_total_necesidad, 0)) <= 0 then 'Sin valor estimado: Compras determinará el procedimiento'
      else 'Valor total estimado menor a USD 50.000'
    end;
$$;

-- Se recalcula en cada cambio del borrador; al enviar se revisa además si la
-- necesidad podría estar fraccionada (misma área y categoría, últimos 90 días).
create or replace function app.calcular_licitacion()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_estado text;
  v_motivo text;
  v_suma   numeric;
begin
  -- Fuera del borrador la marca queda fija, salvo en el momento del envío
  if tg_op = 'UPDATE' and old.estado <> 'BORRADOR' then
    new.licitacion := old.licitacion;
    new.licitacion_motivo := old.licitacion_motivo;
    new.alerta_fragmentacion := old.alerta_fragmentacion;
    return new;
  end if;
  select e.estado, e.motivo into v_estado, v_motivo
    from app.evaluar_licitacion(new.monto_estimado, new.valor_total_necesidad, new.conocimiento_valor, new.moneda) e;
  new.licitacion := v_estado;
  new.licitacion_motivo := v_motivo;
  new.alerta_fragmentacion := false;

  if tg_op = 'UPDATE' and old.estado = 'BORRADOR' and new.estado = 'EN_APROBACION' and v_estado <> 'REQUIERE' then
    select coalesce(sum(s.monto_estimado), 0) into v_suma
      from public.solicitudes s
     where s.id <> new.id and s.area_id = new.area_id and s.categoria_id = new.categoria_id
       and s.estado not in ('BORRADOR', 'ANULADA', 'RECHAZADA')
       and s.enviada_en >= now() - interval '90 days';
    if v_suma > 0 and v_suma + coalesce(new.monto_estimado, 0) >= app.umbral_licitacion() then
      new.alerta_fragmentacion := true;
      new.licitacion := 'POR_DETERMINAR';
      new.licitacion_motivo := 'Posible fraccionamiento: con otras solicitudes del área y categoría en los últimos 90 días se alcanza USD 50.000. Compras revisará si corresponde licitar.';
    end if;
  end if;
  return new;
end;
$$;
-- Marca la licitación de las solicitudes que ya existen (no cambia otros datos)
update public.solicitudes s
   set licitacion = e.estado, licitacion_motivo = e.motivo
  from public.solicitudes s2
  cross join lateral app.evaluar_licitacion(s2.monto_estimado, s2.valor_total_necesidad, s2.conocimiento_valor, s2.moneda) e
 where s.id = s2.id;

-- El nombre con "zz_" hace que corra después de las demás validaciones
create trigger zz_licitacion before insert or update on public.solicitudes
  for each row execute function app.calcular_licitacion();

-- -----------------------------------------------------------------------------
-- 4. Envío: el valor desconocido ya no bloquea el registro
-- -----------------------------------------------------------------------------
create or replace function public.solicitud_enviar(p_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  s        public.solicitudes;
  r        record;
  v_nivel  integer := 0;
  v_hay    boolean;
begin
  select * into s from public.solicitudes where id = p_id for update;
  if not found or s.solicitante_id <> auth.uid() or not app.usuario_activo() then
    raise exception 'No tiene permiso para enviar esta solicitud' using errcode = 'insufficient_privilege';
  end if;
  if s.estado <> 'BORRADOR' then
    raise exception 'Solo se puede enviar una solicitud en borrador';
  end if;
  if s.centro_costo_id is null then
    raise exception 'Seleccione el centro de costo o área responsable';
  end if;
  if s.categoria_id is null then
    raise exception 'Seleccione la categoría de compra';
  end if;
  if s.fecha_requerida is null then
    raise exception 'Indique para cuándo lo necesita (fecha requerida)';
  end if;
  if not exists (select 1 from public.solicitud_lineas where solicitud_id = p_id) then
    raise exception 'Agregue al menos una línea antes de enviar';
  end if;
  -- Sin valor conocido se puede registrar: Compras obtendrá referencias económicas
  if s.monto_estimado <= 0 and coalesce(s.conocimiento_valor, 'CONOCIDO') not in ('DESCONOCIDO', 'EVALUACION') then
    raise exception 'El monto estimado debe ser mayor que cero (si no conoce el costo, indíquelo en la información presupuestaria)';
  end if;

  if s.codigo is null then
    s.codigo := app.siguiente_codigo('SOL');
  end if;
  s.ronda := s.ronda + 1;

  for r in
    select distinct on (ra.nivel) ra.*
    from public.reglas_aprobacion ra
    where ra.activo
      and (ra.area_id is null or ra.area_id = s.area_id)
      and (ra.categoria_id is null or ra.categoria_id = s.categoria_id)
      and s.monto_estimado >= ra.monto_desde
      and (ra.monto_hasta is null or s.monto_estimado < ra.monto_hasta)
    order by ra.nivel, (ra.area_id is not null) desc, (ra.categoria_id is not null) desc, ra.creado_en
  loop
    v_nivel := v_nivel + 1;
    select exists (select 1 from app.aprobadores_elegibles(r.tipo_aprobador, r.aprobador_id, s.area_id, s.solicitante_id))
      into v_hay;
    if not v_hay then
      raise exception 'No hay un aprobador activo para el nivel % (regla "%"). Contacte al administrador.', v_nivel, r.nombre;
    end if;
    insert into public.aprobaciones (solicitud_id, ronda, nivel, regla_id, tipo_aprobador, aprobador_id)
    values (s.id, s.ronda, v_nivel, r.id, r.tipo_aprobador, r.aprobador_id);
  end loop;

  if v_nivel = 0 then
    select exists (select 1 from app.aprobadores_elegibles('APROBADOR_AREA', null, s.area_id, s.solicitante_id)) into v_hay;
    if not v_hay then
      raise exception 'No hay un aprobador activo para el área de esta solicitud. Contacte al administrador.';
    end if;
    v_nivel := 1;
    insert into public.aprobaciones (solicitud_id, ronda, nivel, tipo_aprobador)
    values (s.id, s.ronda, 1, 'APROBADOR_AREA');
  end if;

  update public.solicitudes
     set codigo = s.codigo, ronda = s.ronda, estado = 'EN_APROBACION',
         nivel_actual = 1, niveles_total = v_nivel, enviada_en = now()
   where id = s.id;

  perform app.registrar_estado(s.id, 'BORRADOR', 'EN_APROBACION', 'ENVIAR', null);
  perform app.notificar_nivel(s.id);

  -- Avisos para Compras (no bloquean ni autorizan nada)
  select * into s from public.solicitudes where id = p_id;
  if s.licitacion = 'REQUIERE' or s.alerta_fragmentacion then
    perform app.notificar_jefatura('LICITACION',
      case when s.alerta_fragmentacion then 'Posible fraccionamiento: ' else 'Marcada para licitación: ' end || s.codigo,
      s.licitacion_motivo, '/solicitudes/' || s.id, array[s.solicitante_id]);
  end if;
  return s.codigo;
end;
$$;
revoke all on function public.solicitud_enviar(uuid) from public, anon;
grant execute on function public.solicitud_enviar(uuid) to authenticated;

-- Validación al enviar: lo mismo que antes, más Proyecto / inversión y los datos
-- que el solicitante declaró como "Pendiente de confirmar" en el asistente.
create or replace function app.validar_envio_solicitud()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_min date;
  v_nivel text;
  v_pend text[] := coalesce(new.pendientes_confirmar, '{}');
begin
  if not (old.estado = 'BORRADOR' and new.estado = 'EN_APROBACION') then
    return new;
  end if;
  if length(trim(coalesce(new.descripcion, ''))) < 20 then
    raise exception 'Ficha técnica: describa la necesidad (para qué se necesita y qué problema resuelve) con al menos 20 caracteres';
  end if;
  if length(trim(coalesce(new.especificaciones, ''))) < 20 and not 'ESPECIFICACIONES' = any (v_pend) then
    raise exception 'Ficha técnica: detalle las especificaciones técnicas (mínimo 20 caracteres) o márquelas como pendientes de confirmar';
  end if;
  if length(trim(coalesce(new.criterios_aceptacion, ''))) < 10 and not 'CRITERIOS_ACEPTACION' = any (v_pend) then
    raise exception 'Ficha técnica: indique cómo se aceptará lo comprado (criterios de aceptación) o márquelo como pendiente de confirmar';
  end if;
  if length(trim(coalesce(new.lugar_entrega, ''))) < 3 and not 'LUGAR_ENTREGA' = any (v_pend) then
    raise exception 'Ficha técnica: indique el lugar de entrega o ubicación';
  end if;

  if new.prioridad <> 'URGENTE' then
    new.tipo_compra := coalesce(new.tipo_compra, (select tipo_compra_defecto from public.categorias_compra where id = new.categoria_id));
    if new.tipo_compra is null then
      raise exception 'Indique el tipo de compra: recurrente, no recurrente o proyecto / inversión';
    end if;
  end if;

  if new.prioridad = 'URGENTE' then
    if new.criterio_prioridad_id is null then
      raise exception 'Prioridad Urgente: elija el criterio que la justifica';
    end if;
    select prioridad into v_nivel from public.criterios_prioridad where id = new.criterio_prioridad_id and activo;
    if v_nivel is distinct from 'URGENTE' then
      raise exception 'El criterio elegido no corresponde a la prioridad Urgente';
    end if;
    if length(trim(coalesce(new.justificacion_urgencia, ''))) < 30 then
      raise exception 'Prioridad Urgente: justifique la urgencia con hechos concretos (mínimo 30 caracteres)';
    end if;
    if length(trim(coalesce(new.impacto_no_compra, ''))) < 10 then
      raise exception 'Prioridad Urgente: explique qué pasa si la compra no llega a tiempo';
    end if;
  else
    new.criterio_prioridad_id := null;
  end if;
  if new.prioridad = 'URGENTE' and not exists (
       select 1 from public.adjuntos a where a.entidad = 'SOLICITUD' and a.registro_id = new.id and a.cargado and a.activo) then
    raise exception 'Prioridad Urgente: adjunte un documento de respaldo (foto, informe técnico, notificación, etc.)';
  end if;

  v_min := public.fecha_minima_compra(new.categoria_id, new.prioridad, new.tipo_compra);
  if new.fecha_requerida < v_min then
    raise exception 'La fecha requerida (%) es anterior al tiempo de compra (% días hábiles para una compra %). La fecha más temprana posible es %.',
      to_char(new.fecha_requerida, 'DD/MM/YYYY'), public.dias_compra(new.categoria_id, new.prioridad, new.tipo_compra),
      case when new.prioridad = 'URGENTE' then 'urgente' when new.tipo_compra = 'RECURRENTE' then 'recurrente'
           when new.tipo_compra = 'PROYECTO_INVERSION' then 'de proyecto / inversión' else 'no recurrente' end,
      to_char(v_min, 'DD/MM/YYYY');
  end if;
  new.fecha_minima := v_min;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Adjuntos: descripción, tipo de documento y extensión validada
-- -----------------------------------------------------------------------------
alter table public.adjuntos
  add column descripcion     text check (descripcion is null or length(descripcion) <= 300),
  add column tipo_documento  text check (tipo_documento is null or tipo_documento in
    ('COTIZACION_REFERENCIA', 'FICHA_TECNICA', 'TERMINOS_REFERENCIA', 'FOTOGRAFIA', 'CONTRATO_ANTERIOR', 'RESPALDO_MONTO', 'OTRO'));

-- La extensión del nombre debe corresponder al tipo declarado (evita "factura.pdf.exe")
create or replace function app.extension_permitida(p_nombre text, p_mime text)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(lower(substring(p_nombre from '\.([A-Za-z0-9]{1,5})$')) = any (case p_mime
    when 'application/pdf' then array['pdf']
    when 'image/png' then array['png']
    when 'image/jpeg' then array['jpg', 'jpeg']
    when 'image/webp' then array['webp']
    when 'application/msword' then array['doc']
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then array['docx']
    when 'application/vnd.ms-excel' then array['xls']
    when 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' then array['xlsx']
    when 'text/plain' then array['txt']
    when 'text/csv' then array['csv']
    else array[]::text[] end), false);
$$;

drop function if exists public.adjunto_preparar(text, uuid, text, text, bigint);
create or replace function public.adjunto_preparar(p_entidad text, p_registro uuid, p_nombre text, p_mime text, p_tamano bigint,
                                                   p_descripcion text default null, p_tipo_documento text default null)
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
  if not app.extension_permitida(v_nombre, p_mime) then
    raise exception 'La extensión del archivo no corresponde a un tipo permitido (PDF, JPG, PNG, Word, Excel o texto)';
  end if;
  v_ruta := lower(p_entidad) || '/' || p_registro || '/' || v_id;
  insert into public.adjuntos (id, entidad, registro_id, nombre_archivo, tipo_mime, tamano_bytes, ruta, descripcion, tipo_documento)
  values (v_id, p_entidad, p_registro, v_nombre, p_mime, p_tamano, v_ruta,
          nullif(left(trim(coalesce(p_descripcion, '')), 300), ''), p_tipo_documento);
  return query select v_id, v_ruta;
end;
$$;

-- Cambiar la descripción o el tipo de un adjunto propio (mientras se pueda adjuntar)
create or replace function public.adjunto_describir(p_id uuid, p_descripcion text, p_tipo_documento text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  a public.adjuntos;
begin
  select * into a from public.adjuntos where id = p_id for update;
  if not found or not a.activo or a.subido_por <> auth.uid() or not app.puede_adjuntar(a.entidad, a.registro_id) then
    raise exception 'No tiene permiso para modificar este archivo' using errcode = 'insufficient_privilege';
  end if;
  update public.adjuntos
     set descripcion = nullif(left(trim(coalesce(p_descripcion, '')), 300), ''), tipo_documento = p_tipo_documento
   where id = a.id;
end;
$$;

-- El autor puede leer su archivo recién subido para validar su contenido antes de confirmarlo
create or replace function app.puede_descargar_objeto(p_ruta text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.adjuntos a
    where a.ruta = p_ruta and a.activo
      and ((a.cargado and app.puede_ver_registro(a.entidad, a.registro_id))
           or (not a.cargado and a.subido_por = (select auth.uid()) and a.subido_en > now() - interval '1 hour')));
$$;

revoke all on function public.adjunto_preparar(text, uuid, text, text, bigint, text, text) from public, anon;
revoke all on function public.adjunto_describir(uuid, text, text) from public, anon;
grant execute on function public.adjunto_preparar(text, uuid, text, text, bigint, text, text) to authenticated;
grant execute on function public.adjunto_describir(uuid, text, text) to authenticated;

-- Datos de un adjunto propio recién subido (para validar su contenido antes de confirmarlo)
create or replace function public.adjunto_por_confirmar(p_id uuid)
returns table (ruta text, tipo_mime text)
language sql stable security definer set search_path = ''
as $$
  select a.ruta, a.tipo_mime from public.adjuntos a
   where a.id = p_id and a.subido_por = (select auth.uid()) and not a.cargado and a.activo;
$$;
revoke all on function public.adjunto_por_confirmar(uuid) from public, anon;
grant execute on function public.adjunto_por_confirmar(uuid) to authenticated;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to authenticated, service_role;
