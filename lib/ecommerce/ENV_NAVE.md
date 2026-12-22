# Variables de entorno — Nave (checkout `/comprar`)

Configurar en Vercel (Production) y en `.env.local` para desarrollo.

| Variable | Obligatoria | Notas |
|----------|-------------|--------|
| `NAVE_CLIENT_ID` | Sí | Credencial de integración |
| `NAVE_CLIENT_SECRET` | Sí | Credencial de integración |
| `NAVE_STORE_ID` | Sí | POS ID que entregue Nave |
| `NAVE_AUDIENCE` | Sí | Audience OAuth (p.ej. `https://api.ranty.io/integrations`) |
| `NAVE_API_BASE_URL` | No | Default sandbox: `https://api-sandbox.ranty.io/integrations` |
| `NAVE_USE_SANDBOX` | No | `"true"` usa auth/API de pruebas |
| `NAVE_PLATFORM` | No | Solo si Nave asignó un id de plataforma |
| `NAVE_NOTIFICATION_URL` | No | Default: `{SITE}/api/nave/webhook` (en localhost usa la URL pública) |
| `NAVE_WEBHOOK_SECRET` | No | Cuando Nave documente firma de notificaciones |
| `NEXT_PUBLIC_SITE_URL` | Recomendada | Callback de retorno |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Órdenes + webhook (bypass RLS) |
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Proyecto Supabase |

## Auth y API

Contrato de audience `https://api.ranty.io/integrations` (cURL de soporte Nave):

- Token sandbox: `POST https://homoservices.apinaranja.com/security-ms/api/security/auth0/b2b/m2msPrivate`
- Token prod: `POST https://services.apinaranja.com/security-ms/api/security/auth0/b2b/m2msPrivate`
- Crear cobro: `POST {API}/payment_requests/ecommerce`
- Consultar: `GET {API}/payment_requests/{id}`

Si `NAVE_API_BASE_URL` todavía apunta a `...ranty.io/api`, el cliente lo remapea a `.../integrations`.

## Notification URL (darle a Nave)

`https://aguara-app.com/api/nave/webhook`

## Migración SQL

Ejecutar `supabase/chapitas/91_ecommerce_orders.sql` en el proyecto Supabase.
