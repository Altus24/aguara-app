-- Vincula archivos de ficha a un turno (p. ej. orden médica del tutor).
alter table public.clinica_archivos
  add column if not exists cita_id uuid references public.clinica_citas (id) on delete set null;

create index if not exists clinica_archivos_cita_idx
  on public.clinica_archivos (cita_id)
  where cita_id is not null;

comment on column public.clinica_archivos.cita_id is
  'Turno asociado (orden médica u otros adjuntos del tutor al sacar turno).';
