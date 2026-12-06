-- Pedido de estudio en historia clínica (texto + flags para documento JPEG).
-- Requiere 11_clinica_operativa.sql.

begin;

alter table public.clinica_consultas
  add column if not exists agregar_pedido_estudio boolean not null default false;

alter table public.clinica_consultas
  add column if not exists pedido_estudio_texto text;

alter table public.clinica_consultas
  add column if not exists incluir_diagnostico_pedido_estudio boolean not null default false;

comment on column public.clinica_consultas.agregar_pedido_estudio is
  'Si true, la consulta incluye un pedido de estudio (documento JPEG).';

comment on column public.clinica_consultas.pedido_estudio_texto is
  'Texto libre del pedido de estudio (ej. solicito radiografía…).';

comment on column public.clinica_consultas.incluir_diagnostico_pedido_estudio is
  'Si true, el pedido de estudio JPEG incluye el diagnóstico de la consulta.';

notify pgrst, 'reload schema';

commit;
