-- Evita dos clientes locales del mismo tutor Aguará en la misma clínica.
-- Antes: asegurarClienteTutorEnClinica / crearCliente podían insertar en paralelo.
-- Requiere 11_clinica_operativa.sql, 13_tutor_portal.sql y 85_clinica_clientes_activo.sql.
--
-- 1) Soft-borra duplicados activos (conserva el de más pacientes / más antiguo).
-- 2) Índice único parcial (clinica_id, tutor_id) solo sobre activos con tutor.

begin;

-- Asegurar columna activo (idempotente con 85).
alter table public.clinica_clientes
  add column if not exists activo boolean not null default true;

do $$
declare
  r record;
  keep_id uuid;
  drop_id uuid;
begin
  for r in
    select clinica_id, tutor_id
    from public.clinica_clientes
    where tutor_id is not null
      and coalesce(activo, true) = true
    group by clinica_id, tutor_id
    having count(*) > 1
  loop
    select c.id into keep_id
    from public.clinica_clientes c
    left join public.clinica_pacientes p
      on p.cliente_id = c.id and coalesce(p.activo, true) = true
    where c.clinica_id = r.clinica_id
      and c.tutor_id = r.tutor_id
      and coalesce(c.activo, true) = true
    group by c.id, c.creado_en
    order by count(p.id) desc, c.creado_en asc nulls last
    limit 1;

    for drop_id in
      select c.id
      from public.clinica_clientes c
      where c.clinica_id = r.clinica_id
        and c.tutor_id = r.tutor_id
        and coalesce(c.activo, true) = true
        and c.id is distinct from keep_id
    loop
      update public.clinica_pacientes
         set cliente_id = keep_id
       where cliente_id = drop_id;

      update public.clinica_clientes
         set activo = false
       where id = drop_id;
    end loop;
  end loop;
end $$;

create unique index if not exists clinica_clientes_clinica_tutor_activo_uidx
  on public.clinica_clientes (clinica_id, tutor_id)
  where tutor_id is not null and coalesce(activo, true) = true;

comment on index public.clinica_clientes_clinica_tutor_activo_uidx is
  'Como máximo un cliente activo por tutor Aguará en cada clínica.';

notify pgrst, 'reload schema';

commit;
