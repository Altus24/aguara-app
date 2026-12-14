-- Unifica oferta de clínica: activa clinica_servicios según clinicas.especialidades (legacy).
-- Fuente de verdad operativa: clinica_servicios.activo (turnos, tutor, precios).
-- Requiere 10_clinicas.sql, 29_servicios_generales.sql (o 28+), 71_clinica_especialidades.sql.

begin;

-- Activar filas de catálogo cuyo nombre (o alias normalizado) está en especialidades.
update public.clinica_servicios cs
set activo = true
from public.clinicas c
where cs.clinica_id = c.id
  and coalesce(cardinality(c.especialidades), 0) > 0
  and exists (
    select 1
    from unnest(c.especialidades) as esp(raw)
    where nullif(btrim(esp.raw), '') is not null
      and (
        lower(btrim(esp.raw)) = lower(btrim(cs.nombre))
        or translate(
          lower(btrim(esp.raw)),
          'áéíóúüñ',
          'aeiouun'
        ) = translate(
          lower(btrim(cs.nombre)),
          'áéíóúüñ',
          'aeiouun'
        )
      )
  );

-- Alias frecuentes especialidad ↔ nombre de servicio del catálogo.
update public.clinica_servicios cs
set activo = true
from public.clinicas c
where cs.clinica_id = c.id
  and coalesce(cardinality(c.especialidades), 0) > 0
  and cs.codigo is not null
  and exists (
    select 1
    from unnest(c.especialidades) as esp(raw)
    cross join lateral (
      select translate(
        regexp_replace(lower(btrim(esp.raw)), '[^a-z0-9áéíóúüñ\s]+', ' ', 'g'),
        'áéíóúüñ',
        'aeiouun'
      ) as n
    ) norm
    where norm.n <> ''
      and (
        (cs.codigo = 'consulta' and norm.n in ('consulta', 'consulta general', 'consultas generales', 'consulta clinica'))
        or (cs.codigo = 'vacunacion' and norm.n in ('vacunacion', 'vacuna', 'vacunas', 'vacunacion y desparasitacion', 'desparasitacion'))
        or (cs.codigo = 'domicilio' and norm.n in ('domicilio', 'atencion a domicilio', 'visita a domicilio'))
        or (cs.codigo = 'ecografia' and norm.n in ('ecografia', 'ecografias'))
        or (cs.codigo = 'radiografia' and norm.n in ('radiografia', 'radiografias', 'rayos'))
        or (cs.codigo = 'laboratorio' and norm.n in ('laboratorio', 'analisis', 'analisis clinicos', 'analisis laboratorio', 'analisis / laboratorio'))
        or (cs.codigo = 'cirugia_general' and norm.n in ('cirugia', 'cirugia general'))
        or (cs.codigo = 'cirugia_traumatologica' and norm.n in ('cirugia traumatologica', 'traumatologia'))
        or (cs.codigo = 'odontologia' and norm.n in ('odontologia', 'odontologia limpieza dental', 'limpieza dental', 'dental'))
        or (cs.codigo = 'cardiologia' and norm.n = 'cardiologia')
        or (cs.codigo = 'dermatologia' and norm.n = 'dermatologia')
        or (cs.codigo = 'endocrinologia' and norm.n = 'endocrinologia')
        or (cs.codigo = 'oncologia' and norm.n = 'oncologia')
        or (cs.codigo = 'oftalmologia' and norm.n = 'oftalmologia')
        or (cs.codigo = 'internacion' and norm.n in ('internacion', 'hospitalizacion'))
        or (cs.codigo = 'urgencia' and norm.n in ('urgencia', 'urgencias', 'guardia', 'guardia / urgencias', 'guardia urgencias'))
      )
  );

comment on column public.clinicas.especialidades is
  'LEGACY. No usar para oferta operativa. Fuente de verdad: clinica_servicios.activo. Migración 81 backfillea desde este array.';

notify pgrst, 'reload schema';

commit;
