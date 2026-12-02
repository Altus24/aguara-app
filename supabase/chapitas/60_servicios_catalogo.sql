-- Actualiza (o crea) el catálogo de servicios generales a la lista unificada.
-- Autocontenido: no requiere haber corrido 29_servicios_generales.sql antes.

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

-- Migrar cirugía genérica → cirugía general (antes de sacar códigos viejos).
update public.clinica_servicios
set codigo = 'cirugia_general'
where codigo = 'cirugia';

-- Códigos que salen del catálogo: pasan a servicio propio (sin codigo).
update public.clinica_servicios
set codigo = null
where codigo in (
  'control',
  'desparasitacion',
  'castracion',
  'peluqueria',
  'microchip',
  'certificado'
);

delete from public.servicios_generales
where codigo in (
  'control',
  'desparasitacion',
  'cirugia',
  'castracion',
  'peluqueria',
  'microchip',
  'certificado'
);

-- Fusionar desparasitación suelta hacia vacunación (si aún quedó con codigo).
update public.clinica_servicios s
set
  codigo = 'vacunacion',
  nombre = 'Vacunación y desparasitación'
where lower(btrim(s.nombre)) in ('desparasitacion', 'desparasitación')
  and (
    s.codigo is null
    or s.codigo = 'desparasitacion'
  )
  and not exists (
    select 1
    from public.clinica_servicios x
    where x.clinica_id = s.clinica_id
      and x.codigo = 'vacunacion'
      and x.id <> s.id
  );

-- Si ya hay vacunación en la clínica, reasignar vínculos de desparasitación y borrar dupes.
update public.clinica_veterinario_servicios cvs
set servicio_id = v.id
from public.clinica_servicios d
join public.clinica_servicios v
  on v.clinica_id = d.clinica_id
 and v.codigo = 'vacunacion'
where cvs.servicio_id = d.id
  and (
    d.codigo = 'desparasitacion'
    or lower(btrim(d.nombre)) in ('desparasitacion', 'desparasitación')
  )
  and not exists (
    select 1
    from public.clinica_veterinario_servicios x
    where x.veterinario_id = cvs.veterinario_id
      and x.servicio_id = v.id
  );

delete from public.clinica_veterinario_servicios cvs
using public.clinica_servicios d
where cvs.servicio_id = d.id
  and (
    d.codigo = 'desparasitacion'
    or lower(btrim(d.nombre)) in ('desparasitacion', 'desparasitación')
  )
  and exists (
    select 1
    from public.clinica_servicios v
    where v.clinica_id = d.clinica_id
      and v.codigo = 'vacunacion'
      and v.id <> d.id
  );

delete from public.clinica_servicios d
where (
    d.codigo = 'desparasitacion'
    or lower(btrim(d.nombre)) in ('desparasitacion', 'desparasitación')
  )
  and exists (
    select 1
    from public.clinica_servicios v
    where v.clinica_id = d.clinica_id
      and v.codigo = 'vacunacion'
      and v.id <> d.id
  );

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

-- Vincular legacy por nombre a los códigos nuevos.
update public.clinica_servicios s
set codigo = g.codigo
from public.servicios_generales g
where s.codigo is null
  and (
    lower(btrim(s.nombre)) = lower(btrim(g.nombre))
    or lower(btrim(s.nombre)) = g.codigo
    or (
      g.codigo = 'consulta'
      and lower(btrim(s.nombre)) in ('consulta', 'consulta general', 'consultas generales')
    )
    or (
      g.codigo = 'vacunacion'
      and lower(btrim(s.nombre)) in (
        'vacunacion',
        'vacunación',
        'vacuna',
        'vacunas',
        'vacunación y desparasitación',
        'vacunacion y desparasitacion'
      )
    )
    or (
      g.codigo = 'urgencia'
      and lower(btrim(s.nombre)) in ('urgencia', 'urgencias', 'guardia', 'guardia / urgencias')
    )
    or (
      g.codigo = 'cirugia_general'
      and lower(btrim(s.nombre)) in ('cirugia', 'cirugía', 'cirugia general', 'cirugía general')
    )
    or (
      g.codigo = 'laboratorio'
      and lower(btrim(s.nombre)) in ('analisis clinicos', 'análisis clínicos', 'analisis / laboratorio', 'análisis / laboratorio')
    )
    or (
      g.codigo = 'odontologia'
      and lower(btrim(s.nombre)) in ('odontologia', 'odontología', 'odontologia / limpieza dental', 'odontología / limpieza dental')
    )
  );

-- Crear en cada clínica los servicios del catálogo que falten.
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

-- Alinear nombres/descripciones del catálogo (sin tocar activo ni precio).
update public.clinica_servicios s
set
  nombre = g.nombre,
  descripcion = coalesce(nullif(btrim(s.descripcion), ''), g.descripcion)
from public.servicios_generales g
where s.codigo = g.codigo;

-- Deduplicar por (clinica, codigo): reasignar vínculos al keeper y borrar extras.
with ranked as (
  select
    s.id,
    s.clinica_id,
    s.codigo,
    row_number() over (
      partition by s.clinica_id, s.codigo
      order by
        case when s.activo then 0 else 1 end,
        case when s.precio is null then 1 else 0 end,
        s.creado_en nulls last,
        s.id
    ) as rn
  from public.clinica_servicios s
  where s.codigo is not null
),
keepers as (
  select id, clinica_id, codigo from ranked where rn = 1
),
dupes as (
  select r.id as dupe_id, k.id as keeper_id
  from ranked r
  join keepers k
    on k.clinica_id = r.clinica_id
   and k.codigo = r.codigo
  where r.rn > 1
)
update public.clinica_veterinario_servicios cvs
set servicio_id = d.keeper_id
from dupes d
where cvs.servicio_id = d.dupe_id
  and not exists (
    select 1
    from public.clinica_veterinario_servicios x
    where x.veterinario_id = cvs.veterinario_id
      and x.servicio_id = d.keeper_id
  );

delete from public.clinica_veterinario_servicios cvs
using (
  with ranked as (
    select
      s.id,
      s.clinica_id,
      s.codigo,
      row_number() over (
        partition by s.clinica_id, s.codigo
        order by
          case when s.activo then 0 else 1 end,
          case when s.precio is null then 1 else 0 end,
          s.creado_en nulls last,
          s.id
      ) as rn
    from public.clinica_servicios s
    where s.codigo is not null
  )
  select id from ranked where rn > 1
) d
where cvs.servicio_id = d.id;

delete from public.clinica_servicios s
where s.codigo is not null
  and s.id not in (
    select distinct on (clinica_id, codigo) id
    from public.clinica_servicios
    where codigo is not null
    order by
      clinica_id,
      codigo,
      case when activo then 0 else 1 end,
      case when precio is null then 1 else 0 end,
      creado_en nulls last,
      id
  );

notify pgrst, 'reload schema';

commit;
