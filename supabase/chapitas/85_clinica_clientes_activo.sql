-- Soft-delete de tutores/clientes locales de clínica (alineado con clinica_pacientes.activo).
-- No borra historial clínico: solo oculta el cliente de la gestión.

alter table public.clinica_clientes
  add column if not exists activo boolean not null default true;

comment on column public.clinica_clientes.activo is
  'false = eliminado/oculto en la gestión de la clínica (conserva filas y FKs).';

create index if not exists clinica_clientes_clinica_activo_idx
  on public.clinica_clientes (clinica_id, activo);
