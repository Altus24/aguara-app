-- Especialidades que ofrece la clínica (catálogo multi-selección).
-- Requiere 10_clinicas.sql.

begin;

alter table public.clinicas
  add column if not exists especialidades text[] not null default '{}'::text[];

comment on column public.clinicas.especialidades is
  'Especialidades / servicios que ofrece la clínica (catálogo + valores libres).';

notify pgrst, 'reload schema';

commit;
