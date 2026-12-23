import { MENSAJE_FALTA_ESQUEMA_ACEPTACION } from "@/lib/chapitas/aceptacionLegal";
import { supabase } from "@/lib/chapitas/supabaseClient";
import { escapeLike, orIlike, sanitizeSearchTerm } from "@/lib/chapitas/postgrestSearch";

export function normalizePhoneDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

/**
 * La ficha pública del QR lee contacto denormalizado en `mascotas`
 * (no hace join a `tutores`). Hay que refrescarlo al cambiar el perfil.
 */
export async function propagarContactoTutorAMascotas(tutorId, tutor) {
  if (!tutorId || !tutor) return;
  const patch = {
    nombre_dueno: String(tutor.nombre_completo || "").trim(),
    telefono_contacto: String(tutor.telefono || "").trim(),
    telefono_secundario: tutor.telefono_secundario
      ? String(tutor.telefono_secundario).trim()
      : null,
  };
  if (Object.prototype.hasOwnProperty.call(tutor, "email")) {
    patch.email_tutor = String(tutor.email || "").trim().toLowerCase();
  }
  const { error } = await supabase.from("mascotas").update(patch).eq("tutor_id", tutorId);
  if (error && !/mascotas|schema cache|does not exist/i.test(error.message || "")) {
    console.error("No se pudo propagar contacto del tutor a mascotas (QR):", error);
  }
}

const TUTOR_ADMIN_SELECT =
  "id, nombre_completo, email, telefono, telefono_secundario, direccion, dni, clinica_preferida_id, creado_en";
const TUTOR_ADMIN_SELECT_LEGACY =
  "id, nombre_completo, email, telefono, telefono_secundario, direccion, creado_en";

/** Búsqueda admin bajo demanda. Sin texto: últimos `limit` (default 5). */
export async function buscarTutoresAdmin(q, { limit = 5, recientesOnly = false } = {}) {
  const term = sanitizeSearchTerm(q);
  const onlyRecent = recientesOnly || term.length < 2;

  let query = supabase.from("tutores").select(TUTOR_ADMIN_SELECT);
  if (!onlyRecent) {
    const filter = orIlike(
      ["nombre_completo", "email", "telefono", "telefono_secundario", "dni"],
      term,
    );
    if (filter) query = query.or(filter);
  }
  let { data, error } = await query.order("creado_en", { ascending: false }).limit(limit);

  if (error && /dni|schema cache|does not exist/i.test(error.message || "")) {
    let legacy = supabase.from("tutores").select(TUTOR_ADMIN_SELECT_LEGACY);
    if (!onlyRecent) {
      const filter = orIlike(
        ["nombre_completo", "email", "telefono", "telefono_secundario"],
        term,
      );
      if (filter) legacy = legacy.or(filter);
    }
    ({ data, error } = await legacy.order("creado_en", { ascending: false }).limit(limit));
  }
  if (error) {
    throw new Error(
      /tutores|schema cache|does not exist/i.test(error.message || "")
        ? "Falta la tabla de tutores. Ejecutá supabase/chapitas/09_tutores.sql en Supabase."
        : error.message || "No se pudieron buscar tutores.",
    );
  }
  return data ?? [];
}

export async function actualizarTutor(id, fields) {
  if (!id) throw new Error("Falta el tutor.");
  const payload = {};
  if (fields.nombreCompleto != null || fields.nombre_completo != null) {
    payload.nombre_completo = String(fields.nombreCompleto ?? fields.nombre_completo).trim();
  }
  if (fields.email != null) payload.email = String(fields.email).trim().toLowerCase();
  if (fields.telefono != null) payload.telefono = String(fields.telefono).trim();
  if (fields.telefonoSecundario != null || fields.telefono_secundario != null) {
    const v = String(fields.telefonoSecundario ?? fields.telefono_secundario ?? "").trim();
    payload.telefono_secundario = v || null;
  }
  if (fields.direccion != null) {
    const v = String(fields.direccion).trim();
    payload.direccion = v || null;
  }
  if (fields.dni != null) {
    const v = String(fields.dni).trim();
    payload.dni = v || null;
  }
  if (fields.clinicaPreferidaId != null || fields.clinica_preferida_id != null) {
    payload.clinica_preferida_id =
      (fields.clinicaPreferidaId ?? fields.clinica_preferida_id) || null;
  }

  let { data, error } = await supabase
    .from("tutores")
    .update(payload)
    .eq("id", id)
    .select(TUTOR_ADMIN_SELECT)
    .single();

  if (error && /dni|schema cache|does not exist/i.test(error.message || "")) {
    delete payload.dni;
    ({ data, error } = await supabase
      .from("tutores")
      .update(payload)
      .eq("id", id)
      .select(TUTOR_ADMIN_SELECT_LEGACY)
      .single());
  }
  if (error && /clinica_preferida|schema cache|does not exist/i.test(error.message || "")) {
    delete payload.clinica_preferida_id;
    delete payload.dni;
    ({ data, error } = await supabase
      .from("tutores")
      .update(payload)
      .eq("id", id)
      .select(TUTOR_ADMIN_SELECT_LEGACY)
      .single());
  }
  if (error && /direccion|schema cache|does not exist/i.test(error.message || "")) {
    delete payload.direccion;
    delete payload.dni;
    delete payload.clinica_preferida_id;
    ({ data, error } = await supabase
      .from("tutores")
      .update(payload)
      .eq("id", id)
      .select("id, nombre_completo, email, telefono, telefono_secundario, creado_en")
      .single());
  }

  if (error) {
    if (error.code === "23505") {
      throw new Error("Ese email ya está registrado como tutor.");
    }
    if (/permission|policy|RLS|is_superadmin/i.test(error.message || "")) {
      throw new Error("Sin permiso para editar tutores (necesitás ser superadmin).");
    }
    throw new Error(error.message || "No se pudo actualizar el tutor.");
  }

  if (data) {
    const syncPayload = {
      nombre_completo: data.nombre_completo,
      telefono: data.telefono,
      telefono_secundario: data.telefono_secundario,
      direccion: data.direccion ?? null,
    };
    if (Object.prototype.hasOwnProperty.call(data, "dni")) {
      syncPayload.dni = data.dni || null;
    }
    const { error: syncErr } = await supabase
      .from("clinica_clientes")
      .update(syncPayload)
      .eq("tutor_id", id);
    if (syncErr && /dni|schema cache|does not exist/i.test(syncErr.message || "")) {
      delete syncPayload.dni;
      await supabase.from("clinica_clientes").update(syncPayload).eq("tutor_id", id);
    }
    await propagarContactoTutorAMascotas(id, data);
  }

  return data;
}

/** El usuario de Supabase Auth solo se puede borrar desde el servidor. */
async function eliminarAccesoTutor(email) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch("/api/admin/tutores/eliminar-acceso", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${data.session?.access_token || ""}`,
    },
    body: JSON.stringify({ email }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(json.error || `Error ${res.status}`);
  return json;
}

/**
 * Borra el tutor Aguará, sus fichas de cliente en clínicas
 * (si no, la clínica sigue mostrando el dueño como “Local”) y su cuenta de acceso.
 *
 * @returns {Promise<{ aviso: string }>} `aviso` explica si la cuenta de acceso quedó sin borrar.
 */
export async function eliminarTutor(id, { email = null } = {}) {
  if (!id) throw new Error("Falta el tutor.");

  // RLS filtra un DELETE sin devolver error: se valida antes para no dejar el borrado a medias.
  const { data: esAdmin, error: adminErr } = await supabase.rpc("check_is_superadmin");
  if (adminErr || !esAdmin) {
    throw new Error(
      "La sesión actual no es de administrador. Volvé a ingresar al panel; no se borró nada.",
    );
  }

  const { data: clientesByTutor, error: clientesErr } = await supabase
    .from("clinica_clientes")
    .select("id")
    .eq("tutor_id", id);
  if (clientesErr) {
    throw new Error(
      clientesErr.message || "No se pudieron buscar los clientes vinculados al tutor.",
    );
  }

  let clienteIds = (clientesByTutor || []).map((c) => c.id);

  // Por si ya quedó desvinculado (tutor_id null) pero sigue el cliente local con el mismo email.
  const emailNorm = String(email || "").trim().toLowerCase();
  if (emailNorm) {
    const { data: byEmail } = await supabase
      .from("clinica_clientes")
      .select("id")
      .ilike("email", escapeLike(emailNorm));
    for (const row of byEmail || []) {
      if (!clienteIds.includes(row.id)) clienteIds.push(row.id);
    }
  }

  if (clienteIds.length) {
    const { error: pacErr } = await supabase
      .from("clinica_pacientes")
      .delete()
      .in("cliente_id", clienteIds);
    if (pacErr) {
      throw new Error(
        /foreign key|restrict|violates/i.test(pacErr.message || "")
          ? "No se pudo borrar: el tutor tiene mascotas/historial en una clínica que no se pueden eliminar solos."
          : pacErr.message || "No se pudieron eliminar las mascotas de clínica del tutor.",
      );
    }

    const { data: borrados, error: cliErr } = await supabase
      .from("clinica_clientes")
      .delete()
      .in("id", clienteIds)
      .select("id");
    if (cliErr || (borrados?.length ?? 0) < clienteIds.length) {
      throw new Error(
        cliErr?.message || "No se pudieron eliminar los clientes de clínica del tutor.",
      );
    }
  }

  // Mascotas Aguará del tutor (si no, quedan huérfanas con tutor_id null).
  const { error: masErr } = await supabase.from("mascotas").delete().eq("tutor_id", id);
  const { data: restantes } = await supabase.from("mascotas").select("id").eq("tutor_id", id);
  if (masErr || restantes?.length) {
    throw new Error(masErr?.message || "No se pudieron eliminar las mascotas del tutor.");
  }

  const { data: borrado, error } = await supabase
    .from("tutores")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) {
    if (/permission|policy|RLS|is_superadmin/i.test(error.message || "")) {
      throw new Error(
        "Sin permiso para eliminar tutores. Ejecutá supabase/chapitas/73_tutores_admin_crud.sql en Supabase.",
      );
    }
    throw new Error(error.message || "No se pudo eliminar el tutor.");
  }
  if (!borrado?.length) {
    throw new Error(
      "La base no permitió borrar el tutor. Ejecutá supabase/chapitas/73_tutores_admin_crud.sql en Supabase.",
    );
  }

  if (!emailNorm) return { aviso: "" };
  try {
    const acceso = await eliminarAccesoTutor(emailNorm);
    return {
      aviso:
        acceso.cuenta === "conservada"
          ? `La cuenta de acceso se conservó porque ${acceso.motivo}.`
          : "",
    };
  } catch (err) {
    // La ficha ya no existe: se informa sin tratar el borrado como fallido.
    return {
      aviso: `No se pudo borrar la cuenta de acceso (${err instanceof Error ? err.message : "error"}). Borrala en Supabase → Authentication → Users.`,
    };
  }
}

export async function buscarTutorPorContacto({ email, telefono }) {
  const { data, error } = await supabase.rpc("buscar_tutor_por_contacto", {
    p_email: email?.trim() || null,
    p_telefono: telefono?.trim() || null,
  });

  if (error) {
    throw new Error(
      /buscar_tutor_por_contacto|schema cache|does not exist/i.test(error.message)
        ? "Falta la tabla de tutores. Ejecutá supabase/chapitas/09_tutores.sql en Supabase."
        : "No se pudo buscar el tutor. Intentá de nuevo.",
    );
  }

  return {
    tutor: data?.tutor ?? null,
    mascotas: Array.isArray(data?.mascotas) ? data.mascotas : [],
  };
}

export async function crearTutor({
  nombreCompleto,
  email,
  telefono,
  telefonoSecundario,
  direccion,
  dni,
  clinicaPreferidaId,
  termsVersion,
}) {
  const payload = {
    nombre_completo: nombreCompleto.trim(),
    email: email.trim().toLowerCase(),
    telefono: telefono.trim(),
    telefono_secundario: telefonoSecundario?.trim() || null,
    direccion: direccion?.trim() || null,
    dni: dni?.trim() || null,
    clinica_preferida_id: clinicaPreferidaId || null,
  };
  // Solo cuando el propio tutor acepta; las altas de clínica o admin no lo mandan.
  if (termsVersion) payload.terms_version = termsVersion;

  let { data, error } = await supabase
    .from("tutores")
    .insert(payload)
    .select(
      "id, nombre_completo, email, telefono, telefono_secundario, direccion, dni, clinica_preferida_id",
    )
    .single();

  // La aceptación no se puede descartar en silencio como las columnas de compatibilidad.
  if (error && /terms_version|accepted_at/i.test(error.message)) {
    throw new Error(MENSAJE_FALTA_ESQUEMA_ACEPTACION);
  }

  // Compat: si aún no corrieron 48_cliente_tutor_dni.sql
  if (error && /dni|schema cache|does not exist/i.test(error.message)) {
    delete payload.dni;
    ({ data, error } = await supabase
      .from("tutores")
      .insert(payload)
      .select(
        "id, nombre_completo, email, telefono, telefono_secundario, direccion, clinica_preferida_id",
      )
      .single());
  }

  // Compat: si aún no corrieron columnas nuevas
  if (error && /clinica_preferida|schema cache|does not exist/i.test(error.message)) {
    delete payload.clinica_preferida_id;
    delete payload.dni;
    ({ data, error } = await supabase
      .from("tutores")
      .insert(payload)
      .select("id, nombre_completo, email, telefono, telefono_secundario, direccion")
      .single());
  }

  // Compat: si aún no corrieron 13_tutor_portal.sql (columna direccion)
  if (error && /direccion|schema cache|does not exist/i.test(error.message)) {
    delete payload.direccion;
    delete payload.dni;
    delete payload.clinica_preferida_id;
    ({ data, error } = await supabase
      .from("tutores")
      .insert(payload)
      .select("id, nombre_completo, email, telefono, telefono_secundario")
      .single());
  }

  if (error) {
    if (error.code === "23505") {
      const found = await buscarTutorPorContacto({
        email: payload.email,
        telefono: payload.telefono,
      });
      if (found.tutor) return found.tutor;
      throw new Error("Ese email ya está registrado como tutor.");
    }
    if (/tutores|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta la tabla de tutores. Ejecutá supabase/chapitas/09_tutores.sql en Supabase.",
      );
    }
    throw new Error("No se pudo guardar el tutor.");
  }

  return data;
}

export async function listarMascotasDelTutor(tutorId) {
  if (!tutorId) return [];
  const { data, error } = await supabase
    .from("mascotas")
    .select("id, nombre_mascota, especie, foto_url")
    .eq("tutor_id", tutorId)
    .order("creado_en", { ascending: false });

  if (error) {
    console.error(error);
    return [];
  }
  return data ?? [];
}
