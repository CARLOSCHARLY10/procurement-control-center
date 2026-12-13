-- =============================================================================
-- Fase 8.1 — Personas a informar por correo y registro de los envíos del resumen
-- Aditiva: no modifica ni borra datos existentes.
-- =============================================================================

-- Correos de las personas a informar (máximo 10, formato válido, en minúsculas)
create or replace function app.correos_validos(p text[])
returns boolean
language sql immutable set search_path = ''
as $$
  select cardinality(p) <= 10
     and coalesce(bool_and(c ~ '^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' and length(c) <= 254), true)
  from unnest(p) c
$$;

alter table public.solicitudes
  add column correos_informar text[] not null default '{}'
    constraint solicitudes_correos_informar_check check (app.correos_validos(correos_informar));

grant insert (correos_informar) on public.solicitudes to authenticated;
grant update (correos_informar) on public.solicitudes to authenticated;

-- Registro inalterable de cada envío del resumen (trazabilidad: quién, cuándo, a quién y con qué resultado)
create table public.correos_resumen (
  id             uuid primary key default gen_random_uuid(),
  solicitud_id   uuid not null references public.solicitudes(id),
  destinatarios  text[] not null default '{}',
  rechazados     text[] not null default '{}',
  asunto         text not null check (length(asunto) between 1 and 200),
  estado         text not null check (estado in ('ENVIADO', 'PENDIENTE_CONFIGURACION', 'SIN_DESTINATARIOS', 'ERROR')),
  detalle        text check (length(detalle) <= 500),
  creado_por     uuid not null default auth.uid() references public.perfiles(id),
  creado_en      timestamptz not null default now()
);
create index correos_resumen_solicitud_idx on public.correos_resumen(solicitud_id);

alter table public.correos_resumen enable row level security;

-- Lo ve quien puede ver la solicitud
create policy correos_resumen_lectura on public.correos_resumen
  for select to authenticated using (app.puede_ver_solicitud(solicitud_id));

-- Solo el solicitante registra el envío de su propia solicitud ya enviada
create policy correos_resumen_registro on public.correos_resumen
  for insert to authenticated with check (
    creado_por = (select auth.uid())
    and exists (
      select 1 from public.solicitudes s
      where s.id = solicitud_id and s.solicitante_id = (select auth.uid()) and s.estado <> 'BORRADOR'
    )
  );

grant select, insert on public.correos_resumen to authenticated;
-- Sin update ni delete: el registro no se altera

create trigger auditar after insert on public.correos_resumen for each row execute function app.registrar_auditoria();
