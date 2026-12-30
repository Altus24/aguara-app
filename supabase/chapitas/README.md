# SQL Chapitas (mismo proyecto Supabase)

Este es el SQL del módulo de chapitas QR. Como Aguará App usa **el mismo proyecto** que la app Vite (`veterinaria-domicilio-mza`), en la mayoría de los casos **ya está aplicado**.

Solo re-ejecutá algo si falta una migración puntual. Orden original:

1. `01_schema.sql`
2. `02_admin_qr.sql`
3. `03_qr_public.sql`
4. `04_mascotas_qr_svg.sql`
5. `05_chapita_tirada.sql`
6. `06_chapita_numeros.sql`
7. `07_mascotas_ficha_extendida.sql` ← campos de tutor/animal + bucket de fotos
8. `08_reset_tiradas.sql` ← solo si querés limpiar inventario
9. `09_tutores.sql` ← tutores reutilizables + `tutor_id` en mascotas
10. `10_clinicas.sql` ← clínicas + servicios + horarios + stock
11. `11_clinica_operativa.sql` ← vets, clientes, pacientes, citas, HC, pagos
12. `12_veterinarios_firma.sql` ← matrícula + firma digital de veterinarios
13. `13_tutor_portal.sql` ← portal tutor (perfil, citas pendientes, recordatorios)
14. `14_mascota_perfil_clinico.sql` ← peso/edad + tratamientos (ficha privada del tutor)
15. `15_clinicas_admin_delete.sql` ← borrado de clínicas desde superadmin
16. `16_clinica_notificaciones.sql` ← inbox de turnos pendientes para la clínica
17. `17_veterinario_horarios.sql` ← horarios de atención por veterinario
18. `18_tutor_cambio_perfil.sql` ← clínica propone cambios; el tutor debe aceptar
19. `19_consultas_actualizado.sql` ← `actualizado_en` en historias clínicas
20. `20_tutor_vacunas.sql` ← vacunas cargadas manualmente por el tutor
21. `21_tutor_compartir_clinica.sql` ← clínicas piden ver perfil; el tutor acepta
22. `22_compartir_mascota.sql` ← compartir ficha de mascota entre actores
23. `23_eliminar_tirada.sql` ← RPC para eliminar la última tirada desde superadmin
24. `24_tirada_cantidades.sql` ← capacidad 165; cantidades 40/48/80/96/165
25. `25_eliminar_tirada_vacia.sql` ← borrar T1 deja inventario vacío (tirada_actual = 0)
26. `26_compartir_mascota.sql` ← al compartir, el tutor elige qué mascota autoriza
27. `27_servicio_vacunacion.sql` ← servicio Vacunación (historial + recordatorio)
28. `28_clinica_horario_vet_servicios.sql` ← apertura del local + servicios por veterinario
29. `29_servicios_generales.sql` ← catálogo de servicios; la clínica elige cuáles ofrece
30. `30_servicios_dedupe.sql` ← une/limpia servicios duplicados por clínica + código
31. `31_mascota_digital_vincular_chapita.sql` ← mascota sin QR + vincular chapita física
32. `32_mascota_temperamento.sql` ← temperamento (+ castrado en pacientes de clínica)
33. `33_mascota_clinica_cabecera.sql` ← clínica de cabecera opcional por mascota
34. `34_tutor_tratamientos.sql` ← tratamientos cargados por el tutor (como vacunas)
35. `35_tutor_recordatorios.sql` ← medicación/recordatorios cargados por el tutor
36. `36_tutor_perfil_ubicacion_notif.sql` ← dirección detallada, Maps, notif mobile y preferencias de recordatorio
37. `37_paciente_enfermedad.sql` ← enfermedad separada de alergias en pacientes de clínica
38. `38_mascota_clinica_referencia.sql` ← clínica de cabecera libre (nombre, dirección, teléfono) aunque no esté en Aguará
39. `39_tirada_formato_tn.sql` ← tiradas siempre como T1-001 / T3-005 (compat. con IDs numéricos viejos)
80. `80_clinica_producto_categorias_codigo_sistema.sql` ← `codigo_sistema` en categorías de inventario (evita duplicados al renombrar las de sistema; limpia duplicados previos del bug; requiere `57`)
81. `81_oferta_clinica_desde_especialidades.sql` ← backfill: activa `clinica_servicios` desde `clinicas.especialidades` (oferta unificada; la columna queda legacy)
82. `82_clinica_especies_catalogo_mascota.sql` ← comentario: `especies_aceptadas` usa el mismo catálogo que mascotas (requiere `61`)
83. `83_admin_qr_config.sql` ← estilo QR, plantillas y config de tiradas del superadmin compartidos en Supabase (deja de depender de localStorage por PC)
84. `84_clinica_esquema_vacunacion.sql` ← esquemas vacunatorios editables por clínica (cachorro/adulto × perro/gato); sin fila → default Aguará en código
85. `85_clinica_clientes_activo.sql` ← `activo` en `clinica_clientes` para soft-delete de tutores en la clínica (no borra HC)
86. `86_mascotas_insert_politica_tn.sql` ← RLS de activación para T2+/T3+ (si el formulario dice “no se pudo activar” con IDs tipo T2-012)
86b. `86b_cleanup_probe_activaciones.sql` ← solo si hubo probes de verificación RLS; libera IDs de prueba (no toca activaciones reales)
87. `87_paciente_esquema_vacunacion.sql` ← `clinica_pacientes.esquema_vacunacion` (snapshot): cambiar el plan default de la clínica no altera carnets de mascotas ya existentes
88. `88_clinica_clientes_tutor_unique.sql` ← limpia duplicados activos y unique `(clinica_id, tutor_id)` para no crear dos clientes del mismo tutor al activar QR / reconciliar
89. `89_desparasitacion_vigencia_dias.sql` ← `desparasitacion_vigencia_dias` en `mascotas` y `clinica_pacientes` (default app 90; editable por mascota)
90. `90_temperamento_multiple.sql` ← temperamento admite varias opciones (texto separado por coma) en `mascotas` y `clinica_pacientes`
91. `91_ecommerce_orders.sql` ← pedidos online `/comprar` (Nave): `ecommerce_orders` + RLS sin acceso público (service role)
92. `92_auth_tutor_clinica.sql` ← `auth_user_id` en tutores/clínicas + RPC para vincular Auth (Google, contraseña, reset, 2FA)
93. `93_tutor_eliminar_mascota.sql` ← el tutor puede eliminar sus mascotas (también con identificador físico)
94. `94_revocar_permiso_conserva_hc.sql` ← al quitar permiso de HC, reactiva la ficha en la clínica (conserva HC locales; el tutor conserva las suyas)
95. `95_clinica_cargos.sql` ← saldo pendiente del cliente: al finalizar un turno se genera un cargo con el precio del servicio; cuenta desde el día en que se ejecuta (requiere `11`)
96. `96_aceptacion_legal.sql` ← `terms_version` / `accepted_at` en `tutores` + historial `tutor_aceptaciones_legales`; ejecutar **antes** de publicar las casillas de registro (requiere `09`)
97. `97_visibilidad_ficha_publica.sql` ← `mascotas.visibilidad_publica`: el tutor elige qué datos muestra la ficha del QR (email y datos médicos ocultos por defecto) + RPC `ficha_publica_mascota` (requiere `09`, `31` y `66`)
98. `98_auth_estado_tras_registro.sql` ← tras registrarse con contraseña, `tiene_auth` queda verdadero aunque `auth_user_id` todavía no esté vinculado; el vínculo busca el email en `auth.users` si el JWT no lo trae (requiere `92`)
99. `99_aceptacion_legal_clinica.sql` ← `terms_version` / `accepted_at` en `clinicas` + historial `clinica_aceptaciones_legales`; ejecutar **antes** de publicar las casillas de registro de clínica (requiere `10` y `96`)
100. `100_clinica_notif_canales.sql` ← preferencias de aviso de la clínica: push, WhatsApp y mail (requiere `10`)
101. `101_cita_cargas_pendientes.sql` ← `clinica_citas.cargas_pendientes`: vacunación o desparasitación que se completa al finalizar el turno (requiere `11`)
102. `102_consulta_pendiente_cierre.sql` ← `clinica_consultas.pendiente_cierre` y `docs_generados`: la firma deja la consulta abierta hasta “Cerrar consulta”; las ya firmadas quedan cerradas (requiere `11`)
103. `103_clinica_pagos_estado.sql` ← `clinica_pagos.estado` (saldado / pendiente) y `token_publico` para el recibo en `/pago/[token]` (requiere `11`)

Configuración de Google, redirects y plantillas: `AUTH_SETUP.md`.

No corras `01` a ciegas si las tablas `mascotas` / `chapitas` / `admin_users` ya existen.
En proyectos ya en uso, ejecutá al menos el `07`, el `09`, el `10`–`39` para el formulario
ampliado, clínicas, portal de tutores, notificaciones, horarios por vet, cambios de perfil,
fecha de modificación de HC, vacunas/tratamientos/recordatorios del tutor, compartir
perfil/mascota, eliminar tirada y nuevas cantidades por tirada.

## Superadmin

Authentication → Users → Add user, luego:

```sql
INSERT INTO admin_users (user_id)
VALUES ('UUID-DEL-USUARIO-AUTH');
```

Login en `/admin/login`.
