-- Tras el registro con contraseña, la ficha todavía puede tener auth_user_id NULL
-- hasta el primer ingreso. El usuario de Auth ya existe: el email como contraseña
-- no tiene que seguir valiendo, y el vínculo tiene que encontrar la ficha aunque
-- el JWT no traiga el email.
-- Ejecutar en Supabase → SQL Editor (requiere 92).

begin;

create or replace function public.auth_email_usuario(p_uid uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(btrim(coalesce(u.email, '')))
  from auth.users u
  where u.id = p_uid
  limit 1;
$$;

revoke all on function public.auth_email_usuario(uuid) from public;

-- ¿Este email ya tiene un usuario de Auth que corresponde a este rol?
-- Si el usuario de Auth está vinculado solo al otro rol (cuenta dual vieja), no cuenta.
create or replace function public.auth_usuario_del_rol(p_email text, p_rol text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  email_norm text := lower(btrim(coalesce(p_email, '')));
  rol text := lower(btrim(coalesce(p_rol, '')));
  uid uuid;
begin
  if email_norm = '' or rol not in ('tutor', 'clinica') then
    return false;
  end if;

  select u.id into uid
  from auth.users u
  where lower(btrim(coalesce(u.email, ''))) = email_norm
  limit 1;

  if uid is null then
    return false;
  end if;

  if rol = 'clinica' then
    if exists (select 1 from public.clinicas c where c.auth_user_id = uid) then
      return true;
    end if;
    -- Auth creado en el alta de clínica, todavía sin vincular la ficha.
    return not exists (select 1 from public.tutores t where t.auth_user_id = uid);
  end if;

  if exists (select 1 from public.tutores t where t.auth_user_id = uid) then
    return true;
  end if;
  return not exists (select 1 from public.clinicas c where c.auth_user_id = uid);
end;
$$;

revoke all on function public.auth_usuario_del_rol(text, text) from public;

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
    email_norm := coalesce(public.auth_email_usuario(uid), '');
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
    email_norm := coalesce(public.auth_email_usuario(uid), '');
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
      or public.auth_usuario_del_rol(email_norm, 'tutor')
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
      or public.auth_usuario_del_rol(email_norm, 'clinica')
  );
end;
$$;

revoke all on function public.clinica_auth_estado(text) from public;
grant execute on function public.clinica_auth_estado(text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
