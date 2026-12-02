-- Flag para incluir la leyenda “USO VETERINARIO” en la receta JPEG.
-- Requiere 11_clinica_operativa.sql (y preferible 49_consulta_incluir_diagnostico_receta.sql).

begin;

alter table public.clinica_consultas
  add column if not exists incluir_uso_veterinario_receta boolean not null default false;

comment on column public.clinica_consultas.incluir_uso_veterinario_receta is
  'Si true, la receta JPEG incluye la leyenda USO VETERINARIO.';

notify pgrst, 'reload schema';

commit;
