-- Aceptación de Términos y Política de Privacidad.
-- Ejecutar en Supabase → SQL Editor, ANTES de publicar el formulario con las casillas.
--
-- tutores.terms_version / accepted_at: última versión aceptada.
-- tutor_aceptaciones_legales: historial (no se borra aunque se elimine el tutor).
-- La fecha y hora siempre las pone la base, no el navegador.

begin;

alter table public.tutores
  add column if not exists terms_version text,
  add column if not exists accepted_at timestamptz;

comment on column public.tutores.terms_version is
  'Versión de Términos y Privacidad aceptada (ej. v1.0). NULL = nunca aceptó.';
comment on column public.tutores.accepted_at is
  'Momento de la aceptación, fijado por la base.';

create table if not exists public.tutor_aceptaciones_legales (
  id uuid primary key default gen_random_uuid(),
  -- Sin FK a propósito: la prueba tiene que sobrevivir al borrado de la ficha.
  tutor_id uuid not null,
  email text not null,
  auth_user_id uuid,
  terms_version text not null,
  accepted_at timestamptz not null default now()
);

create index if not exists tutor_aceptaciones_legales_tutor_idx
  on public.tutor_aceptaciones_legales (tutor_id);

-- Sin políticas ni grants: desde la app no se puede leer, editar ni borrar.
alter table public.tutor_aceptaciones_legales enable row level security;
revoke all on public.tutor_aceptaciones_legales from anon, authenticated;

create or replace function public.tutores_fijar_aceptacion()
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

create or replace function public.tutores_log_aceptacion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.terms_version is not null
     and (tg_op = 'INSERT' or new.terms_version is distinct from old.terms_version) then
    insert into public.tutor_aceptaciones_legales
      (tutor_id, email, auth_user_id, terms_version, accepted_at)
    values
      (new.id, new.email, auth.uid(), new.terms_version, new.accepted_at);
  end if;
  return null;
end;
$$;

drop trigger if exists tutores_fijar_aceptacion on public.tutores;
create trigger tutores_fijar_aceptacion
before insert or update on public.tutores
for each row execute function public.tutores_fijar_aceptacion();

drop trigger if exists tutores_log_aceptacion on public.tutores;
create trigger tutores_log_aceptacion
after insert or update on public.tutores
for each row execute function public.tutores_log_aceptacion();

commit;

notify pgrst, 'reload schema';
