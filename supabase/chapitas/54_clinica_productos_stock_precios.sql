-- Inventario: stock mínimo para alerta, costo c/s IVA y % ganancia (precio venta = precio).
alter table public.clinica_productos
  add column if not exists stock_minimo integer not null default 3
    check (stock_minimo >= 0);

alter table public.clinica_productos
  add column if not exists precio_costo_sin_iva numeric(12, 2);

alter table public.clinica_productos
  add column if not exists precio_costo_con_iva numeric(12, 2);

alter table public.clinica_productos
  add column if not exists iva_porcentaje numeric(5, 2) not null default 21
    check (iva_porcentaje >= 0);

alter table public.clinica_productos
  add column if not exists ganancia_porcentaje numeric(8, 2);

comment on column public.clinica_productos.stock_minimo is
  'Umbral de alerta: stock bajo cuando stock <= stock_minimo';
comment on column public.clinica_productos.precio is
  'Precio de venta (puede calcularse desde costo con IVA + % ganancia)';
