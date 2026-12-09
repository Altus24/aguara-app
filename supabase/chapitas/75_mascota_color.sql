-- Color / pelaje en ficha Aguará (mascotas).
-- clinica_pacientes ya tiene color desde 11_clinica_operativa.sql.

begin;

alter table public.mascotas
  add column if not exists color text;

comment on column public.mascotas.color is
  'Color o pelaje de la mascota (texto libre).';

notify pgrst, 'reload schema';

commit;
