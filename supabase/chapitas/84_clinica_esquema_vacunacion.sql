-- Esquemas de vacunación por clínica (cachorro/adulto × perro/gato).
-- Si no hay fila para una clínica, la app usa el default Aguará en código.
-- Requiere 10_clinicas.sql.

begin;

create table if not exists public.clinica_esquema_vacunacion (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  especie text not null check (especie in ('perro', 'gato')),
  etapa text not null check (etapa in ('cachorro', 'adulto')),
  inicio_dias int,
  inicio_label text,
  items jsonb not null default '[]'::jsonb,
  actualizado_en timestamptz not null default now(),
  unique (clinica_id, especie, etapa)
);

comment on table public.clinica_esquema_vacunacion is
  'Plan vacunatorio editable por clínica (serie cachorro/gatito y refuerzos adultos).';

comment on column public.clinica_esquema_vacunacion.items is
  'Lista ordenada: id, orden, grupo (serie|esencial|opcional), nombre, intervalo_dias, frecuencia_meses, nota, activo.';

create index if not exists clinica_esquema_vacunacion_clinica_idx
  on public.clinica_esquema_vacunacion (clinica_id);

alter table public.clinica_esquema_vacunacion enable row level security;

drop policy if exists "clinica_esquema_vacunacion_all_public"
  on public.clinica_esquema_vacunacion;
create policy "clinica_esquema_vacunacion_all_public"
on public.clinica_esquema_vacunacion
for all
using (true)
with check (true);

notify pgrst, 'reload schema';

commit;
