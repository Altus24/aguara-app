-- Notas internas del paciente: solo la clínica dueña de la fila.
-- No van al tutor ni se copian/transfieren a otras clínicas.
alter table public.clinica_pacientes
  add column if not exists notas_internas text;

comment on column public.clinica_pacientes.notas_internas is
  'Notas internas de la clínica. No visibles para el tutor ni transferibles a otras clínicas.';

notify pgrst, 'reload schema';
