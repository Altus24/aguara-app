-- Estado "mascota fallecida" (marcado por el tutor desde la ficha).
alter table public.mascotas
  add column if not exists fallecido boolean not null default false;

alter table public.mascotas
  add column if not exists fallecido_desde timestamptz;

create index if not exists mascotas_fallecido_idx
  on public.mascotas (fallecido)
  where fallecido = true;

notify pgrst, 'reload schema';
