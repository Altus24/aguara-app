-- Snapshot del plan vacunatorio por paciente de clínica.
-- El default editable en Configuración (clinica_esquema_vacunacion) solo aplica a
-- pacientes nuevos; los existentes conservan el esquema congelado acá.
-- Requiere 11_clinica_operativa.sql y 84_clinica_esquema_vacunacion.sql.

begin;

alter table public.clinica_pacientes
  add column if not exists esquema_vacunacion jsonb;

comment on column public.clinica_pacientes.esquema_vacunacion is
  'Snapshot del plan vacunatorio (cachorro+adulto) al alta o al congelar. Si es null, la app congela el esquema vigente de la clínica.';

notify pgrst, 'reload schema';

commit;
