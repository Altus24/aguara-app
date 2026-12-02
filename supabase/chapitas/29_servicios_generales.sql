-- Catálogo de servicios generales (compartidos) + copia por clínica.
-- Cada clínica elige ofrecerlos o no con clinica_servicios.activo.
-- Requiere 10_clinicas.sql y 27_servicio_vacunacion.sql (columna codigo).

begin;

alter table public.clinica_servicios
  add column if not exists codigo text;

create table if not exists public.servicios_generales (
  codigo text primary key,
  nombre text not null,
  descripcion text,
  orden integer not null default 100,
  activo_por_defecto boolean not null default true,
  constraint servicios_generales_nombre_not_blank check (char_length(btrim(nombre)) >= 2)
);

alter table public.servicios_generales enable row level security;

drop policy if exists "servicios_generales_select_public" on public.servicios_generales;
create policy "servicios_generales_select_public"
on public.servicios_generales for select to public using (true);

drop policy if exists "servicios_generales_all_public" on public.servicios_generales;
create policy "servicios_generales_all_public"
on public.servicios_generales for all to public using (true) with check (true);

grant select, insert, update, delete on public.servicios_generales to anon, authenticated;

insert into public.servicios_generales (codigo, nombre, descripcion, orden, activo_por_defecto)
values
  (
    'consulta',
    'Consultas generales',
    'Consulta clínica de rutina.',
    10,
    true
  ),
  (
    'vacunacion',
    'Vacunación y desparasitación',
    'Vacunas y antiparasitarios. Registra la vacuna en el historial y permite programar el recordatorio de refuerzo.',
    20,
    true
  ),
  (
    'domicilio',
    'Atención a domicilio',
    'Visita veterinaria a domicilio.',
    30,
    false
  ),
  (
    'ecografia',
    'Ecografías',
    'Estudios ecográficos.',
    40,
    false
  ),
  (
    'radiografia',
    'Radiografías',
    'Estudios radiográficos.',
    50,
    false
  ),
  (
    'laboratorio',
    'Análisis / laboratorio',
    'Laboratorio / análisis de sangre u otros.',
    60,
    false
  ),
  (
    'cirugia_general',
    'Cirugía general',
    'Procedimientos quirúrgicos generales.',
    70,
    false
  ),
  (
    'cirugia_traumatologica',
    'Cirugía traumatológica',
    'Cirugía ortopédica y traumatológica.',
    80,
    false
  ),
  (
    'odontologia',
    'Odontología / limpieza dental',
    'Limpieza o tratamientos dentales.',
    90,
    false
  ),
  (
    'cardiologia',
    'Cardiología',
    'Atención cardiológica.',
    100,
    false
  ),
  (
    'dermatologia',
    'Dermatología',
    'Atención dermatológica.',
    110,
    false
  ),
  (
    'endocrinologia',
    'Endocrinología',
    'Atención endocrinológica.',
    120,
    false
  ),
  (
    'oncologia',
    'Oncología',
    'Atención oncológica.',
    130,
    false
  ),
  (
    'oftalmologia',
    'Oftalmología',
    'Atención oftalmológica.',
    140,
    false
  ),
  (
    'internacion',
    'Internación',
    'Internación / hospitalización.',
    150,
    false
  ),
  (
    'urgencia',
    'Guardia / urgencias',
    'Atención de guardia y urgencias.',
    160,
    true
  )
on conflict (codigo) do update
set
  nombre = excluded.nombre,
  descripcion = excluded.descripcion,
  orden = excluded.orden,
  activo_por_defecto = excluded.activo_por_defecto;

-- Normalizar Vacunación existente al código del catálogo.
update public.clinica_servicios
set codigo = 'vacunacion'
where codigo is null
  and lower(btrim(nombre)) in (
    'vacunacion',
    'vacunación',
    'vacuna',
    'vacunas',
    'vacunación y desparasitación',
    'vacunacion y desparasitacion'
  );

-- Vincular legacy por nombre exacto/alias antes de insertar (evita duplicados).
update public.clinica_servicios s
set codigo = g.codigo
from public.servicios_generales g
where s.codigo is null
  and (
    lower(btrim(s.nombre)) = lower(btrim(g.nombre))
    or lower(btrim(s.nombre)) = g.codigo
    or (
      g.codigo = 'vacunacion'
      and lower(btrim(s.nombre)) in (
        'vacunacion',
        'vacunación',
        'vacuna',
        'vacunas',
        'desparasitacion',
        'desparasitación'
      )
    )
    or (
      g.codigo = 'consulta'
      and lower(btrim(s.nombre)) in ('consulta', 'consulta general', 'consultas generales')
    )
    or (
      g.codigo = 'urgencia'
      and lower(btrim(s.nombre)) in ('urgencia', 'urgencias', 'guardia', 'guardia / urgencias')
    )
    or (
      g.codigo = 'cirugia_general'
      and lower(btrim(s.nombre)) in ('cirugia', 'cirugía', 'cirugia general', 'cirugía general')
    )
  );

-- Crear en cada clínica los servicios generales que aún no tenga
-- (ni por codigo ni por el mismo nombre).
insert into public.clinica_servicios (clinica_id, nombre, descripcion, codigo, activo)
select
  c.id,
  g.nombre,
  g.descripcion,
  g.codigo,
  g.activo_por_defecto
from public.clinicas c
cross join public.servicios_generales g
where not exists (
  select 1
  from public.clinica_servicios s
  where s.clinica_id = c.id
    and (
      s.codigo = g.codigo
      or lower(btrim(s.nombre)) = lower(btrim(g.nombre))
    )
);

-- Alinear nombre/descripcion de filas ya existentes con el catálogo (sin tocar activo ni precio).
update public.clinica_servicios s
set
  nombre = g.nombre,
  descripcion = coalesce(s.descripcion, g.descripcion)
from public.servicios_generales g
where s.codigo = g.codigo;

create index if not exists clinica_servicios_codigo_idx
  on public.clinica_servicios (clinica_id, codigo)
  where codigo is not null;

comment on table public.servicios_generales is
  'Catálogo de servicios estándar. Cada clínica los copia y elige ofrecerlos (activo).';

notify pgrst, 'reload schema';

commit;
