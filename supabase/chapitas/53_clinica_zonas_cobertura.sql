-- Zonas de cobertura (departamentos) para clínicas a domicilio.
-- Requiere 10_clinicas.sql y 52_clinica_sin_local_comercial.sql.

begin;

alter table public.clinicas
  add column if not exists zonas_cobertura text[] not null default '{}'::text[];

comment on column public.clinicas.zonas_cobertura is
  'Departamentos de cobertura cuando sin_local_comercial = true (servicio a domicilio).';

commit;
