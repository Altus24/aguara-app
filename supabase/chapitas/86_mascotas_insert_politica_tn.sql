-- Permite activar chapitas T2-001, T3-005, etc. (no solo T1-xxx).
-- En producción la política quedó en la versión de 31 (solo T1 / legacy / DIG),
-- mientras el RPC chapita_disponible_para_activar ya devolvía true para T2+.
-- Ejecutar en Supabase → SQL Editor. Idempotente.

begin;

drop policy if exists "mascotas_insert_activation" on public.mascotas;
create policy "mascotas_insert_activation"
  on public.mascotas
  for insert
  to anon, authenticated
  with check (
    (
      id ~ '^(0[0-9]{2}|100)$'
      and not public.chapita_id_ocupada(1, id::integer)
    )
    or (
      id ~ '^[Tt]1-[0-9]{3}$'
      and not public.chapita_id_ocupada(
        1,
        (regexp_match(id, '^[Tt]1-([0-9]{3})$'))[1]::integer
      )
    )
    or (
      id ~ '^[Tt][1-9][0-9]*-[0-9]{3}$'
      and exists (select 1 from public.chapitas c where c.id = mascotas.id)
      and not public.chapita_id_ocupada(
        (regexp_match(id, '^[Tt]([0-9]+)-'))[1]::integer,
        (regexp_match(id, '-([0-9]{3})$'))[1]::integer
      )
    )
    or (
      id ~ '^[1-9][0-9]{2,3}$'
      and id::integer >= 200
      and not public.chapita_id_ocupada(
        id::integer / 100,
        (id::integer % 100) + 1
      )
      and exists (select 1 from public.chapitas c where c.id = mascotas.id)
    )
    or (
      id ~ '^[a-z0-9]{8}$'
      and exists (select 1 from public.chapitas c where c.id = mascotas.id)
    )
    or (
      id ~ '^DIG-[a-f0-9]{12}$'
      and tutor_id is not null
    )
  );

commit;

notify pgrst, 'reload schema';
