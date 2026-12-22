import {
  getCanonicalInsertChapitaId,
  isDigitalMascotaId,
  normalizeChapitaId,
} from "@/lib/chapitas/chapitaId";
import { supabase } from "@/lib/chapitas/supabaseClient";

const COLUMNAS_OPCIONALES = [
  "alergias",
  "color",
  "medicacion",
  "datos_adicionales",
  "enfermedad",
  "temperamento",
  "castrado",
  "fallecido",
  "fallecido_desde",
  "foto_url",
  "nro_chip",
  "email_tutor",
  "telefono_secundario",
];

/** Id de `mascotas` vinculado a una ficha clínica (incluye DIG-… interno). */
export function resolverIdMascotaPublica(pacienteOrId) {
  const raw =
    typeof pacienteOrId === "string" || typeof pacienteOrId === "number"
      ? pacienteOrId
      : pacienteOrId?.mascota_chapita_id || pacienteOrId?.chapita_codigo || null;
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if (isDigitalMascotaId(trimmed)) return trimmed;
  return getCanonicalInsertChapitaId(trimmed) || normalizeChapitaId(trimmed) || trimmed;
}

function patchContactoQr(contacto) {
  const patch = {
    nombre_dueno: String(contacto.nombre_completo || contacto.nombre_dueno || "").trim(),
    telefono_contacto: String(contacto.telefono || contacto.telefono_contacto || "").trim(),
    telefono_secundario: contacto.telefono_secundario
      ? String(contacto.telefono_secundario).trim()
      : null,
  };
  if (
    Object.prototype.hasOwnProperty.call(contacto, "email") ||
    Object.prototype.hasOwnProperty.call(contacto, "email_tutor")
  ) {
    patch.email_tutor = String(contacto.email || contacto.email_tutor || "")
      .trim()
      .toLowerCase();
  }
  return patch;
}

async function updateMascotaQrConCompat(mascotaId, patch) {
  if (!mascotaId || !patch || !Object.keys(patch).length) return;
  const payload = { ...patch };

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const { error } = await supabase.from("mascotas").update(payload).eq("id", mascotaId);
    if (!error) return;

    const msg = `${error.message || ""} ${error.details || ""}`;
    let stripped = false;
    for (const col of COLUMNAS_OPCIONALES) {
      if (Object.prototype.hasOwnProperty.call(payload, col) && new RegExp(`\\b${col}\\b`, "i").test(msg)) {
        delete payload[col];
        if (col === "fallecido") delete payload.fallecido_desde;
        stripped = true;
      }
    }
    if (!stripped) {
      if (!/mascotas|schema cache|does not exist/i.test(msg)) {
        console.error("No se pudo actualizar la ficha pública del QR:", error);
      }
      return;
    }
    if (!Object.keys(payload).length) return;
  }
}

/**
 * Espeja en `mascotas` los datos que ve quien escanea el QR.
 * Best-effort: no bloquea el guardado clínico si falla el espejo.
 */
export async function espejarPacienteEnFichaQr(paciente, extras = {}) {
  const mascotaId = resolverIdMascotaPublica(paciente);
  if (!mascotaId || !paciente) return;

  const patch = {
    nombre_mascota: paciente.nombre,
    especie: paciente.especie || null,
    raza: paciente.raza || null,
    sexo: paciente.sexo || null,
    fecha_nacimiento: paciente.fecha_nacimiento || null,
    peso: paciente.peso,
    color: paciente.color || null,
    nro_chip: paciente.chip || null,
    enfermedad: paciente.enfermedad || null,
    alergias: paciente.alergias || null,
    temperamento: paciente.temperamento || null,
    castrado: paciente.castrado === true || paciente.castrado === false ? paciente.castrado : null,
    datos_adicionales: paciente.notas || null,
  };
  if (paciente.foto_url !== undefined) patch.foto_url = paciente.foto_url || null;
  if (extras.medicacion !== undefined) {
    patch.medicacion = String(extras.medicacion || "").trim() || null;
  }
  if (extras.fallecido !== undefined) {
    patch.fallecido = Boolean(extras.fallecido);
    patch.fallecido_desde = extras.fallecido ? extras.fallecido_desde || null : null;
  }

  await updateMascotaQrConCompat(mascotaId, patch);
}

export async function espejarFotoEnFichaQr(paciente, fotoUrl) {
  const mascotaId = resolverIdMascotaPublica(paciente);
  if (!mascotaId) return;
  await updateMascotaQrConCompat(mascotaId, { foto_url: fotoUrl || null });
}

export async function espejarFallecidoEnFichaQr(paciente, fallecido, fallecidoDesde) {
  const mascotaId = resolverIdMascotaPublica(paciente);
  if (!mascotaId) return;
  await updateMascotaQrConCompat(mascotaId, {
    fallecido: Boolean(fallecido),
    fallecido_desde: fallecido ? fallecidoDesde || null : null,
  });
}

/** Contacto de un cliente local (sin tutor Aguará) hacia las fichas QR de sus mascotas. */
export async function propagarContactoClienteLocalAFichasQr(clienteId, cliente) {
  if (!clienteId || !cliente) return;

  const { data, error } = await supabase
    .from("clinica_pacientes")
    .select("mascota_chapita_id, chapita_codigo")
    .eq("cliente_id", clienteId);
  if (error) {
    if (!/clinica_pacientes|schema cache|does not exist/i.test(error.message || "")) {
      console.error("No se pudieron leer pacientes para sincronizar el QR:", error);
    }
    return;
  }

  const ids = [
    ...new Set((data || []).map((row) => resolverIdMascotaPublica(row)).filter(Boolean)),
  ];
  if (!ids.length) return;

  const patch = patchContactoQr(cliente);
  const { error: updErr } = await supabase.from("mascotas").update(patch).in("id", ids);
  if (updErr && !/mascotas|schema cache|does not exist/i.test(updErr.message || "")) {
    console.error("No se pudo propagar contacto del cliente a la ficha QR:", updErr);
  }
}
