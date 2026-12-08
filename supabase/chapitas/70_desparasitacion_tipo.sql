-- Tipo de desparasitación: interna | externa | ambas
-- Requiere 11_clinica_operativa.sql.
-- 68_tutor_desparasitaciones.sql es opcional: si no existe la tabla tutor, se omite.

begin;

alter table public.clinica_desparasitaciones
  add column if not exists tipo text;

-- Backfill desde registros viejos donde “producto” era el tipo del catálogo.
update public.clinica_desparasitaciones
set tipo = case lower(btrim(producto))
  when 'interna' then 'interna'
  when 'externa' then 'externa'
  when 'ambas' then 'ambas'
  when 'interna y externa' then 'ambas'
  else tipo
end
where tipo is null;

alter table public.clinica_desparasitaciones
  drop constraint if exists clinica_desparasitaciones_tipo_check;

alter table public.clinica_desparasitaciones
  add constraint clinica_desparasitaciones_tipo_check
  check (tipo is null or tipo in ('interna', 'externa', 'ambas'));

comment on column public.clinica_desparasitaciones.tipo is
  'interna | externa | ambas';

-- Tutor: solo si ya corrieron 68_tutor_desparasitaciones.sql
do $$
begin
  if to_regclass('public.tutor_desparasitaciones') is null then
    return;
  end if;

  alter table public.tutor_desparasitaciones
    add column if not exists tipo text;

  update public.tutor_desparasitaciones
  set tipo = case lower(btrim(producto))
    when 'interna' then 'interna'
    when 'externa' then 'externa'
    when 'ambas' then 'ambas'
    when 'interna y externa' then 'ambas'
    else tipo
  end
  where tipo is null;

  alter table public.tutor_desparasitaciones
    drop constraint if exists tutor_desparasitaciones_tipo_check;

  alter table public.tutor_desparasitaciones
    add constraint tutor_desparasitaciones_tipo_check
    check (tipo is null or tipo in ('interna', 'externa', 'ambas'));

  comment on column public.tutor_desparasitaciones.tipo is
    'interna | externa | ambas';
end $$;

notify pgrst, 'reload schema';

commit;
