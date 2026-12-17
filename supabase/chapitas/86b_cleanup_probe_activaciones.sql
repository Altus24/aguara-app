-- Limpia activaciones de prueba dejadas al verificar RLS (17/12/2026).
-- Borra SOLO probes (V / VerifTirada / _probe_ / teléfonos 261555… / emails de prueba).
-- NO toca activaciones reales (p. ej. T2-001 Nala ni DIG-…).
-- Ejecutar en Supabase → SQL Editor una sola vez, después refrescar /admin.

begin;

-- Preview opcional (descomentá para ver qué se borraría antes del delete):
-- select id, nro_sistema, nombre_mascota, email_tutor, telefono_contacto, creado_en
-- from public.mascotas
-- where
--   email_tutor in ('verif@ex.com', 'v@e.com')
--   or email_tutor like '%@invalid.test'
--   or email_tutor like '%@example.com'
--   or nombre_mascota in ('V', 'VerifTirada', '_probe_', 'DebugPet')
--   or telefono_contacto in ('2615550000', '2615551234', '2615550001', '2615550002')
-- order by creado_en;

delete from public.mascotas
where
  email_tutor in ('verif@ex.com', 'v@e.com')
  or email_tutor like '%@invalid.test'
  or email_tutor like 'debug-t2-012-%@example.com'
  or email_tutor like 'dbg-%@ex.com'
  or email_tutor like 'verif-tiradas-%@ex.com'
  or email_tutor like 'verif-all-%@e.com'
  or email_tutor like 'probe-%@invalid.test'
  or nombre_mascota in ('V', 'VerifTirada', '_probe_', 'DebugPet')
  or telefono_contacto in (
    '2615550000',
    '2615551234',
    '2615550001',
    '2615550002',
    '2615558888',
    '2615557777',
    '2615559999'
  );

delete from public.tutores
where
  email like '%@invalid.test'
  or email like 'debug-t2-012-%@example.com'
  or email like 'dbg-%@ex.com'
  or email like 'verif-tiradas-%@ex.com'
  or email like 'verif-all-%@e.com'
  or email like 'probe-%@invalid.test'
  or email in ('verif@ex.com', 'v@e.com')
  or (
    nombre_completo in (
      'Test Activacion Debug',
      'Verif Tiradas',
      'VerifAll',
      'Dbg',
      'probe',
      'Verif',
      'V'
    )
    and (
      email like '%@ex.com'
      or email like '%@e.com'
      or email like '%@invalid.test'
      or email like '%@example.com'
    )
  );

commit;
