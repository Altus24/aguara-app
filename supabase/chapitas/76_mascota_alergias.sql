-- Alergias en ficha Aguará (mascotas), al mismo nivel que clinica_pacientes.alergias.

begin;

alter table public.mascotas
  add column if not exists alergias text;

comment on column public.mascotas.alergias is
  'Alergias declaradas de la mascota (texto libre).';

notify pgrst, 'reload schema';

commit;
