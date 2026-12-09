-- Quién y cuándo se cargó/actualizó carnet (archivos) y comprobante antirrábica (vacunas).

alter table public.clinica_archivos
  add column if not exists creado_por text;

comment on column public.clinica_archivos.creado_por is
  'Nombre de quien subió el archivo (clínica o tutor).';

alter table public.clinica_vacunas
  add column if not exists imagen_modificado_en timestamptz,
  add column if not exists imagen_modificado_por text;

alter table public.tutor_vacunas
  add column if not exists imagen_modificado_en timestamptz,
  add column if not exists imagen_modificado_por text;

comment on column public.clinica_vacunas.imagen_modificado_en is
  'Última vez que se actualizó el comprobante (imagen_url).';
comment on column public.clinica_vacunas.imagen_modificado_por is
  'Quién actualizó el comprobante (nombre clínica o tutor).';
comment on column public.tutor_vacunas.imagen_modificado_en is
  'Última vez que se actualizó el comprobante (imagen_url).';
comment on column public.tutor_vacunas.imagen_modificado_por is
  'Quién actualizó el comprobante (nombre clínica o tutor).';

notify pgrst, 'reload schema';
