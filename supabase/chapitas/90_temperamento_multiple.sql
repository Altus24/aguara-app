-- Temperamento múltiple: valores separados por coma (orden del catálogo en app).
-- Requiere 32_mascota_temperamento.sql.

begin;

create or replace function public.temperamentos_validos(p text)
returns boolean
language sql
immutable
as $$
  select case
    when p is null then true
    when btrim(p) = '' then false
    else coalesce((
      select
        bool_and(trim(x) in ('Agresivo', 'Asustadizo', 'Nervioso', 'Tranquilo', 'Amigable'))
        and count(*) = count(distinct trim(x))
        and count(*) >= 1
      from unnest(string_to_array(p, ',')) as x
      where trim(x) <> ''
    ), false)
  end;
$$;

alter table public.mascotas drop constraint if exists mascotas_temperamento_check;
alter table public.mascotas
  add constraint mascotas_temperamento_check
  check (public.temperamentos_validos(temperamento));

alter table public.clinica_pacientes drop constraint if exists clinica_pacientes_temperamento_check;
alter table public.clinica_pacientes
  add constraint clinica_pacientes_temperamento_check
  check (public.temperamentos_validos(temperamento));

comment on column public.mascotas.temperamento is
  'Uno o más: Agresivo, Asustadizo, Nervioso, Tranquilo, Amigable (separados por coma)';

comment on column public.clinica_pacientes.temperamento is
  'Uno o más: Agresivo, Asustadizo, Nervioso, Tranquilo, Amigable (separados por coma)';

notify pgrst, 'reload schema';

commit;
