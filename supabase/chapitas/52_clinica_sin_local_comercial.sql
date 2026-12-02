-- Clínicas sin local comercial (atención a domicilio).
-- Requiere 10_clinicas.sql. La dirección puede quedar vacía.

begin;

alter table public.clinicas
  add column if not exists sin_local_comercial boolean not null default false;

comment on column public.clinicas.sin_local_comercial is
  'True si la clínica no tiene local y ofrece servicio a domicilio; direccion puede estar vacía.';

commit;
