-- El tutor puede eliminar sus mascotas (digitales o con identificador).
-- La app oculta también las fichas clínicas vinculadas (activo = false).
-- Ejecutar en Supabase → SQL Editor.

begin;

grant select, delete on public.mascotas to anon, authenticated;

drop policy if exists "mascotas_delete_tutor" on public.mascotas;
create policy "mascotas_delete_tutor"
  on public.mascotas
  for delete
  to anon, authenticated
  using (tutor_id is not null);

commit;
