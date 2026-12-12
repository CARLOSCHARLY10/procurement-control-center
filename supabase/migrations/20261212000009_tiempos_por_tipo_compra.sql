-- =============================================================================
-- Tiempos de compra por tipo de compra (definición de la Jefatura de Compras)
--   * Urgente: 2 días hábiles (manda sobre el tipo de compra).
--   * Recurrente: 7 días hábiles.  No recurrente: 15 días hábiles.
--   * Alta, Media y Baja siguen ordenando el trabajo, pero el plazo lo da el tipo.
--   * Si una categoría tiene un plazo propio mayor (p. ej. importaciones), se usa ese
--     (salvo en Urgente).
-- =============================================================================

alter table public.solicitudes
  add column tipo_compra text check (tipo_compra is null or tipo_compra in ('RECURRENTE', 'NO_RECURRENTE'));
alter table public.categorias_compra
  add column tipo_compra_defecto text check (tipo_compra_defecto is null or tipo_compra_defecto in ('RECURRENTE', 'NO_RECURRENTE'));

grant insert (tipo_compra) on public.solicitudes to authenticated;
grant update (tipo_compra) on public.solicitudes to authenticated;

-- Plazos: Urgente + uno por tipo de compra (Alta, Media y Baja ya no fijan plazo)
alter table public.plazos_compra drop constraint plazos_compra_prioridad_check;
alter table public.plazos_compra disable trigger sin_borrado;
delete from public.plazos_compra where prioridad in ('ALTA', 'MEDIA', 'BAJA');
alter table public.plazos_compra enable trigger sin_borrado;
alter table public.plazos_compra add constraint plazos_compra_prioridad_check
  check (prioridad in ('URGENTE', 'RECURRENTE', 'NO_RECURRENTE'));
update public.plazos_compra set dias_habiles = 2, descripcion = 'Compra directa con el proveedor disponible; se gestiona de inmediato.'
 where prioridad = 'URGENTE';
insert into public.plazos_compra (prioridad, dias_habiles, descripcion) values
  ('RECURRENTE', 7, 'Bienes o servicios que se compran con frecuencia, con proveedores y precios conocidos.'),
  ('NO_RECURRENTE', 15, 'Compras nuevas o puntuales: búsqueda de proveedores, cotizaciones, comparación y aprobación.')
on conflict (prioridad) do update set dias_habiles = excluded.dias_habiles, descripcion = excluded.descripcion;

-- Nuevo cálculo (cambia la firma: se elimina la anterior)
drop function if exists public.fecha_minima_compra(uuid, text);
drop function if exists public.dias_compra(uuid, text);

create or replace function public.dias_compra(p_categoria uuid, p_prioridad text, p_tipo text)
returns integer language sql stable security definer set search_path = ''
as $$
  select case
    when p_prioridad = 'URGENTE' then coalesce((select dias_habiles from public.plazos_compra where prioridad = 'URGENTE'), 2)
    else greatest(
      coalesce((select dias_habiles from public.plazos_compra
                 where prioridad = coalesce(p_tipo, (select tipo_compra_defecto from public.categorias_compra where id = p_categoria), 'NO_RECURRENTE')), 15),
      coalesce((select dias_atencion from public.categorias_compra where id = p_categoria), 0))
  end;
$$;

create or replace function public.fecha_minima_compra(p_categoria uuid, p_prioridad text, p_tipo text)
returns date language sql stable security definer set search_path = ''
as $$
  select app.sumar_dias_habiles((now() at time zone 'America/Guayaquil')::date, public.dias_compra(p_categoria, p_prioridad, p_tipo));
$$;

revoke all on function public.dias_compra(uuid, text, text), public.fecha_minima_compra(uuid, text, text) from public, anon;
grant execute on function public.dias_compra(uuid, text, text), public.fecha_minima_compra(uuid, text, text) to authenticated;

-- Validación al enviar: igual que antes, más el tipo de compra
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

  new.tipo_compra := coalesce(new.tipo_compra, (select tipo_compra_defecto from public.categorias_compra where id = new.categoria_id));
  if new.tipo_compra is null then
    raise exception 'Indique si la compra es recurrente o no recurrente';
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

  v_min := public.fecha_minima_compra(new.categoria_id, new.prioridad, new.tipo_compra);
  if new.fecha_requerida < v_min then
    raise exception 'La fecha requerida (%) es anterior al tiempo de compra (% días hábiles para una compra %). La fecha más temprana posible es %.',
      to_char(new.fecha_requerida, 'DD/MM/YYYY'), public.dias_compra(new.categoria_id, new.prioridad, new.tipo_compra),
      case when new.prioridad = 'URGENTE' then 'urgente' when new.tipo_compra = 'RECURRENTE' then 'recurrente' else 'no recurrente' end,
      to_char(v_min, 'DD/MM/YYYY');
  end if;
  new.fecha_minima := v_min;
  return new;
end;
$$;
