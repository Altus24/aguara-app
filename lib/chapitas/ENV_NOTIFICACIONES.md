# Variables de entorno — avisos por mail y WhatsApp

Configurar en Vercel (Production) y en `.env.local`. El push ya usa VAPID (`.env.example`).

Sin estas claves, la app sigue guardando el aviso in-app y el push; mail y WhatsApp se omiten.

## Mail (Resend)

| Variable | Obligatoria | Notas |
|----------|-------------|--------|
| `RESEND_API_KEY` | Sí para mail | API key de [Resend](https://resend.com) |
| `EMAIL_FROM` | Sí para mail | Remitente verificado, p. ej. `Aguará <avisos@aguara-app.com>` |
| `NEXT_PUBLIC_SITE_URL` | Recomendada | Link “Abrir en Aguará” |

## WhatsApp Cloud API (Meta)

| Variable | Obligatoria | Notas |
|----------|-------------|--------|
| `WHATSAPP_TOKEN` | Sí para WhatsApp | Token permanente de la app de Meta |
| `WHATSAPP_PHONE_NUMBER_ID` | Sí para WhatsApp | ID del número emisor |
| `WHATSAPP_TEMPLATE_NAME` | Recomendada | Plantilla aprobada para avisos fuera de la ventana de 24 h. Cuerpo con 2 variables: título y detalle |
| `WHATSAPP_TEMPLATE_LANG` | No | Default `es_AR` |
| `WHATSAPP_GRAPH_VERSION` | No | Default `v21.0` |

Los avisos de clínica (turno pendiente, cancelación del tutor) usan `clinicas.notif_canales`. Los del tutor usan `tutores.recordatorio_canales`.
