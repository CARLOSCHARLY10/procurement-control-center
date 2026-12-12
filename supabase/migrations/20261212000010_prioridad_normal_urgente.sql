-- =============================================================================
-- Un solo selector para el solicitante: Recurrente, No recurrente o Urgente
-- (decisión de la Jefatura de Compras). Se eliminan Alta, Media y Baja.
--   * Internamente: prioridad NORMAL o URGENTE + tipo de compra (si no es urgente).
--   * Las solicitudes que ya existen con Alta, Media o Baja pasan a NORMAL;
--     el cambio queda en la auditoría. Su tipo de compra no se inventa.
--   * Urgente: 2 días hábiles, con criterio, justificación, impacto y respaldo.
--   * Recurrente 7 / No recurrente 15 días hábiles.
--   * Los criterios de Alta, Media y Baja se desactivan (no se borran).
-- Requiere haber ejecutado antes 20261212000009_tiempos_por_tipo_compra.sql
-- =============================================================================

-- 1. Solicitudes: Alta, Media y Baja pasan a Normal (sin criterio, que era de esos niveles)
alter table public.solicitudes drop constraint if exists solicitudes_prioridad_check;
alter table public.solicitudes alter column prioridad set default 'NORMAL';
update public.solicitudes
   set prioridad = 'NORMAL', criterio_prioridad_id = null
 where prioridad in ('ALTA', 'MEDIA', 'BAJA');
alter table public.solicitudes add constraint solicitudes_prioridad_check
  check (prioridad in ('NORMAL', 'URGENTE'));

-- 2. Criterios: solo Urgente queda activo; los demás se conservan inactivos como historial
update public.criterios_prioridad set activo = false
 where prioridad <> 'URGENTE' and activo;
alter table public.criterios_prioridad add constraint criterios_prioridad_solo_urgente
  check (prioridad = 'URGENTE' or not activo);

-- 3. Validación al enviar: solo Urgente exige criterio, justificación, impacto y respaldo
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

  if new.prioridad <> 'URGENTE' then
    new.tipo_compra := coalesce(new.tipo_compra, (select tipo_compra_defecto from public.categorias_compra where id = new.categoria_id));
    if new.tipo_compra is null then
      raise exception 'Indique el tipo de compra: recurrente, no recurrente o urgente';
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
      case when new.prioridad = 'URGENTE' then 'urgente' when new.tipo_compra = 'RECURRENTE' then 'recurrente' else 'no recurrente' end,
      to_char(v_min, 'DD/MM/YYYY');
  end if;
  new.fecha_minima := v_min;
  return new;
end;
$$;
