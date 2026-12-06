-- Comprobante / imagen de la última antirrábica (tutor y clínica).

alter table public.clinica_vacunas
  add column if not exists imagen_url text;

alter table public.tutor_vacunas
  add column if not exists imagen_url text;

comment on column public.clinica_vacunas.imagen_url is
  'URL pública del comprobante/imagen (p. ej. última antirrábica).';

comment on column public.tutor_vacunas.imagen_url is
  'URL pública del comprobante/imagen (p. ej. última antirrábica).';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vacunas-comprobantes',
  'vacunas-comprobantes',
  true,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "vacunas_comprobantes_public_read" on storage.objects;
create policy "vacunas_comprobantes_public_read"
on storage.objects
for select
to public
using (bucket_id = 'vacunas-comprobantes');

drop policy if exists "vacunas_comprobantes_public_insert" on storage.objects;
create policy "vacunas_comprobantes_public_insert"
on storage.objects
for insert
to public
with check (bucket_id = 'vacunas-comprobantes');

drop policy if exists "vacunas_comprobantes_public_update" on storage.objects;
create policy "vacunas_comprobantes_public_update"
on storage.objects
for update
to public
using (bucket_id = 'vacunas-comprobantes')
with check (bucket_id = 'vacunas-comprobantes');

drop policy if exists "vacunas_comprobantes_public_delete" on storage.objects;
create policy "vacunas_comprobantes_public_delete"
on storage.objects
for delete
to public
using (bucket_id = 'vacunas-comprobantes');

notify pgrst, 'reload schema';
