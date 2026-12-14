-- Especies de clínica: mismas etiquetas que el catálogo de mascotas (ESPECIES_MASCOTA).
-- Los códigos legacy (canino, felino, …) se interpretan en la app al leer/guardar.
-- Opcional: re-guardar perfil en Config para persistir solo etiquetas del catálogo.

begin;

comment on column public.clinicas.especies_aceptadas is
  'Etiquetas del catálogo de especies de mascota (p. ej. Canino, Felino, Ave). Compat. con códigos legacy canino/felino/equinos/no_convencionales/otros.';

notify pgrst, 'reload schema';

commit;