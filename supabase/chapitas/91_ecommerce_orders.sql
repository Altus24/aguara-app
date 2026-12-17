-- Órdenes de compra online (checkout Nave).
-- Escritura/lectura operativa vía service role en Route Handlers.
-- Sin insert/update públicos.

create table if not exists public.ecommerce_orders (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'rejected', 'cancelled')),
  talle_id text not null,
  entrega_id text not null,
  pago_id text not null,
  cantidad int not null default 1 check (cantidad > 0),
  subtotal numeric(12, 2) not null default 0,
  envio numeric(12, 2) not null default 0,
  total numeric(12, 2) not null default 0,
  currency text not null default 'ARS',
  nave_payment_id text,
  nave_order_ref text,
  checkout_url text,
  raw_webhook jsonb,
  metadata jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists ecommerce_orders_status_idx
  on public.ecommerce_orders (status);

create index if not exists ecommerce_orders_nave_payment_id_idx
  on public.ecommerce_orders (nave_payment_id)
  where nave_payment_id is not null;

comment on table public.ecommerce_orders is
  'Pedidos del ecommerce /comprar. Estado final confirmado por webhook de Nave.';

alter table public.ecommerce_orders enable row level security;

-- Sin policies de acceso público: solo service role / bypass RLS.

notify pgrst, 'reload schema';
