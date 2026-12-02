-- Detalle libre cuando la clínica marca "Otros" en especies aceptadas.
-- Requiere 61_clinica_especies_aceptadas.sql.

begin;

alter table public.clinicas
  add column if not exists especies_otros text;

comment on column public.clinicas.especies_otros is
  'Detalle libre de especies cuando especies_aceptadas incluye "otros".';

notify pgrst, 'reload schema';

commit;
