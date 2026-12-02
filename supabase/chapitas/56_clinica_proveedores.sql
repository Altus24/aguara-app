-- Proveedores de inventario y vínculo con productos.
create table if not exists public.clinica_proveedores (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nombre text not null,
  direccion text,
  telefono text,
  sitio_web text,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  constraint clinica_proveedores_nombre_not_blank check (char_length(btrim(nombre)) >= 2)
);

create index if not exists clinica_proveedores_clinica_id_idx
  on public.clinica_proveedores (clinica_id);

alter table public.clinica_productos
  add column if not exists proveedor_id uuid references public.clinica_proveedores (id) on delete set null;

create index if not exists clinica_productos_proveedor_id_idx
  on public.clinica_productos (proveedor_id);

alter table public.clinica_proveedores enable row level security;

drop policy if exists "clinica_proveedores_all_public" on public.clinica_proveedores;
create policy "clinica_proveedores_all_public"
on public.clinica_proveedores for all to public using (true) with check (true);

grant select, insert, update, delete on public.clinica_proveedores to anon, authenticated;

comment on table public.clinica_proveedores is
  'Proveedores de stock de la clínica';
comment on column public.clinica_productos.proveedor_id is
  'Proveedor habitual del producto (para pedidos sugeridos)';
