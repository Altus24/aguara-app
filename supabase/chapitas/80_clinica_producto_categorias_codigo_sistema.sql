-- Código estable para categorías de inventario de sistema (seed idempotente sin depender del nombre visible).
-- Requiere 57_clinica_producto_categorias.sql aplicado.

begin;

alter table public.clinica_producto_categorias
  add column if not exists codigo_sistema text;

comment on column public.clinica_producto_categorias.codigo_sistema is
  'Identificador fijo de categoría de sistema (farmacos, alimentos, …). NULL en categorías personalizadas.';

-- Un código de sistema por clínica (varias filas con codigo_sistema NULL están permitidas).
create unique index if not exists clinica_producto_categorias_clinica_codigo_sistema_uidx
  on public.clinica_producto_categorias (clinica_id, codigo_sistema)
  where codigo_sistema is not null;

-- Backfill por nombre default exacto (filas que aún no tienen código).
update public.clinica_producto_categorias c
set codigo_sistema = v.codigo
from (
  values
    ('Fármacos', 'farmacos'),
    ('Accesorios Descartables', 'accesorios_descartables'),
    ('Alimentos', 'alimentos')
) as v(nombre, codigo)
where c.es_sistema = true
  and c.codigo_sistema is null
  and btrim(c.nombre) = v.nombre;

-- Renombradas: asignar códigos faltantes a filas es_sistema sin codigo (solo si cuadran cantidades por clínica).
with faltantes as (
  select
    c.clinica_id,
    d.codigo,
    row_number() over (
      partition by c.clinica_id
      order by d.codigo
    ) as rn
  from (
    select distinct clinica_id
    from public.clinica_producto_categorias
    where es_sistema = true
  ) c
  cross join (
    values
      ('farmacos'),
      ('accesorios_descartables'),
      ('alimentos')
  ) as d(codigo)
  where not exists (
    select 1
    from public.clinica_producto_categorias x
    where x.clinica_id = c.clinica_id
      and x.codigo_sistema = d.codigo
  )
),
huerfanos as (
  select
    id,
    clinica_id,
    row_number() over (
      partition by clinica_id
      order by creado_en asc, id asc
    ) as rn
  from public.clinica_producto_categorias
  where es_sistema = true
    and codigo_sistema is null
),
pares as (
  select h.id, f.codigo
  from huerfanos h
  join faltantes f
    on f.clinica_id = h.clinica_id
   and f.rn = h.rn
  join (
    select clinica_id, count(*)::int as n_huerfanos
    from huerfanos
    group by clinica_id
  ) nh on nh.clinica_id = h.clinica_id
  join (
    select clinica_id, count(*)::int as n_faltantes
    from faltantes
    group by clinica_id
  ) nf on nf.clinica_id = h.clinica_id
  where nh.n_huerfanos = nf.n_faltantes
)
update public.clinica_producto_categorias c
set codigo_sistema = p.codigo
from pares p
where c.id = p.id;

-- Categorías de sistema deben tener codigo_sistema (duplicados del bug: limpieza manual antes de aplicar si falla).
alter table public.clinica_producto_categorias
  drop constraint if exists clinica_producto_categorias_sistema_requiere_codigo;

alter table public.clinica_producto_categorias
  add constraint clinica_producto_categorias_sistema_requiere_codigo
  check (not es_sistema or codigo_sistema is not null);

comment on table public.clinica_producto_categorias is
  'Categorías de productos de inventario; las de sistema se identifican por codigo_sistema.';

notify pgrst, 'reload schema';

commit;

/*
Limpieza manual si quedaron duplicados al renombrar antes de esta migración (por clínica):

1) Listar categorías de sistema:
   select id, nombre, codigo_sistema, es_sistema, creado_en
   from clinica_producto_categorias
   where clinica_id = '<UUID_CLINICA>' and es_sistema = true
   order by creado_en;

2) Si hay dos filas para el mismo concepto (ej. "Fármacos" nueva + nombre renombrado con productos):
   - Reasignar productos si hiciera falta:
     update clinica_productos set categoria_id = '<id_correcto>'
     where categoria_id = '<id_duplicado>';
   - Borrar la fila duplicada sin uso:
     delete from clinica_producto_categorias where id = '<id_duplicado>';

3) En la fila renombrada conservada, asignar código si falta:
   update clinica_producto_categorias
   set codigo_sistema = 'farmacos'  -- o accesorios_descartables / alimentos
   where id = '<id>' and es_sistema = true;
*/