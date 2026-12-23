import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { escapeLike } from "@/lib/chapitas/postgrestSearch";

const SIN_SESION = { auth: { persistSession: false, autoRefreshToken: false } };

function responderError(error, status) {
  return NextResponse.json({ ok: false, error }, { status });
}

async function filas(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function buscarUsuarioPorEmail(admin, email) {
  const perPage = 200;
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(error.message);
    const user = data.users.find((u) => String(u.email || "").toLowerCase() === email);
    if (user) return user;
    if (data.users.length < perPage) return null;
  }
}

/**
 * Borra el usuario de Supabase Auth de un tutor ya eliminado.
 * Solo superadmin, y solo si la cuenta no la usa nadie más.
 */
export async function POST(request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    // Sin fallback a la anon key: la API de administración de Auth no la acepta.
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return responderError("Falta la sesión de administrador.", 401);

    const solicitante = createClient(url, anonKey, {
      ...SIN_SESION,
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: esAdmin, error: adminError } = await solicitante.rpc("check_is_superadmin");
    if (adminError || !esAdmin) return responderError("Sin permiso de administrador.", 403);

    if (!serviceKey) {
      return responderError("Falta SUPABASE_SERVICE_ROLE_KEY en el servidor.", 500);
    }

    const body = await request.json().catch(() => ({}));
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    if (!email) return responderError("Falta el email.", 400);

    const admin = createClient(url, serviceKey, SIN_SESION);
    const emailExacto = escapeLike(email);
    const conservar = (motivo) => NextResponse.json({ ok: true, cuenta: "conservada", motivo });

    if ((await filas(admin.from("tutores").select("id").ilike("email", emailExacto))).length) {
      return responderError("Todavía existe una ficha de tutor con ese email.", 409);
    }
    if ((await filas(admin.from("clinicas").select("id").ilike("email", emailExacto))).length) {
      return conservar("también es la cuenta de una clínica");
    }

    const user = await buscarUsuarioPorEmail(admin, email);
    if (!user) return NextResponse.json({ ok: true, cuenta: "sin_cuenta" });

    if ((await filas(admin.from("admin_users").select("user_id").eq("user_id", user.id))).length) {
      return conservar("es una cuenta de administrador");
    }
    if ((await filas(admin.from("clinicas").select("id").eq("auth_user_id", user.id))).length) {
      return conservar("también es la cuenta de una clínica");
    }
    if ((await filas(admin.from("tutores").select("id").eq("auth_user_id", user.id))).length) {
      return conservar("está vinculada a otra ficha de tutor");
    }

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, cuenta: "eliminada" });
  } catch (error) {
    console.error("[api/admin/tutores/eliminar-acceso]", error);
    return responderError(error instanceof Error ? error.message : "error", 500);
  }
}
