-- Configuración del ecommerce (precios, talles, envío, pagos, QR de pago).
-- Lectura pública para /comprar; escritura solo superadmin.

create table if not exists public.ecommerce_config (
  id int primary key default 1 check (id = 1),
  config jsonb not null default '{}'::jsonb,
  actualizado_en timestamptz not null default now()
);

comment on table public.ecommerce_config is
  'Singleton de configuración del ecommerce Aguará (precios, talles, envío, métodos de pago, QR).';

insert into public.ecommerce_config (id, config)
values (1, '{}'::jsonb)
on conflict (id) do nothing;

alter table public.ecommerce_config enable row level security;

drop policy if exists "ecommerce_config_public_read" on public.ecommerce_config;
create policy "ecommerce_config_public_read"
on public.ecommerce_config
for select
to public
using (true);

drop policy if exists "ecommerce_config_admin_write" on public.ecommerce_config;
create policy "ecommerce_config_admin_write"
on public.ecommerce_config
for all
to authenticated
using (public.is_superadmin())
with check (public.is_superadmin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ecommerce-assets',
  'ecommerce-assets',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ecommerce_assets_public_read" on storage.objects;
create policy "ecommerce_assets_public_read"
on storage.objects
for select
to public
using (bucket_id = 'ecommerce-assets');

drop policy if exists "ecommerce_assets_admin_insert" on storage.objects;
create policy "ecommerce_assets_admin_insert"
on storage.objects
for insert
to authenticated
with check (bucket_id = 'ecommerce-assets' and public.is_superadmin());

drop policy if exists "ecommerce_assets_admin_update" on storage.objects;
create policy "ecommerce_assets_admin_update"
on storage.objects
for update
to authenticated
using (bucket_id = 'ecommerce-assets' and public.is_superadmin())
with check (bucket_id = 'ecommerce-assets' and public.is_superadmin());

drop policy if exists "ecommerce_assets_admin_delete" on storage.objects;
create policy "ecommerce_assets_admin_delete"
on storage.objects
for delete
to authenticated
using (bucket_id = 'ecommerce-assets' and public.is_superadmin());

notify pgrst, 'reload schema';
