-- Separa la firma de la historia clínica del cierre de la consulta.
-- Las historias ya firmadas (cerrada = true) quedan cerradas porque el valor por defecto es false.
-- Requiere 11_clinica_operativa.sql.

begin;

alter table public.clinica_consultas
  add column if not exists pendiente_cierre boolean not null default false;

alter table public.clinica_consultas
  add column if not exists docs_generados jsonb;

comment on column public.clinica_consultas.pendiente_cierre is
  'Si true, la historia está firmada pero la consulta todavía no se cerró.';

comment on column public.clinica_consultas.docs_generados is
  'Contenido con el que se generaron la receta y los pedidos de estudio, para actualizarlos al cerrar.';

notify pgrst, 'reload schema';

commit;
