-- Número de sistema único por mascota (independiente de chapita QR).
-- Formato: AG-000001, AG-000002, …

begin;

create sequence if not exists public.mascota_nro_sistema_seq
  as bigint
  start with 1
  increment by 1
  minvalue 1
  no maxvalue
  cache 1;

create or replace function public.next_mascota_nro_sistema()
returns text
language sql
volatile
as $$
  select 'AG-' || lpad(nextval('public.mascota_nro_sistema_seq')::text, 6, '0');
$$;

alter table public.mascotas
  add column if not exists nro_sistema text;

alter table public.clinica_pacientes
  add column if not exists nro_sistema text;

-- Backfill mascotas existentes (orden de creación).
do $$
declare
  r record;
  v_nro text;
  v_max bigint := 0;
begin
  for r in
    select id
    from public.mascotas
    where nro_sistema is null
    order by creado_en nulls last, id
  loop
    v_nro := public.next_mascota_nro_sistema();
    update public.mascotas set nro_sistema = v_nro where id = r.id;
  end loop;

  select coalesce(
    max(nullif(regexp_replace(nro_sistema, '^AG-', ''), '')::bigint),
    0
  )
  into v_max
  from public.mascotas
  where nro_sistema ~ '^AG-[0-9]+$';

  if v_max > 0 then
    perform setval('public.mascota_nro_sistema_seq', v_max, true);
  end if;
end;
$$;

-- Pacientes clínicos: copiar desde mascota vinculada.
update public.clinica_pacientes cp
set nro_sistema = m.nro_sistema
from public.mascotas m
where cp.nro_sistema is null
  and m.nro_sistema is not null
  and (
    cp.mascota_chapita_id = m.id
    or cp.chapita_codigo = m.id
  );

-- Pacientes sin ficha Aguará: asignar número propio.
do $$
declare
  r record;
begin
  for r in
    select id
    from public.clinica_pacientes
    where nro_sistema is null
    order by creado_en nulls last, id
  loop
    update public.clinica_pacientes
    set nro_sistema = public.next_mascota_nro_sistema()
    where id = r.id;
  end loop;
end;
$$;

alter table public.mascotas
  alter column nro_sistema set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'mascotas_nro_sistema_unique'
  ) then
    -- DEFERRABLE: permite migrar DIG→chapita (insert + delete) en la misma tx.
    alter table public.mascotas
      add constraint mascotas_nro_sistema_unique unique (nro_sistema)
      deferrable initially deferred;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'mascotas_nro_sistema_format'
  ) then
    alter table public.mascotas
      add constraint mascotas_nro_sistema_format
      check (nro_sistema ~ '^AG-[0-9]{6,}$');
  end if;
end;
$$;

create index if not exists mascotas_nro_sistema_idx
  on public.mascotas (nro_sistema);

-- No unique: la misma mascota puede figurar en varias clínicas.
create index if not exists clinica_pacientes_nro_sistema_idx
  on public.clinica_pacientes (nro_sistema);

comment on column public.mascotas.nro_sistema is
  'Número de sistema Aguará (AG-000001). Independiente de la chapita QR.';
comment on column public.clinica_pacientes.nro_sistema is
  'Número de sistema Aguará denormalizado para búsqueda clínica.';

create or replace function public.mascotas_assign_nro_sistema()
returns trigger
language plpgsql
as $$
begin
  if new.nro_sistema is null or btrim(new.nro_sistema) = '' then
    new.nro_sistema := public.next_mascota_nro_sistema();
  else
    new.nro_sistema := upper(btrim(new.nro_sistema));
  end if;
  return new;
end;
$$;

drop trigger if exists mascotas_assign_nro_sistema_bi on public.mascotas;
create trigger mascotas_assign_nro_sistema_bi
  before insert on public.mascotas
  for each row
  execute function public.mascotas_assign_nro_sistema();

create or replace function public.clinica_pacientes_assign_nro_sistema()
returns trigger
language plpgsql
as $$
declare
  v_from_mascota text;
  v_code text;
begin
  if new.nro_sistema is not null and btrim(new.nro_sistema) <> '' then
    new.nro_sistema := upper(btrim(new.nro_sistema));
    return new;
  end if;

  v_code := coalesce(nullif(btrim(new.mascota_chapita_id), ''), nullif(btrim(new.chapita_codigo), ''));
  if v_code is not null then
    select m.nro_sistema into v_from_mascota
    from public.mascotas m
    where m.id = v_code
    limit 1;
  end if;

  new.nro_sistema := coalesce(v_from_mascota, public.next_mascota_nro_sistema());
  return new;
end;
$$;

drop trigger if exists clinica_pacientes_assign_nro_sistema_bi on public.clinica_pacientes;
create trigger clinica_pacientes_assign_nro_sistema_bi
  before insert on public.clinica_pacientes
  for each row
  execute function public.clinica_pacientes_assign_nro_sistema();

-- Al vincular DIG → chapita física, conservar el mismo nro_sistema.
create or replace function public.vincular_chapita_a_mascota_digital(
  p_tutor_id uuid,
  p_mascota_digital_id text,
  p_chapita_id text
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_digital text := btrim(p_mascota_digital_id);
  v_chapita text := btrim(p_chapita_id);
  v_row public.mascotas%rowtype;
  v_new public.mascotas%rowtype;
  v_nro text;
begin
  if p_tutor_id is null or v_digital is null or v_chapita is null then
    raise exception 'Faltan datos para vincular la chapita.';
  end if;

  if v_digital !~ '^DIG-[a-f0-9]{12}$' then
    raise exception 'La mascota no es digital (sin chapita).';
  end if;

  if v_chapita ~ '^DIG-' then
    raise exception 'El código no es una chapita física válida.';
  end if;

  select * into v_row
  from public.mascotas
  where id = v_digital
    and tutor_id = p_tutor_id;

  if not found then
    raise exception 'No encontramos esa mascota digital para este tutor.';
  end if;

  if not public.chapita_disponible_para_activar(v_chapita) then
    raise exception 'Esa chapita no está disponible (ya usada o no registrada).';
  end if;

  v_nro := v_row.nro_sistema;

  insert into public.mascotas (
    id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento,
    fecha_nacimiento, peso, nro_chip, enfermedad, medicacion, datos_adicionales,
    foto_url, nombre_dueno, email_tutor, telefono_contacto, telefono_secundario, qr_svg,
    nro_sistema, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion,
    clinica_ref_telefono, perdida, perdida_desde, fallecido, fallecido_desde
  )
  values (
    v_chapita,
    v_row.tutor_id,
    v_row.nombre_mascota,
    v_row.especie,
    v_row.raza,
    v_row.sexo,
    v_row.castrado,
    v_row.temperamento,
    v_row.fecha_nacimiento,
    v_row.peso,
    v_row.nro_chip,
    v_row.enfermedad,
    v_row.medicacion,
    v_row.datos_adicionales,
    v_row.foto_url,
    v_row.nombre_dueno,
    v_row.email_tutor,
    v_row.telefono_contacto,
    v_row.telefono_secundario,
    null,
    v_nro,
    v_row.clinica_cabecera_id,
    v_row.clinica_ref_nombre,
    v_row.clinica_ref_direccion,
    v_row.clinica_ref_telefono,
    v_row.perdida,
    v_row.perdida_desde,
    v_row.fallecido,
    v_row.fallecido_desde
  )
  returning * into v_new;

  if to_regclass('public.tutor_vacunas') is not null then
    execute 'update public.tutor_vacunas set mascota_id = $1 where mascota_id = $2'
      using v_chapita, v_digital;
  end if;

  if to_regclass('public.tutor_tratamientos') is not null then
    execute 'update public.tutor_tratamientos set mascota_id = $1 where mascota_id = $2'
      using v_chapita, v_digital;
  end if;

  if to_regclass('public.tutor_recordatorios') is not null then
    execute 'update public.tutor_recordatorios set mascota_id = $1 where mascota_id = $2'
      using v_chapita, v_digital;
  end if;

  if to_regclass('public.clinica_pacientes') is not null then
    execute
      'update public.clinica_pacientes
       set mascota_chapita_id = $1, chapita_codigo = $1, nro_sistema = coalesce($3, nro_sistema)
       where mascota_chapita_id = $2 or chapita_codigo = $2'
      using v_chapita, v_digital, v_nro;
  end if;

  delete from public.mascotas where id = v_digital;

  return json_build_object(
    'ok', true,
    'mascota_id', v_new.id,
    'nro_sistema', v_new.nro_sistema,
    'nombre', v_new.nombre_mascota
  );
end;
$$;

grant execute on function public.next_mascota_nro_sistema() to anon, authenticated;
grant execute on function public.vincular_chapita_a_mascota_digital(uuid, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

commit;
