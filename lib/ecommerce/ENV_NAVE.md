# Variables de entorno — Nave (checkout `/comprar`)

Configurar en Vercel (Production) y en `.env.local` para desarrollo.

| Variable | Obligatoria | Notas |
|----------|-------------|--------|
| `NAVE_CLIENT_ID` | Sí | Credencial de integración |
| `NAVE_CLIENT_SECRET` | Sí | Credencial de integración |
| `NAVE_STORE_ID` | Sí | Store / POS ID que entregue Nave |
| `NAVE_AUDIENCE` | No* | Si la API usa OAuth client credentials |
| `NAVE_API_BASE_URL` | Sí | Base URL sandbox o producción según ambiente |
| `NAVE_WEBHOOK_SECRET` | No | Cuando Nave documente firma de notificaciones |
| `NAVE_USE_SANDBOX` | No | `"true"` marca metadata de prueba |
| `NEXT_PUBLIC_SITE_URL` | Recomendada | p.ej. `https://aguara-app.com` (callback) |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Órdenes + webhook (bypass RLS) |
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Proyecto Supabase |

\* Si no hay `NAVE_AUDIENCE`, el cliente intenta Basic auth con client id/secret (ajustar con docs oficiales).

## Notification URL (darle a Nave)

Mismo path en sandbox y producción:

`https://aguara-app.com/api/nave/webhook`

Health check: `GET` a esa misma URL debe responder `{ ok: true, service: "nave-webhook", ... }`.

## Migración SQL

Ejecutar `supabase/chapitas/91_ecommerce_orders.sql` en el proyecto Supabase antes de cobrar en producción.
