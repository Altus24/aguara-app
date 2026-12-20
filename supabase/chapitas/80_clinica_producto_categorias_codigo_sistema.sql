-- Código estable para categorías de inventario de sistema (seed idempotente sin depender del nombre visible).
-- Requiere 57_clinica_producto_categorias.sql aplicado.
-- Limpia duplicados del bug al renombrar categorías de sistema (y filas con nombre JSON).
-- Sin tablas temporales: el SQL Editor de Supabase no las conserva entre sentencias.

alter table public.clinica_producto_categorias
  add column if not exists codigo_sistema text;

comment on column public.clinica_producto_categorias.codigo_sistema is
  'Identificador fijo de categoría de sistema (farmacos, alimentos, …). NULL en categorías personalizadas.';

-- Un código de sistema por clínica (varias filas con codigo_sistema NULL están permitidas).
create unique index if not exists clinica_producto_categorias_clinica_codigo_sistema_uidx
  on public.clinica_producto_categorias (clinica_id, codigo_sistema)
  where codigo_sistema is not null;

-- Fusionar productos de filas con nombre JSON hacia la categoría real.
with json_rows as (
  select
    c.id,
    c.clinica_id,
    nullif(btrim(substring(c.nombre from '"codigo"[[:space:]]*:[[:space:]]*"([^"]+)"')), '') as codigo,
    nullif(btrim(substring(c.nombre from '"nombre"[[:space:]]*:[[:space:]]*"([^"]+)"')), '') as nombre_real
  from public.clinica_producto_categorias c
  where c.nombre like '{%"codigo"%'
),
destinos as (
  select distinct on (j.id)
    j.id as json_id,
    d.id as destino_id
  from json_rows j
  join public.clinica_producto_categorias d
    on d.clinica_id = j.clinica_id
   and d.id <> j.id
   and d.nombre not like '{%"codigo"%'
   and (
     (j.nombre_real is not null and btrim(d.nombre) = j.nombre_real)
     or (j.codigo = 'farmacos' and btrim(d.nombre) in ('Fármacos', 'Farmacos'))
     or (j.codigo = 'accesorios_descartables' and btrim(d.nombre) = 'Accesorios Descartables')
     or (j.codigo = 'alimentos' and btrim(d.nombre) = 'Alimentos')
   )
  order by j.id, d.creado_en asc, d.id asc
)
update public.clinica_productos p
set categoria_id = destinos.destino_id
from destinos
where p.categoria_id = destinos.json_id;

-- Si no hay destino, recuperar el nombre visible cuando no choque con otra fila.
update public.clinica_producto_categorias c
set nombre = j.nombre_real
from (
  select
    id,
    clinica_id,
    nullif(btrim(substring(nombre from '"nombre"[[:space:]]*:[[:space:]]*"([^"]+)"')), '') as nombre_real
  from public.clinica_producto_categorias
  where nombre like '{%"codigo"%'
) j
where c.id = j.id
  and j.nombre_real is not null
  and char_length(j.nombre_real) >= 2
  and not exists (
    select 1
    from public.clinica_producto_categorias d
    where d.clinica_id = j.clinica_id
      and d.id <> j.id
      and btrim(d.nombre) = j.nombre_real
  );

delete from public.clinica_producto_categorias
where nombre like '{%"codigo"%';

-- Backfill por nombre default exacto, solo en las 3 filas de sistema más antiguas.
update public.clinica_producto_categorias c
set codigo_sistema = v.codigo
from (
  select id, nombre
  from (
    select
      id,
      nombre,
      row_number() over (
        partition by clinica_id
        order by creado_en asc, id asc
      ) as rn
    from public.clinica_producto_categorias
    where es_sistema = true
  ) ranked
  where rn <= 3
) k
join (
  values
    ('Fármacos', 'farmacos'),
    ('Accesorios Descartables', 'accesorios_descartables'),
    ('Alimentos', 'alimentos')
) as v(nombre, codigo)
  on btrim(k.nombre) = v.nombre
where c.id = k.id
  and c.codigo_sistema is null;

-- Canónicas renombradas: asignar códigos que falten, por antigüedad.
with canonicas as (
  select id, clinica_id, creado_en
  from (
    select
      id,
      clinica_id,
      creado_en,
      row_number() over (
        partition by clinica_id
        order by creado_en asc, id asc
      ) as rn
    from public.clinica_producto_categorias
    where es_sistema = true
  ) ranked
  where rn <= 3
),
faltantes as (
  select
    k.clinica_id,
    d.codigo,
    row_number() over (
      partition by k.clinica_id
      order by d.ord
    ) as rn
  from (select distinct clinica_id from canonicas) k
  cross join (
    values
      (1, 'farmacos'),
      (2, 'accesorios_descartables'),
      (3, 'alimentos')
  ) as d(ord, codigo)
  where not exists (
    select 1
    from public.clinica_producto_categorias x
    where x.clinica_id = k.clinica_id
      and x.codigo_sistema = d.codigo
  )
),
huerfanos as (
  select
    c.id,
    c.clinica_id,
    row_number() over (
      partition by c.clinica_id
      order by c.creado_en asc, c.id asc
    ) as rn
  from public.clinica_producto_categorias c
  join canonicas k on k.id = c.id
  where c.codigo_sistema is null
),
pares as (
  select h.id, f.codigo
  from huerfanos h
  join faltantes f
    on f.clinica_id = h.clinica_id
   and f.rn = h.rn
)
update public.clinica_producto_categorias c
set codigo_sistema = p.codigo
from pares p
where c.id = p.id;

-- Duplicados posteriores con nombre default: reasignar productos a la canónica.
with extras as (
  select
    c.id,
    c.clinica_id,
    case
      when btrim(c.nombre) in ('Fármacos', 'Farmacos') then 'farmacos'
      when btrim(c.nombre) = 'Accesorios Descartables' then 'accesorios_descartables'
      when btrim(c.nombre) = 'Alimentos' then 'alimentos'
      else null
    end as codigo_por_nombre
  from public.clinica_producto_categorias c
  where c.es_sistema = true
    and c.id not in (
      select id
      from (
        select
          id,
          row_number() over (
            partition by clinica_id
            order by creado_en asc, id asc
          ) as rn
        from public.clinica_producto_categorias
        where es_sistema = true
      ) ranked
      where rn <= 3
    )
)
update public.clinica_productos p
set categoria_id = k.id
from extras e
join public.clinica_producto_categorias k
  on k.clinica_id = e.clinica_id
 and k.codigo_sistema = e.codigo_por_nombre
where e.codigo_por_nombre is not null
  and p.categoria_id = e.id;

delete from public.clinica_producto_categorias c
where c.es_sistema = true
  and btrim(c.nombre) in ('Fármacos', 'Farmacos', 'Accesorios Descartables', 'Alimentos')
  and c.id not in (
    select id
    from (
      select
        id,
        row_number() over (
          partition by clinica_id
          order by creado_en asc, id asc
        ) as rn
      from public.clinica_producto_categorias
      where es_sistema = true
    ) ranked
    where rn <= 3
  )
  and not exists (
    select 1
    from public.clinica_productos p
    where p.categoria_id = c.id
  );

-- Extras que no son un default recreado: quedan como categoría personalizada.
update public.clinica_producto_categorias c
set
  es_sistema = false,
  codigo_sistema = null
where c.es_sistema = true
  and c.id not in (
    select id
    from (
      select
        id,
        row_number() over (
          partition by clinica_id
          order by creado_en asc, id asc
        ) as rn
      from public.clinica_producto_categorias
      where es_sistema = true
    ) ranked
    where rn <= 3
  );

-- Red de seguridad: ninguna fila de sistema puede quedar sin código.
update public.clinica_producto_categorias
set
  es_sistema = false,
  codigo_sistema = null
where es_sistema = true
  and codigo_sistema is null;

-- Categorías de sistema deben tener codigo_sistema.
alter table public.clinica_producto_categorias
  drop constraint if exists clinica_producto_categorias_sistema_requiere_codigo;

alter table public.clinica_producto_categorias
  add constraint clinica_producto_categorias_sistema_requiere_codigo
  check (not es_sistema or codigo_sistema is not null);

comment on table public.clinica_producto_categorias is
  'Categorías de productos de inventario; las de sistema se identifican por codigo_sistema.';

notify pgrst, 'reload schema';
