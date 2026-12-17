-- Vigencia de desparasitación (días) personalizable por mascota / paciente.
-- Default en app: 90. Requiere 01 (mascotas) y 11 (clinica_pacientes).

begin;

alter table public.clinica_pacientes
  add column if not exists desparasitacion_vigencia_dias integer;

alter table public.clinica_pacientes
  drop constraint if exists clinica_pacientes_desparasitacion_vigencia_dias_check;

alter table public.clinica_pacientes
  add constraint clinica_pacientes_desparasitacion_vigencia_dias_check
  check (
    desparasitacion_vigencia_dias is null
    or (desparasitacion_vigencia_dias >= 1 and desparasitacion_vigencia_dias <= 730)
  );

comment on column public.clinica_pacientes.desparasitacion_vigencia_dias is
  'Días de vigencia al calcular próxima desparasitación. Null = default app (90).';

alter table public.mascotas
  add column if not exists desparasitacion_vigencia_dias integer;

alter table public.mascotas
  drop constraint if exists mascotas_desparasitacion_vigencia_dias_check;

alter table public.mascotas
  add constraint mascotas_desparasitacion_vigencia_dias_check
  check (
    desparasitacion_vigencia_dias is null
    or (desparasitacion_vigencia_dias >= 1 and desparasitacion_vigencia_dias <= 730)
  );

comment on column public.mascotas.desparasitacion_vigencia_dias is
  'Días de vigencia al calcular próxima desparasitación. Null = default app (90).';

notify pgrst, 'reload schema';

commit;
