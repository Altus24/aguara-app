-- Auth real para tutores y clínicas: vínculo con auth.users.
-- Ejecutar en Supabase → SQL Editor.
-- Las fichas existentes quedan con auth_user_id NULL hasta que creen contraseña o entren con Google.

begin;

alter table public.tutores
  add column if not exists auth_user_id uuid unique references auth.users (id) on delete set null;

alter table public.clinicas
  add column if not exists auth_user_id uuid unique references auth.users (id) on delete set null;

create index if not exists tutores_auth_user_id_idx
  on public.tutores (auth_user_id)
  where auth_user_id is not null;

create index if not exists clinicas_auth_user_id_idx
  on public.clinicas (auth_user_id)
  where auth_user_id is not null;

comment on column public.tutores.auth_user_id is
  'Usuario de Supabase Auth vinculado. NULL = ficha aún en transición (login temporal).';
comment on column public.clinicas.auth_user_id is
  'Usuario de Supabase Auth vinculado. NULL = ficha aún en transición (login temporal).';

-- Un email nuevo no puede ser tutor y clínica a la vez.
-- Las cuentas duales que ya existían siguen pudiendo iniciar sesión según la pestaña.
create or replace function public.email_ocupado_otro_rol(p_email text, p_rol text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  email_norm text := lower(btrim(coalesce(p_email, '')));
  rol text := lower(btrim(coalesce(p_rol, '')));
begin
  if email_norm = '' or rol not in ('tutor', 'clinica') then
    return false;
  end if;

  if rol = 'tutor' then
    return exists (
      select 1 from public.clinicas c
      where lower(btrim(c.email)) = email_norm
    );
  end if;

  return exists (
    select 1 from public.tutores t
    where lower(btrim(t.email)) = email_norm
  );
end;
$$;

revoke all on function public.email_ocupado_otro_rol(text, text) from public;
grant execute on function public.email_ocupado_otro_rol(text, text) to anon, authenticated;

-- Vincula la ficha del tutor autenticado. El email del JWT tiene que coincidir.
create or replace function public.vincular_tutor_auth()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  email_norm text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
  t public.tutores%rowtype;
begin
  if uid is null then
    raise exception 'Tenés que iniciar sesión.';
  end if;
  if email_norm = '' then
    raise exception 'La cuenta no tiene email.';
  end if;

  select * into t
  from public.tutores
  where auth_user_id = uid
  limit 1;

  if found then
    return json_build_object('id', t.id, 'email', t.email, 'auth_user_id', t.auth_user_id);
  end if;

  select * into t
  from public.tutores
  where lower(btrim(email)) = email_norm
  limit 1;

  if not found then
    return json_build_object('id', null, 'email', email_norm, 'auth_user_id', uid);
  end if;

  if t.auth_user_id is not null and t.auth_user_id <> uid then
    raise exception 'Esa ficha de tutor ya está vinculada a otra cuenta.';
  end if;

  update public.tutores
  set auth_user_id = uid
  where id = t.id
    and (auth_user_id is null or auth_user_id = uid);

  return json_build_object('id', t.id, 'email', t.email, 'auth_user_id', uid);
end;
$$;

revoke all on function public.vincular_tutor_auth() from public;
grant execute on function public.vincular_tutor_auth() to authenticated;

create or replace function public.vincular_clinica_auth()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  email_norm text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
  c public.clinicas%rowtype;
begin
  if uid is null then
    raise exception 'Tenés que iniciar sesión.';
  end if;
  if email_norm = '' then
    raise exception 'La cuenta no tiene email.';
  end if;

  select * into c
  from public.clinicas
  where auth_user_id = uid
  limit 1;

  if found then
    return json_build_object('id', c.id, 'email', c.email, 'auth_user_id', c.auth_user_id);
  end if;

  select * into c
  from public.clinicas
  where lower(btrim(email)) = email_norm
  limit 1;

  if not found then
    return json_build_object('id', null, 'email', email_norm, 'auth_user_id', uid);
  end if;

  if c.auth_user_id is not null and c.auth_user_id <> uid then
    raise exception 'Esa ficha de clínica ya está vinculada a otra cuenta.';
  end if;

  update public.clinicas
  set auth_user_id = uid
  where id = c.id
    and (auth_user_id is null or auth_user_id = uid);

  return json_build_object('id', c.id, 'email', c.email, 'auth_user_id', uid);
end;
$$;

revoke all on function public.vincular_clinica_auth() from public;
grant execute on function public.vincular_clinica_auth() to authenticated;

-- Lectura puntual del vínculo (sin exponer de más el resto de columnas nuevas en selects viejos).
create or replace function public.tutor_auth_estado(p_email text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  email_norm text := lower(btrim(coalesce(p_email, '')));
  t public.tutores%rowtype;
begin
  if email_norm = '' then
    return json_build_object('existe', false);
  end if;

  select * into t
  from public.tutores
  where lower(btrim(email)) = email_norm
  limit 1;

  if not found then
    return json_build_object('existe', false);
  end if;

  return json_build_object(
    'existe', true,
    'id', t.id,
    'tiene_auth', t.auth_user_id is not null
  );
end;
$$;

revoke all on function public.tutor_auth_estado(text) from public;
grant execute on function public.tutor_auth_estado(text) to anon, authenticated;

create or replace function public.clinica_auth_estado(p_email text)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  email_norm text := lower(btrim(coalesce(p_email, '')));
  c public.clinicas%rowtype;
begin
  if email_norm = '' then
    return json_build_object('existe', false);
  end if;

  select * into c
  from public.clinicas
  where lower(btrim(email)) = email_norm
  limit 1;

  if not found then
    return json_build_object('existe', false);
  end if;

  return json_build_object(
    'existe', true,
    'id', c.id,
    'tiene_auth', c.auth_user_id is not null
  );
end;
$$;

revoke all on function public.clinica_auth_estado(text) from public;
grant execute on function public.clinica_auth_estado(text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
