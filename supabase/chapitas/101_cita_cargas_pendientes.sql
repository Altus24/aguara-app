-- Vacunación / desparasitación que se dejó para cargar después en un turno.
-- Requiere 11_clinica_operativa.sql.

begin;

alter table public.clinica_citas
  add column if not exists cargas_pendientes text[] not null default '{}';

comment on column public.clinica_citas.cargas_pendientes is
  'Registros del turno pendientes de carga: vacunacion, desparasitacion.';

notify pgrst, 'reload schema';

commit;
