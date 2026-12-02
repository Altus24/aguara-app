-- Categorías de inventario por clínica + vínculo en productos.
create table if not exists public.clinica_producto_categorias (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  nombre text not null,
  es_sistema boolean not null default false,
  creado_en timestamptz not null default now(),
  constraint clinica_producto_categorias_nombre_not_blank
    check (char_length(btrim(nombre)) >= 2),
  constraint clinica_producto_categorias_unique_nombre
    unique (clinica_id, nombre)
);

create index if not exists clinica_producto_categorias_clinica_id_idx
  on public.clinica_producto_categorias (clinica_id);

alter table public.clinica_productos
  add column if not exists categoria_id uuid
    references public.clinica_producto_categorias (id) on delete set null;

create index if not exists clinica_productos_categoria_id_idx
  on public.clinica_productos (categoria_id);

alter table public.clinica_producto_categorias enable row level security;

drop policy if exists "clinica_producto_categorias_all_public"
  on public.clinica_producto_categorias;
create policy "clinica_producto_categorias_all_public"
on public.clinica_producto_categorias for all to public using (true) with check (true);

grant select, insert, update, delete on public.clinica_producto_categorias to anon, authenticated;

comment on table public.clinica_producto_categorias is
  'Categorías de productos de inventario (Fármacos, Alimentos, etc.)';
comment on column public.clinica_productos.categoria_id is
  'Categoría del ítem de inventario';
