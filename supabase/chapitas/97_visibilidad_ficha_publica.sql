-- El tutor elige qué datos muestra la ficha pública del QR.
-- Ejecutar en Supabase → SQL Editor (requiere 09, 31 y 66).
--
-- mascotas.visibilidad_publica: { "telefono": true, "email": false, ... }
-- NULL o clave ausente = valor por defecto (email y datos médicos ocultos).
-- Los mismos valores por defecto están en lib/chapitas/visibilidadPublica.js.

begin;

alter table public.mascotas
  add column if not exists visibilidad_publica jsonb;

comment on column public.mascotas.visibilidad_publica is
  'Qué datos ve quien escanea el QR. NULL = valores por defecto.';

-- Devuelve solo lo que la ficha pública puede mostrar.
create or replace function public.ficha_publica_mascota(p_ids text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  j jsonb;
  v jsonb;
begin
  -- to_jsonb evita fallar si falta alguna columna opcional.
  select to_jsonb(m) into j
  from public.mascotas m
  where m.id = any (p_ids)
  limit 1;

  if j is null then
    return null;
  end if;

  v := j -> 'visibilidad_publica';

  return jsonb_build_object(
    'id', j -> 'id',
    'nombre_mascota', j -> 'nombre_mascota',
    'especie', j -> 'especie',
    'raza', j -> 'raza',
    'sexo', j -> 'sexo',
    'castrado', j -> 'castrado',
    'temperamento', j -> 'temperamento',
    'foto_url', j -> 'foto_url',
    'perdida', j -> 'perdida',
    'clinica_cabecera_id', j -> 'clinica_cabecera_id',
    'clinica_ref_nombre', j -> 'clinica_ref_nombre',
    'clinica_ref_direccion', j -> 'clinica_ref_direccion',
    'clinica_ref_telefono', j -> 'clinica_ref_telefono',
    'visibilidad_publica', v,
    -- Visibles salvo que el tutor los oculte.
    'nombre_dueno',
      case when coalesce(v ->> 'nombre_tutor', 'true') <> 'false' then j -> 'nombre_dueno' end,
    'telefono_contacto',
      case when coalesce(v ->> 'telefono', 'true') <> 'false' then j -> 'telefono_contacto' end,
    'telefono_secundario',
      case when coalesce(v ->> 'telefono_secundario', 'true') <> 'false' then j -> 'telefono_secundario' end,
    'nro_chip',
      case when coalesce(v ->> 'chip', 'true') <> 'false' then j -> 'nro_chip' end,
    -- Ocultos salvo que el tutor los muestre.
    'email_tutor',
      case when v ->> 'email' = 'true' then j -> 'email_tutor' end,
    'enfermedad',
      case when v ->> 'enfermedad' = 'true' then j -> 'enfermedad' end,
    'medicacion',
      case when v ->> 'medicacion' = 'true' then j -> 'medicacion' end,
    'datos_adicionales',
      case when v ->> 'otros_datos' = 'true' then j -> 'datos_adicionales' end,
    'observaciones_medicas',
      case when v ->> 'otros_datos' = 'true' then j -> 'observaciones_medicas' end
  );
end;
$$;

revoke all on function public.ficha_publica_mascota(text[]) from public;
grant execute on function public.ficha_publica_mascota(text[]) to anon, authenticated;

-- Al vincular una mascota digital a un identificador físico se crea otra fila:
-- hereda la configuración para que no vuelva a mostrar lo que el tutor ocultó.
create or replace function public.mascotas_heredar_visibilidad()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.visibilidad_publica is null and new.nro_sistema is not null then
    select m.visibilidad_publica into new.visibilidad_publica
    from public.mascotas m
    where m.nro_sistema = new.nro_sistema
      and m.tutor_id = new.tutor_id
      and m.id like 'DIG-%'
    limit 1;
  end if;
  return new;
end;
$$;

drop trigger if exists mascotas_heredar_visibilidad on public.mascotas;
create trigger mascotas_heredar_visibilidad
before insert on public.mascotas
for each row execute function public.mascotas_heredar_visibilidad();

commit;

notify pgrst, 'reload schema';
