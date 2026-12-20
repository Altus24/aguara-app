-- Al revocar el permiso de HC, la clínica conserva la ficha y sus historias locales.
-- Reactiva fichas que el flujo anterior ocultaba (activo = false) al quitar el permiso.
-- No toca mascotas eliminadas por el tutor ni clínicas que ya tienen la ficha activa.
-- Ejecutar en Supabase → SQL Editor.

begin;

update public.clinica_pacientes p
set activo = true
where p.activo = false
  and exists (
    select 1
    from public.tutor_compartir_clinica s
    where s.clinica_id = p.clinica_id
      and s.estado in ('revocada', 'rechazada', 'pendiente')
      and s.mascota_id is not null
      and (
        p.mascota_chapita_id = s.mascota_id
        or p.chapita_codigo = s.mascota_id
      )
  )
  and exists (
    select 1
    from public.mascotas m
    where m.id = coalesce(p.mascota_chapita_id, p.chapita_codigo)
  )
  and not exists (
    select 1
    from public.clinica_pacientes viva
    where viva.clinica_id = p.clinica_id
      and viva.activo = true
      and viva.id <> p.id
      and (
        viva.mascota_chapita_id = coalesce(p.mascota_chapita_id, p.chapita_codigo)
        or viva.chapita_codigo = coalesce(p.mascota_chapita_id, p.chapita_codigo)
      )
  );

commit;
