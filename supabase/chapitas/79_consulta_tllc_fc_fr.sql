-- Signos clínicos en historia clínica: TLLC, FC, FR.
-- Requiere 11_clinica_operativa.sql.

begin;

alter table public.clinica_consultas
  add column if not exists tllc text;

alter table public.clinica_consultas
  add column if not exists fc numeric;

alter table public.clinica_consultas
  add column if not exists fr numeric;

comment on column public.clinica_consultas.tllc is
  'Tiempo de llenado capilar (texto libre, ej. <2 s).';

comment on column public.clinica_consultas.fc is
  'Frecuencia cardíaca (latidos por minuto).';

comment on column public.clinica_consultas.fr is
  'Frecuencia respiratoria (respiraciones por minuto).';

notify pgrst, 'reload schema';

commit;
