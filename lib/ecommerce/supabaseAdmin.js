import { createClient } from "@supabase/supabase-js";

/** Cliente Supabase con service role para órdenes / webhooks (sin sesión de usuario). */
export function getEcommerceAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Faltan variables de Supabase para operaciones de ecommerce.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
