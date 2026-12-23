-- Saldo pendiente del cliente: cargos automáticos por turno realizado.
-- Requiere 11_clinica_operativa.sql. Ejecutar en Supabase → SQL Editor.
--
-- * Saldo = cargos - pagos registrados desde la activación (fecha en que se corre este archivo).
-- * Los turnos que ya estaban realizados antes no generan cargo.
-- * El precio se copia al cargo: cambiarlo después no altera deudas ya calculadas.
-- * monto NULL = al turno le falta el servicio o el precio; la ficha pide completarlo.

begin;

create table if not exists public.clinica_saldo_config (
  id boolean primary key default true check (id),
  activado_en timestamptz not null default now()
);

-- Volver a ejecutar el archivo no mueve la fecha de activación.
insert into public.clinica_saldo_config (id) values (true) on conflict (id) do nothing;

create table if not exists public.clinica_cargos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null references public.clinicas (id) on delete cascade,
  cliente_id uuid not null references public.clinica_clientes (id) on delete cascade,
  paciente_id uuid references public.clinica_pacientes (id) on delete set null,
  cita_id uuid unique references public.clinica_citas (id) on delete set null,
  servicio_id uuid references public.clinica_servicios (id) on delete set null,
  concepto text not null,
  monto numeric(12, 2) check (monto >= 0),
  fecha date not null default current_date,
  creado_en timestamptz not null default now()
);

create index if not exists clinica_cargos_cliente_idx
  on public.clinica_cargos (cliente_id, fecha desc);
create index if not exists clinica_cargos_sin_monto_idx
  on public.clinica_cargos (servicio_id) where monto is null;

-- Crea, actualiza o quita el cargo según el estado del turno.
create or replace function public.sync_cargo_desde_cita()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cargo_id uuid;
  v_cliente uuid;
  v_nombre text;
  v_precio numeric(12, 2);
begin
  if new.estado is distinct from 'finalizada' then
    if tg_op = 'UPDATE' and old.estado = 'finalizada' then
      delete from public.clinica_cargos where cita_id = new.id;
    end if;
    return new;
  end if;

  select id into v_cargo_id from public.clinica_cargos where cita_id = new.id;

  -- Ya estaba realizado antes de activar los cargos: se deja como está.
  if v_cargo_id is null and tg_op = 'UPDATE' and old.estado = 'finalizada' then
    return new;
  end if;

  select nombre, precio into v_nombre, v_precio
  from public.clinica_servicios
  where id = new.servicio_id;

  if v_cargo_id is null then
    v_cliente := coalesce(
      new.cliente_id,
      (select cliente_id from public.clinica_pacientes where id = new.paciente_id)
    );
    if v_cliente is null then
      return new;
    end if;

    insert into public.clinica_cargos
      (clinica_id, cliente_id, paciente_id, cita_id, servicio_id, concepto, monto, fecha)
    values (
      new.clinica_id,
      v_cliente,
      new.paciente_id,
      new.id,
      new.servicio_id,
      coalesce(v_nombre, nullif(btrim(new.motivo), ''), 'Turno'),
      v_precio,
      coalesce((new.inicio at time zone 'America/Argentina/Buenos_Aires')::date, current_date)
    )
    on conflict (cita_id) do nothing;
  else
    update public.clinica_cargos c
    set
      cliente_id = coalesce(new.cliente_id, c.cliente_id),
      paciente_id = new.paciente_id,
      servicio_id = new.servicio_id,
      concepto = coalesce(v_nombre, c.concepto),
      -- Se conserva el precio ya copiado, salvo que cambie el servicio del turno.
      -- Mismo nombre = fusión de servicios duplicados, no un cambio real.
      monto = case
        when c.monto is not null and (
          new.servicio_id is null
          or c.servicio_id is not distinct from new.servicio_id
          or lower(btrim(c.concepto)) = lower(btrim(coalesce(v_nombre, '')))
        ) then c.monto
        else v_precio
      end
    where c.id = v_cargo_id;
  end if;

  return new;
end;
$$;

drop trigger if exists clinica_citas_cargo_trg on public.clinica_citas;
create trigger clinica_citas_cargo_trg
  after insert or update of estado, servicio_id, cliente_id, paciente_id
  on public.clinica_citas
  for each row execute function public.sync_cargo_desde_cita();

-- Al ponerle precio a un servicio se completan los cargos que estaban esperando.
create or replace function public.completar_cargos_sin_precio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.clinica_cargos
  set monto = new.precio
  where servicio_id = new.id and monto is null;
  return new;
end;
$$;

drop trigger if exists clinica_servicios_precio_cargos_trg on public.clinica_servicios;
create trigger clinica_servicios_precio_cargos_trg
  after update of precio on public.clinica_servicios
  for each row
  when (new.precio is not null)
  execute function public.completar_cargos_sin_precio();

-- La app solo lee; los cargos los escriben los triggers.
do $$
declare
  t text;
begin
  foreach t in array array['clinica_saldo_config', 'clinica_cargos']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_public', t);
    execute format(
      'create policy %I on public.%I for select to public using (true)',
      t || '_select_public',
      t
    );
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end $$;

notify pgrst, 'reload schema';

commit;
