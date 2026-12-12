-- =============================================================================
-- Ficha técnica del requerimiento, criterios de prioridad y tiempos de compra
-- Reglas:
--   * El solicitante completa una ficha técnica guiada antes de enviar: necesidad,
--     especificaciones, criterios de aceptación y lugar de entrega son obligatorios.
--   * La urgencia se justifica DENTRO de la plataforma (no por correo): prioridad
--     Alta o Urgente exige elegir un criterio objetivo, justificar y explicar el
--     impacto de no comprar; Urgente exige además un documento de respaldo.
--   * Tiempos de compra por prioridad (días hábiles, configurables por la Jefatura)
--     y por categoría: la fecha requerida no puede ser anterior a la fecha mínima.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Ficha técnica y urgencia en la solicitud
-- -----------------------------------------------------------------------------
alter table public.solicitudes
  add column alcance                text check (alcance is null or length(alcance) <= 3000),
  add column especificaciones       text check (especificaciones is null or length(especificaciones) <= 4000),
  add column criterios_aceptacion   text check (criterios_aceptacion is null or length(criterios_aceptacion) <= 2000),
  add column lugar_entrega          text check (lugar_entrega is null or length(lugar_entrega) <= 300),
  add column marca_referencia       text check (marca_referencia is null or length(marca_referencia) <= 300),
  add column acepta_equivalentes    boolean not null default true,
  add column garantia_requerida     text check (garantia_requerida is null or length(garantia_requerida) <= 300),
  add column requiere_instalacion   boolean not null default false,
  add column requiere_capacitacion  boolean not null default false,
  add column normas_requisitos      text check (normas_requisitos is null or length(normas_requisitos) <= 1000),
  add column contacto_tecnico       text check (contacto_tecnico is null or length(contacto_tecnico) <= 200),
  add column criterio_prioridad_id  uuid,
  add column justificacion_urgencia text check (justificacion_urgencia is null or length(justificacion_urgencia) <= 2000),
  add column impacto_no_compra      text check (impacto_no_compra is null or length(impacto_no_compra) <= 1000),
  add column fecha_minima           date;

-- Guía de ficha técnica por categoría (qué debe detallar el solicitante)
alter table public.categorias_compra
  add column guia_ficha text check (guia_ficha is null or length(guia_ficha) <= 1000);

grant insert (alcance, especificaciones, criterios_aceptacion, lugar_entrega, marca_referencia, acepta_equivalentes,
              garantia_requerida, requiere_instalacion, requiere_capacitacion, normas_requisitos, contacto_tecnico,
              criterio_prioridad_id, justificacion_urgencia, impacto_no_compra)
  on public.solicitudes to authenticated;
grant update (alcance, especificaciones, criterios_aceptacion, lugar_entrega, marca_referencia, acepta_equivalentes,
              garantia_requerida, requiere_instalacion, requiere_capacitacion, normas_requisitos, contacto_tecnico,
              criterio_prioridad_id, justificacion_urgencia, impacto_no_compra)
  on public.solicitudes to authenticated;
grant update (guia_ficha) on public.categorias_compra to authenticated;

-- -----------------------------------------------------------------------------
-- Criterios objetivos de prioridad
-- -----------------------------------------------------------------------------
create table public.criterios_prioridad (
  id              uuid primary key default gen_random_uuid(),
  prioridad       text not null check (prioridad in ('BAJA', 'MEDIA', 'ALTA', 'URGENTE')),
  nombre          text not null check (length(trim(nombre)) between 3 and 150),
  descripcion     text check (descripcion is null or length(descripcion) <= 500),
  orden           integer not null default 10,
  activo          boolean not null default true,
  creado_en       timestamptz not null default now(),
  creado_por      uuid default auth.uid(),
  actualizado_en  timestamptz not null default now(),
  actualizado_por uuid default auth.uid(),
  unique (prioridad, nombre)
);

alter table public.solicitudes
  add constraint solicitudes_criterio_prioridad_fkey foreign key (criterio_prioridad_id) references public.criterios_prioridad(id);

insert into public.criterios_prioridad (prioridad, nombre, descripcion, orden) values
  ('URGENTE', 'Riesgo para la seguridad o la salud de las personas', 'Condición insegura, equipo de protección o seguridad que falta o falló.', 1),
  ('URGENTE', 'Operación detenida o que se detendrá en menos de 72 horas', 'Equipo crítico dañado, servicio esencial caído o insumo crítico agotado.', 2),
  ('URGENTE', 'Obligación legal o regulatoria con sanción inminente', 'Notificación de autoridad, permiso o certificado por vencer en días.', 3),
  ('URGENTE', 'Emergencia, siniestro o daño a activos', 'Incendio, inundación, robo, accidente u otro evento no previsible.', 4),
  ('ALTA', 'Riesgo de parar la operación en las próximas 2 semanas', 'Stock crítico bajo el mínimo o equipo con falla que empeora.', 1),
  ('ALTA', 'Compromiso con un cliente con fecha firme', 'Contrato u orden de cliente que depende de esta compra.', 2),
  ('ALTA', 'Requisito de auditoría, regulatorio o contractual con plazo', 'Hallazgo de auditoría, renovación de licencia o contrato próximo a vencer.', 3),
  ('ALTA', 'Proyecto aprobado con hito comprometido', 'Proyecto con presupuesto aprobado cuyo cronograma depende de esta compra.', 4),
  ('MEDIA', 'Necesidad planificada del área', 'Reposición o compra prevista en el plan o presupuesto del área.', 1),
  ('MEDIA', 'Mejora operativa con fecha deseada', 'Mejora que aporta productividad, pero la operación continúa sin ella.', 2),
  ('BAJA', 'Mejora o conveniencia sin impacto en la operación', 'Mobiliario, equipamiento no crítico, mejoras de confort.', 1),
  ('BAJA', 'Stock de seguridad o reposición no crítica', 'Existe inventario suficiente para más de un mes.', 2);

create trigger sellar before update on public.criterios_prioridad for each row execute function app.sellar_actualizacion();
create trigger proteger_creacion before update on public.criterios_prioridad for each row execute function app.proteger_creacion();
create trigger auditar after insert or update or delete on public.criterios_prioridad for each row execute function app.registrar_auditoria();
create trigger sin_borrado before delete on public.criterios_prioridad for each row execute function app.prohibir_borrado();

-- -----------------------------------------------------------------------------
-- Tiempos de compra por prioridad (días hábiles, lunes a viernes)
-- -----------------------------------------------------------------------------
create table public.plazos_compra (
  prioridad       text primary key check (prioridad in ('BAJA', 'MEDIA', 'ALTA', 'URGENTE')),
  dias_habiles    integer not null check (dias_habiles between 1 and 180),
  descripcion     text check (descripcion is null or length(descripcion) <= 300),
  actualizado_en  timestamptz not null default now(),
  actualizado_por uuid default auth.uid()
);
insert into public.plazos_compra (prioridad, dias_habiles, descripcion) values
  ('URGENTE', 3, 'Compra directa con el proveedor disponible; se gestiona el mismo día.'),
  ('ALTA', 8, 'Cotización abreviada (mínimo 2 ofertas) y aprobación prioritaria.'),
  ('MEDIA', 15, 'Proceso estándar: 3 cotizaciones, comparación, aprobación y emisión de OC.'),
  ('BAJA', 25, 'Se atiende después de las prioridades Media, Alta y Urgente.');

create trigger sellar before update on public.plazos_compra for each row execute function app.sellar_actualizacion();
create trigger auditar after insert or update or delete on public.plazos_compra for each row execute function app.registrar_auditoria();
create trigger sin_borrado before delete on public.plazos_compra for each row execute function app.prohibir_borrado();

-- Suma días hábiles (lunes a viernes) a una fecha
create or replace function app.sumar_dias_habiles(p_desde date, p_dias integer)
returns date language plpgsql immutable set search_path = ''
as $$
declare
  v date := p_desde;
  n integer := 0;
begin
  while n < p_dias loop
    v := v + 1;
    if extract(isodow from v) < 6 then
      n := n + 1;
    end if;
  end loop;
  return v;
end;
$$;

-- Días hábiles de compra: el plazo de la prioridad; en Media y Baja, si la
-- categoría tiene un plazo propio mayor (p. ej. importaciones), se usa ese.
create or replace function public.dias_compra(p_categoria uuid, p_prioridad text)
returns integer language sql stable security definer set search_path = ''
as $$
  select greatest(
    coalesce((select dias_habiles from public.plazos_compra where prioridad = p_prioridad), 15),
    case when p_prioridad in ('MEDIA', 'BAJA')
         then coalesce((select dias_atencion from public.categorias_compra where id = p_categoria), 0) else 0 end);
$$;

create or replace function public.fecha_minima_compra(p_categoria uuid, p_prioridad text)
returns date language sql stable security definer set search_path = ''
as $$
  select app.sumar_dias_habiles((now() at time zone 'America/Guayaquil')::date, public.dias_compra(p_categoria, p_prioridad));
$$;

-- -----------------------------------------------------------------------------
-- Validación al enviar a aprobación (cualquier camino que pase de BORRADOR a EN_APROBACION)
-- -----------------------------------------------------------------------------
create or replace function app.validar_envio_solicitud()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_min date;
  v_nivel text;
begin
  if not (old.estado = 'BORRADOR' and new.estado = 'EN_APROBACION') then
    return new;
  end if;
  if length(trim(coalesce(new.descripcion, ''))) < 20 then
    raise exception 'Ficha técnica: describa la necesidad (para qué se necesita y qué problema resuelve) con al menos 20 caracteres';
  end if;
  if length(trim(coalesce(new.especificaciones, ''))) < 20 then
    raise exception 'Ficha técnica: detalle las especificaciones técnicas (mínimo 20 caracteres)';
  end if;
  if length(trim(coalesce(new.criterios_aceptacion, ''))) < 10 then
    raise exception 'Ficha técnica: indique cómo se aceptará lo comprado (criterios de aceptación)';
  end if;
  if length(trim(coalesce(new.lugar_entrega, ''))) < 3 then
    raise exception 'Ficha técnica: indique el lugar de entrega';
  end if;

  if new.criterio_prioridad_id is not null then
    select prioridad into v_nivel from public.criterios_prioridad where id = new.criterio_prioridad_id and activo;
    if v_nivel is distinct from new.prioridad then
      raise exception 'El criterio de prioridad elegido no corresponde a la prioridad %', new.prioridad;
    end if;
  end if;
  if new.prioridad in ('ALTA', 'URGENTE') then
    if new.criterio_prioridad_id is null then
      raise exception 'Prioridad %: elija el criterio que la justifica', initcap(new.prioridad);
    end if;
    if length(trim(coalesce(new.justificacion_urgencia, ''))) < 30 then
      raise exception 'Prioridad %: justifique la urgencia con hechos concretos (mínimo 30 caracteres)', initcap(new.prioridad);
    end if;
    if length(trim(coalesce(new.impacto_no_compra, ''))) < 10 then
      raise exception 'Prioridad %: explique qué pasa si la compra no llega a tiempo', initcap(new.prioridad);
    end if;
  end if;
  if new.prioridad = 'URGENTE' and not exists (
       select 1 from public.adjuntos a where a.entidad = 'SOLICITUD' and a.registro_id = new.id and a.cargado and a.activo) then
    raise exception 'Prioridad Urgente: adjunte un documento de respaldo (foto, informe técnico, notificación, etc.)';
  end if;

  v_min := public.fecha_minima_compra(new.categoria_id, new.prioridad);
  if new.fecha_requerida < v_min then
    raise exception 'La fecha requerida (%) es anterior al tiempo de compra de la prioridad % (% días hábiles). La fecha más temprana posible es %.',
      to_char(new.fecha_requerida, 'DD/MM/YYYY'), initcap(new.prioridad), public.dias_compra(new.categoria_id, new.prioridad),
      to_char(v_min, 'DD/MM/YYYY');
  end if;
  new.fecha_minima := v_min;
  return new;
end;
$$;
create trigger validar_envio before update of estado on public.solicitudes
  for each row execute function app.validar_envio_solicitud();

-- =============================================================================
-- Permisos y RLS
-- =============================================================================
revoke all on function app.sumar_dias_habiles(date, integer), app.validar_envio_solicitud() from public;
grant execute on function app.sumar_dias_habiles(date, integer) to authenticated, service_role;
revoke all on function public.dias_compra(uuid, text), public.fecha_minima_compra(uuid, text) from public, anon;
grant execute on function public.dias_compra(uuid, text), public.fecha_minima_compra(uuid, text) to authenticated;

revoke all on public.criterios_prioridad, public.plazos_compra from anon, authenticated;
grant select on public.criterios_prioridad, public.plazos_compra to authenticated;
grant insert (id, prioridad, nombre, descripcion, orden) on public.criterios_prioridad to authenticated;
grant update (nombre, descripcion, orden, activo) on public.criterios_prioridad to authenticated;
grant update (dias_habiles, descripcion) on public.plazos_compra to authenticated;

alter table public.criterios_prioridad enable row level security;
alter table public.plazos_compra       enable row level security;

create policy criterios_prioridad_lectura on public.criterios_prioridad
  for select to authenticated using (app.usuario_activo());
create policy criterios_prioridad_alta on public.criterios_prioridad
  for insert to authenticated with check (app.tiene_rol('JEFATURA'));
create policy criterios_prioridad_cambio on public.criterios_prioridad
  for update to authenticated using (app.tiene_rol('JEFATURA')) with check (app.tiene_rol('JEFATURA'));

create policy plazos_lectura on public.plazos_compra
  for select to authenticated using (app.usuario_activo());
create policy plazos_cambio on public.plazos_compra
  for update to authenticated using (app.tiene_rol('JEFATURA')) with check (app.tiene_rol('JEFATURA'));
