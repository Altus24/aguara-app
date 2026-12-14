<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Instrucciones del proyecto Aguará

## Contexto general

- App de clínica veterinaria y mascotas (**Aguará**): chapitas QR, portal de **tutores**, panel de **clínicas**, landings de marketing y compra de chapitas.
- Backend de datos: **Supabase** (mismo proyecto que la app histórica Vite; ver `supabase/chapitas/README.md`).
- Priorizar código claro, mantenible y alineado con lo que ya existe en el repo.

## Actores y términos

- **Tutor**: identidad global Aguará (chapitas, portal, turnos en cualquier clínica, compartir perfil).
- **Cliente**: ficha local de una clínica (agenda, pacientes, pagos). Puede existir sin ser usuario Aguará.
- **Chapita / QR**: identificación física o digital; rutas públicas tipo `/p/[code]`, `/q/...`, `/mascota/...`.
- **Paciente / mascota**: ficha clínica o perfil del tutor según el contexto (`components/mascotas`, `lib/chapitas/mascotaPerfil.js`, etc.).

## Stack y convenciones de código

- **Next.js 16** (App Router en `app/`), **React 19**, **Tailwind CSS 4**, **TypeScript** donde ya se usa; muchos módulos en **`.jsx` / `.js`** — no migrar a TS por inercia.
- Imports con `@/` (raíz del proyecto).
- UI y mensajes al usuario en **español**.
- Componentes pequeños y reutilizables; lógica de negocio en `lib/` (sobre todo `lib/chapitas/`) o hooks/contextos en `context/`.
- Paneles por rol: `components/clinica/`, `components/tutor/`, `components/chapitas/` (admin), `components/landing/`, `components/qr/`.
- Providers globales en `app/providers.tsx` (auth tutor/clínica/chapitas, PWA, confirmaciones).

## Persistencia y confirmaciones

Antes de **guardar, actualizar o eliminar** datos persistentes, usar `confirmGuardar` / `confirmEliminar` de `lib/confirmAction.js` (modal vía `ConfirmHost`). No usar `window.confirm`. Detalle en `.cursor/rules/confirmaciones-guardar-eliminar.mdc`.

## Base de datos (Supabase)

- Migraciones y orden en `supabase/chapitas/` y `supabase/chapitas/README.md`.
- No re-ejecutar `01_schema.sql` a ciegas si las tablas ya existen en el proyecto compartido.
- Para cambios de esquema nuevos: archivo SQL numerado coherente con la secuencia existente y documentar en el README de chapitas si aplica.

## Al trabajar con Agent o Chat

- Cambios **pequeños y acotados**; confirmar alcance si tocan muchos archivos o varios roles (tutor / clínica / admin / público).
- No inventar tablas RPC, rutas `app/api` ni campos que no aparezcan en el código o en SQL del repo.
- Tras editar, mencionar archivos tocados; seguir patrones del módulo (p. ej. panel clínica v3 vs legacy).

## Estilo

- Nombres descriptivos; mezcla español/inglés **como el archivo donde escribís** (p. ej. `AgendaSection`, `mascotaPerfil`).
- Comentarios solo cuando el “por qué” no sea obvio (reglas de negocio veterinaria, permisos, flujos tutor–clínica).
- No commitear secretos (`.env`, claves, credenciales de prueba).

## Preferencia de modelo (equipo)

- Preferir **Composer 2.5** para la mayoría de tareas.
- Modelos más potentes solo para refactors grandes, diseño de esquema SQL delicado o depuración difícil.