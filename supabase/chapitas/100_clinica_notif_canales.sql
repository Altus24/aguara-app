-- Preferencias de notificación de la clínica: push, WhatsApp y mail.
-- Requiere 10_clinicas.sql. Mismo criterio que 36_tutor_perfil_ubicacion_notif.sql.

begin;

alter table public.clinicas
  add column if not exists notif_push_mobile boolean not null default false,
  add column if not exists notif_canales text[] not null default '{app}';

comment on column public.clinicas.notif_push_mobile is
  'La clínica activó notificaciones push en el celular.';
comment on column public.clinicas.notif_canales is
  'Canales de aviso: app, whatsapp, email (multiselección).';

notify pgrst, 'reload schema';

commit;
