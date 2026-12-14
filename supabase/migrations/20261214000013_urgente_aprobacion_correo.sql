-- =============================================================================
-- Fase 8.2 — Compras urgentes creadas con el asistente:
--   * nuevo tipo de documento «Aprobación de la gerencia» para los adjuntos;
--   * al enviar, deben tener al menos un correo a informar (el resumen se envía
--     obligatoriamente) y, si el solicitante declaró que ya tiene la aprobación
--     de la Gerencia General o Financiera, un adjunto clasificado como tal.
-- Aditiva: no modifica ni borra datos. Las solicitudes ya enviadas y las del
-- formulario anterior no cambian.
-- =============================================================================

-- 1. Tipo de documento «Aprobación de la gerencia» (se amplía la lista permitida)
alter table public.adjuntos drop constraint adjuntos_tipo_documento_check;
alter table public.adjuntos add constraint adjuntos_tipo_documento_check check (tipo_documento is null or tipo_documento in
  ('COTIZACION_REFERENCIA', 'FICHA_TECNICA', 'TERMINOS_REFERENCIA', 'FOTOGRAFIA', 'CONTRATO_ANTERIOR', 'RESPALDO_MONTO', 'APROBACION_GERENCIA', 'OTRO'));

-- 2. Validación al enviar una compra urgente del asistente
create or replace function app.validar_urgente_asistente()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not (old.estado = 'BORRADOR' and new.estado = 'EN_APROBACION' and new.prioridad = 'URGENTE' and new.origen = 'ASISTENTE') then
    return new;
  end if;
  if cardinality(new.correos_informar) = 0 then
    raise exception 'Compra urgente: indique al menos un correo de la Gerencia General o Financiera o de su jefatura; el resumen se envía obligatoriamente';
  end if;
  if coalesce(new.respuestas_asistente #>> '{estado,r,urg_aprobacion}', '') in ('GERENCIA_GENERAL', 'GERENCIA_FINANCIERA')
     and not exists (
       select 1 from public.adjuntos a
        where a.entidad = 'SOLICITUD' and a.registro_id = new.id and a.cargado and a.activo
          and a.tipo_documento = 'APROBACION_GERENCIA') then
    raise exception 'Compra urgente: adjunte la aprobación de la gerencia y clasifíquela como «Aprobación de la gerencia»';
  end if;
  -- La Jefatura de Compras deberá verificar ese documento antes de gestionar la compra
  if coalesce(new.respuestas_asistente #>> '{estado,r,urg_aprobacion}', '') in ('GERENCIA_GENERAL', 'GERENCIA_FINANCIERA') then
    new.aprobacion_gerencia_requiere_verificar := true;
  end if;
  return new;
end;
$$;
revoke all on function app.validar_urgente_asistente() from public;

create trigger validar_urgente_asistente before update of estado on public.solicitudes
  for each row execute function app.validar_urgente_asistente();

-- 3. Verificación de la aprobación por la Jefatura de Compras
--    El sistema no puede saber si un archivo es de verdad una aprobación: una
--    persona de Compras lo revisa y deja constancia (quién y cuándo). Hasta
--    entonces la solicitud no puede pasar a gestión (asignar comprador).
--    Solo aplica a las solicitudes enviadas desde esta versión (la marca se pone
--    al enviar); las ya existentes no cambian.
alter table public.solicitudes
  add column aprobacion_gerencia_requiere_verificar boolean not null default false,
  add column aprobacion_gerencia_verificada_por uuid references public.perfiles(id),
  add column aprobacion_gerencia_verificada_en  timestamptz;
-- Sin grant de insert/update: solo los disparadores y la función de verificación escriben estas columnas.

create or replace function public.solicitud_verificar_aprobacion(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  s public.solicitudes;
begin
  if not app.tiene_rol('JEFATURA') then
    raise exception 'Solo la Jefatura de Compras verifica la aprobación de la gerencia' using errcode = 'insufficient_privilege';
  end if;
  select * into s from public.solicitudes where id = p_id for update;
  if not found or not s.aprobacion_gerencia_requiere_verificar then
    raise exception 'Esta solicitud no requiere verificar una aprobación de la gerencia';
  end if;
  if s.estado not in ('EN_APROBACION', 'APROBADA') then
    raise exception 'Solo se verifica la aprobación de solicitudes enviadas y aún no gestionadas';
  end if;
  if s.aprobacion_gerencia_verificada_en is not null then
    return;
  end if;
  if not exists (
    select 1 from public.adjuntos a
     where a.entidad = 'SOLICITUD' and a.registro_id = s.id and a.cargado and a.activo
       and a.tipo_documento = 'APROBACION_GERENCIA') then
    raise exception 'La solicitud no tiene un adjunto clasificado como «Aprobación de la gerencia»';
  end if;
  update public.solicitudes
     set aprobacion_gerencia_verificada_por = auth.uid(), aprobacion_gerencia_verificada_en = now()
   where id = s.id;
  perform app.registrar_estado(s.id, s.estado, s.estado, 'VERIFICAR_APROBACION_GERENCIA',
    'Aprobación de la gerencia verificada por ' || coalesce((select nombre_completo from public.perfiles where id = auth.uid()), 'Jefatura de Compras'));
end;
$$;
revoke all on function public.solicitud_verificar_aprobacion(uuid) from public;
grant execute on function public.solicitud_verificar_aprobacion(uuid) to authenticated;

create or replace function app.exigir_aprobacion_verificada()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.estado = 'EN_GESTION' and old.estado is distinct from 'EN_GESTION'
     and new.aprobacion_gerencia_requiere_verificar and new.aprobacion_gerencia_verificada_en is null then
    raise exception 'Compra urgente: la Jefatura de Compras debe verificar la aprobación de la gerencia antes de gestionarla';
  end if;
  return new;
end;
$$;
revoke all on function app.exigir_aprobacion_verificada() from public;

create trigger exigir_aprobacion_verificada before update of estado on public.solicitudes
  for each row execute function app.exigir_aprobacion_verificada();
