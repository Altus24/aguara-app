-- Acceso / suscripción de clínicas + registro de pagos de plan.
-- NOTA: public.clinica_pagos ya existe (cobros a clientes en 11_clinica_operativa.sql).
-- Esta migración usa public.clinica_suscripcion_pagos para no chocar.
-- Al aprobar: 1 mes gratis (acceso_hasta). Vencido → solo lectura.
-- Requiere 10_clinicas.sql y 51_clinica_registro_aprobacion.sql.

begin;

alter table public.clinicas
  add column if not exists acceso_hasta timestamptz;

comment on column public.clinicas.acceso_hasta is
  'Fin del acceso completo. NULL + aprobada = ilimitado (legado/admin). Vencido = solo lectura.';

create table if not exists public.clinica_suscripcion_pagos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  monto numeric(12, 2),
  moneda text not null default 'ARS',
  periodo_dias integer not null default 30,
  pagado_en timestamptz not null default now(),
  acceso_desde timestamptz,
  acceso_hasta timestamptz,
  nota text,
  creado_en timestamptz not null default now()
);

create index if not exists clinica_suscripcion_pagos_clinica_id_idx
  on public.clinica_suscripcion_pagos (clinica_id, pagado_en desc);

comment on table public.clinica_suscripcion_pagos is
  'Pagos de suscripción / acceso de clínicas (registro manual desde superadmin).';

-- RLS abierto (misma política temporal que el resto del esquema chapitas).
alter table public.clinica_suscripcion_pagos enable row level security;
drop policy if exists clinica_suscripcion_pagos_all_public on public.clinica_suscripcion_pagos;
create policy clinica_suscripcion_pagos_all_public
  on public.clinica_suscripcion_pagos
  for all to public
  using (true)
  with check (true);

commit;
