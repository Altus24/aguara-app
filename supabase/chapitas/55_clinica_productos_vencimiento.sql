-- Inventario: fecha de vencimiento y días de anticipación para alerta.
alter table public.clinica_productos
  add column if not exists fecha_vencimiento date;

alter table public.clinica_productos
  add column if not exists dias_alerta_vencimiento integer not null default 30
    check (dias_alerta_vencimiento >= 0);

comment on column public.clinica_productos.fecha_vencimiento is
  'Fecha de vencimiento del lote/producto (opcional)';
comment on column public.clinica_productos.dias_alerta_vencimiento is
  'Días antes del vencimiento para mostrar alerta de próximo vencimiento';
