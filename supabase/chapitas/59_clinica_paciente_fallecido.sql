-- Paciente clínico: marcar como fallecido desde la ficha de la clínica.
alter table public.clinica_pacientes
  add column if not exists fallecido boolean not null default false;

alter table public.clinica_pacientes
  add column if not exists fallecido_desde timestamptz;

create index if not exists clinica_pacientes_fallecido_idx
  on public.clinica_pacientes (fallecido)
  where fallecido = true;

comment on column public.clinica_pacientes.fallecido is
  'Paciente marcado como fallecido por la clínica';

notify pgrst, 'reload schema';
