-- Amplía especies en public.mascotas al catálogo de la app (Canino, Felino, Ave: …, etc.).
-- El check viejo de 07 solo permitía Perro / Gato / Otro y bloqueaba altas DIG- y clínicas.

begin;

alter table public.mascotas
  drop constraint if exists mascotas_especie_perro_gato_check;

-- Aliases históricos → catálogo actual.
update public.mascotas
set especie = 'Canino'
where lower(btrim(especie)) = 'perro';

update public.mascotas
set especie = 'Felino'
where lower(btrim(especie)) = 'gato';

-- Sin check estricto: el catálogo vive en la app y admite "Ave: loro" y valores libres legados.
comment on column public.mascotas.especie is
  'Catálogo app (Canino, Felino, Ave, …) o texto libre; Ave con detalle: "Ave: …".';

notify pgrst, 'reload schema';

commit;
