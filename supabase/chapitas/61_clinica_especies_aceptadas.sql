-- Especies que acepta la clínica.
-- Requiere 10_clinicas.sql.

begin;

alter table public.clinicas
  add column if not exists especies_aceptadas text[] not null default '{}'::text[];

alter table public.clinicas
  add column if not exists especies_otros text;

comment on column public.clinicas.especies_aceptadas is
  'Códigos de especies que atiende la clínica: canino, felino, equinos, no_convencionales, otros.';

comment on column public.clinicas.especies_otros is
  'Detalle libre de especies cuando especies_aceptadas incluye "otros".';

notify pgrst, 'reload schema';

commit;
