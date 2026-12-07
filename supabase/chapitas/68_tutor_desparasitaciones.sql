-- Desparasitaciones cargadas manualmente por el tutor.
-- Requiere 09_tutores.sql (+ 11 clínica opcional para paciente_id).

begin;

create table if not exists public.tutor_desparasitaciones (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.tutores (id) on delete cascade,
  mascota_id text references public.mascotas (id) on delete cascade,
  paciente_id uuid references public.clinica_pacientes (id) on delete set null,
  producto text not null,
  fecha date not null default current_date,
  proxima_fecha date,
  notas text,
  creado_en timestamptz not null default now(),
  constraint tutor_desparasitaciones_producto_not_blank check (char_length(btrim(producto)) >= 2),
  constraint tutor_desparasitaciones_vinculo check (mascota_id is not null or paciente_id is not null)
);

create index if not exists tutor_desparasitaciones_tutor_idx
  on public.tutor_desparasitaciones (tutor_id, fecha desc);

create index if not exists tutor_desparasitaciones_mascota_idx
  on public.tutor_desparasitaciones (mascota_id, fecha desc);

create index if not exists tutor_desparasitaciones_paciente_idx
  on public.tutor_desparasitaciones (paciente_id, fecha desc);

alter table public.tutor_desparasitaciones enable row level security;

drop policy if exists "tutor_desparasitaciones_all_public" on public.tutor_desparasitaciones;
create policy "tutor_desparasitaciones_all_public"
on public.tutor_desparasitaciones for all to public using (true) with check (true);

grant select, insert, update, delete on public.tutor_desparasitaciones to anon, authenticated;

notify pgrst, 'reload schema';

commit;
