-- Vínculo de notificaciones qr_escaneo con el registro de escaneo + mapa.
-- Requiere 18_tutor_cambio_perfil.sql + 40_chapita_escaneos.sql.

begin;

alter table public.tutor_notificaciones
  add column if not exists escaneo_id uuid references public.chapita_escaneos (id) on delete set null,
  add column if not exists mascota_id text,
  add column if not exists maps_url text;

create index if not exists tutor_notificaciones_escaneo_idx
  on public.tutor_notificaciones (escaneo_id);

create index if not exists tutor_notificaciones_mascota_idx
  on public.tutor_notificaciones (mascota_id);

comment on column public.tutor_notificaciones.escaneo_id is
  'Registro chapita_escaneos asociado (QR escaneado).';
comment on column public.tutor_notificaciones.mascota_id is
  'Mascota del escaneo QR (para abrir ficha / historial).';
comment on column public.tutor_notificaciones.maps_url is
  'Link a mapa del escaneo (GPS o aproximado).';

notify pgrst, 'reload schema';

commit;
