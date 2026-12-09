-- Un tutor pide acceso a una mascota ya registrada por otro tutor (Red Aguará).
-- Al aceptar, el solicitante queda autorizado a verla en "Mis mascotas".

begin;

create table if not exists public.tutor_mascota_acceso (
  id uuid primary key default gen_random_uuid(),
  mascota_id text not null references public.mascotas (id) on delete cascade,
  titular_tutor_id uuid not null references public.tutores (id) on delete cascade,
  solicitante_tutor_id uuid not null references public.tutores (id) on delete cascade,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aceptada', 'rechazada', 'revocada')),
  mensaje text,
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz,
  constraint tutor_mascota_acceso_no_self check (titular_tutor_id <> solicitante_tutor_id)
);

create unique index if not exists tutor_mascota_acceso_pendiente_uidx
  on public.tutor_mascota_acceso (mascota_id, solicitante_tutor_id)
  where estado = 'pendiente';

create index if not exists tutor_mascota_acceso_titular_idx
  on public.tutor_mascota_acceso (titular_tutor_id, estado, creado_en desc);

create index if not exists tutor_mascota_acceso_solicitante_idx
  on public.tutor_mascota_acceso (solicitante_tutor_id, estado, creado_en desc);

-- Autorizaciones vigentes (tras aceptar).
create table if not exists public.mascota_tutores_acceso (
  mascota_id text not null references public.mascotas (id) on delete cascade,
  tutor_id uuid not null references public.tutores (id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (mascota_id, tutor_id)
);

create index if not exists mascota_tutores_acceso_tutor_idx
  on public.mascota_tutores_acceso (tutor_id);

alter table public.tutor_mascota_acceso enable row level security;
alter table public.mascota_tutores_acceso enable row level security;

drop policy if exists "tutor_mascota_acceso_all_public" on public.tutor_mascota_acceso;
create policy "tutor_mascota_acceso_all_public"
on public.tutor_mascota_acceso for all to public using (true) with check (true);

drop policy if exists "mascota_tutores_acceso_all_public" on public.mascota_tutores_acceso;
create policy "mascota_tutores_acceso_all_public"
on public.mascota_tutores_acceso for all to public using (true) with check (true);

grant select, insert, update, delete on public.tutor_mascota_acceso to anon, authenticated;
grant select, insert, update, delete on public.mascota_tutores_acceso to anon, authenticated;

comment on table public.tutor_mascota_acceso is
  'Solicitud de un tutor para acceder a una mascota de otro tutor en Red Aguará.';
comment on table public.mascota_tutores_acceso is
  'Tutores autorizados a ver una mascota además del titular (tutor_id en mascotas).';

notify pgrst, 'reload schema';

commit;
