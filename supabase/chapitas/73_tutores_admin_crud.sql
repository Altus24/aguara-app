-- Permisos admin para editar/eliminar tutores desde el panel.
-- Ejecutar en Supabase → SQL Editor.

begin;

drop policy if exists "tutores_update_admin" on public.tutores;
create policy "tutores_update_admin"
on public.tutores
for update
to authenticated
using (public.is_superadmin())
with check (public.is_superadmin());

drop policy if exists "tutores_delete_admin" on public.tutores;
create policy "tutores_delete_admin"
on public.tutores
for delete
to authenticated
using (public.is_superadmin());

grant select, insert on public.tutores to anon, authenticated;
grant update, delete on public.tutores to authenticated;

commit;
