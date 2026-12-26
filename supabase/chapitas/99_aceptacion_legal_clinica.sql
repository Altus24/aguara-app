-- Aceptación de Términos y Política de Privacidad para clínicas.
-- Ejecutar en Supabase → SQL Editor, ANTES de publicar las casillas de registro de clínica.
-- Requiere 10_clinicas.sql y 96_aceptacion_legal.sql (mismo criterio de versión/fecha).
--
-- clinicas.terms_version / accepted_at: última versión aceptada.
-- clinica_aceptaciones_legales: historial (no se borra aunque se elimine la clínica).
-- La fecha y hora siempre las pone la base, no el navegador.

begin;

alter table public.clinicas
  add column if not exists terms_version text,
  add column if not exists accepted_at timestamptz;

comment on column public.clinicas.terms_version is
  'Versión de Términos y Privacidad aceptada (ej. v1.0). NULL = nunca aceptó.';
comment on column public.clinicas.accepted_at is
  'Momento de la aceptación, fijado por la base.';

create table if not exists public.clinica_aceptaciones_legales (
  id uuid primary key default gen_random_uuid(),
  -- Sin FK a propósito: la prueba tiene que sobrevivir al borrado de la ficha.
  clinica_id uuid not null,
  email text not null,
  auth_user_id uuid,
  terms_version text not null,
  accepted_at timestamptz not null default now()
);

create index if not exists clinica_aceptaciones_legales_clinica_idx
  on public.clinica_aceptaciones_legales (clinica_id);

-- Sin políticas ni grants: desde la app no se puede leer, editar ni borrar.
alter table public.clinica_aceptaciones_legales enable row level security;
revoke all on public.clinica_aceptaciones_legales from anon, authenticated;

create or replace function public.clinicas_fijar_aceptacion()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.accepted_at := case when new.terms_version is null then null else now() end;
  elsif new.terms_version is not null and new.terms_version is distinct from old.terms_version then
    new.accepted_at := now();
  else
    -- Una aceptación ya registrada no se puede borrar ni cambiar de fecha.
    new.terms_version := old.terms_version;
    new.accepted_at := old.accepted_at;
  end if;
  return new;
end;
$$;

create or replace function public.clinicas_log_aceptacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.terms_version is not null
     and (tg_op = 'INSERT' or new.terms_version is distinct from old.terms_version) then
    insert into public.clinica_aceptaciones_legales
      (clinica_id, email, auth_user_id, terms_version, accepted_at)
    values
      (new.id, new.email, auth.uid(), new.terms_version, new.accepted_at);
  end if;
  return null;
end;
$$;

drop trigger if exists clinicas_fijar_aceptacion on public.clinicas;
create trigger clinicas_fijar_aceptacion
before insert or update on public.clinicas
for each row execute function public.clinicas_fijar_aceptacion();

drop trigger if exists clinicas_log_aceptacion on public.clinicas;
create trigger clinicas_log_aceptacion
after insert or update on public.clinicas
for each row execute function public.clinicas_log_aceptacion();

commit;

notify pgrst, 'reload schema';
