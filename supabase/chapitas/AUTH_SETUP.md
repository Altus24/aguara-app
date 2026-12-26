# Auth tutor / clínica (Google, email, 2FA)

Ejecutá primero `92_auth_tutor_clinica.sql`. Después configurá el panel.

Dominio de producción: `https://aguara-app.com`  
Local: `http://localhost:3000`

## 1. SQL

Supabase → SQL Editor → pegá y corré `92_auth_tutor_clinica.sql`. Si ya está aplicado, corré también `98_auth_estado_tras_registro.sql`.

## 2. Google Cloud

1. Entrá a [Google Cloud Console](https://console.cloud.google.com/) y elegí o creá un proyecto.
2. APIs y servicios → Pantalla de consentimiento OAuth: tipo Externo, nombre **Aguará**, email de soporte.
3. Credenciales → Crear credenciales → ID de cliente OAuth → Aplicación web.
4. Orígenes autorizados de JavaScript:
   - `http://localhost:3000`
   - `https://aguara-app.com`
5. URI de redirección autorizados (el de **Supabase**, no el de la app):
   - `https://<PROJECT_REF>.supabase.co/auth/v1/callback`  
     El `PROJECT_REF` está en Supabase → Project Settings → API → Project URL.
6. Copiá Client ID y Client Secret. No los pegues en el repo ni en chats.

### Branding (para que Google no muestre `….supabase.co`)

Google muestra el dominio del callback (`https://<PROJECT_REF>.supabase.co`) hasta que el branding de la app esté publicado y verificado.

1. Google Auth Platform → Branding.
2. Nombre de la app: **Aguará** (o **Aguara-app**).
3. Logo, email de soporte, página de inicio, política de privacidad y términos, todos en `https://aguara-app.com`.
4. Dominios autorizados: `aguara-app.com` y el dominio de Supabase si Google lo pide.
5. Verificá el dominio en Google Search Console, después **Verify branding** y **Publish branding**.
6. Mientras el estado sea **Testing**, agregá como usuarios de prueba los Gmail con los que vas a entrar.

Un dominio propio de Supabase (por ejemplo `auth.aguara-app.com`, add-on de plan pago) cambia el texto `supabase.co` por tu dominio. El nombre de la app lo pone el branding de Google.

## 3. Supabase → Authentication → Providers → Google

- Enable
- Client ID y Client Secret de Google
- Guardar

## 4. Supabase → Authentication → URL configuration

**Site URL:** `https://aguara-app.com`

**Redirect URLs** (agregá todas). Supabase compara la URL completa, incluido el query string. Si no coincide, manda al **Site URL** de producción y en local terminás en la landing de `aguara-app.com`.

- `http://localhost:3000/**`
- `http://127.0.0.1:3000/**`
- `https://aguara-app.com/**`
- `https://www.aguara-app.com/**`

Si el dev server no corre en el puerto 3000, agregá también ese puerto.

## 5. Email

Authentication → Providers → Email: dejá **Confirm email** activado.

Authentication → Email templates, en español:

**Confirm signup** — asunto: `Confirmá tu cuenta en Aguará`

```html
<h2>Confirmá tu cuenta</h2>
<p>Para activar tu ingreso a Aguará, abrí este enlace:</p>
<p><a href="{{ .ConfirmationURL }}">Confirmar cuenta</a></p>
<p>Si no pediste esta cuenta, ignorá este mensaje.</p>
```

**Reset password** — asunto: `Restablecé tu contraseña de Aguará`

```html
<h2>Restablecer contraseña</h2>
<p>Pediste cambiar la contraseña de Aguará. El enlace vence en poco tiempo:</p>
<p><a href="{{ .ConfirmationURL }}">Elegir una contraseña nueva</a></p>
<p>Si no fuiste vos, ignorá este mensaje.</p>
```

Si usás SMTP propio, cargalo en Authentication → SMTP.

## 6. 2FA (TOTP)

Authentication → Multi-Factor: habilitá **App Authenticator (TOTP)** para enroll y verify.

No hace falta SMS.

## 7. Probar

1. Registro tutor o clínica con contraseña segura → email de confirmación → login con esa misma contraseña (el email como contraseña ya no vale).
2. Continuar con Google (tutor y clínica).
3. Olvidé mi contraseña.
4. Cuenta vieja: email + el mismo email como contraseña → aviso en el panel.
5. Activar 2FA en Perfil (tutor) o Configuración → Seguridad (clínica).
