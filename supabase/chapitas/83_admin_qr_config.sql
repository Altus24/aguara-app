-- Config compartida del superadmin: estilo QR, plantillas y cantidades por tirada.
-- Antes vivía en localStorage (cada PC veía datos distintos).
-- Requiere is_superadmin() (02_admin_qr.sql).

begin;

create table if not exists public.admin_qr_config (
  id int primary key default 1 check (id = 1),
  config jsonb not null default '{}'::jsonb,
  actualizado_en timestamptz not null default now()
);

comment on table public.admin_qr_config is
  'Singleton: estilo QR activo, plantillas y config de tiradas del panel superadmin.';

insert into public.admin_qr_config (id, config)
values (1, '{}'::jsonb)
on conflict (id) do nothing;

alter table public.admin_qr_config enable row level security;

drop policy if exists "admin_qr_config_admin_all" on public.admin_qr_config;
create policy "admin_qr_config_admin_all"
on public.admin_qr_config
for all
to authenticated
using (public.is_superadmin())
with check (public.is_superadmin());

notify pgrst, 'reload schema';

commit;
