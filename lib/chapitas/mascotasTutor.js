import { generateChapitaQrSvg } from "@/lib/chapitas/chapitaQr";
import {
  getCanonicalInsertChapitaId,
  isDigitalMascotaId,
  newDigitalMascotaId,
  normalizeChapitaId,
} from "@/lib/chapitas/chapitaId";
import {
  composeEspecie,
  esEspecieAve,
  especieDetalleFromValue,
  especieSelectValue,
} from "@/lib/chapitas/especiesMascota";
import {
  IMAGE_COMPRESS_PHOTO,
  IMAGE_UPLOAD_TYPES,
  prepareImageFileForUpload,
} from "@/lib/compressImage";
import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  cancelarCitaTutor,
  sincronizarMascotaPorClinicaCabecera,
} from "@/lib/chapitas/tutorPortal";

const PHOTO_TYPES = IMAGE_UPLOAD_TYPES;
const MAX_PHOTO_BYTES = IMAGE_COMPRESS_PHOTO.maxBytes;

/** Comprime la foto antes de mostrarla o subirla (máx. 4 MB). */
export async function prepareMascotaPhotoFile(file) {
  return prepareImageFileForUpload(file, IMAGE_COMPRESS_PHOTO);
}

/**
 * Sube una foto al bucket mascotas-fotos.
 * @param {string} folderId - carpeta (id de mascota o prefijo clinica/…)
 * @param {File} file
 */
export async function uploadFotoMascota(folderId, file) {
  if (!file) return null;
  file = await prepareMascotaPhotoFile(file);
  if (!PHOTO_TYPES.has(file.type)) {
    throw new Error("La foto tiene que ser JPG, PNG o WebP.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error("La foto no puede superar 4 MB.");
  }
  const extension =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const folder = String(folderId || "tmp").replace(/^\/+|\/+$/g, "") || "tmp";
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from("mascotas-fotos")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    throw new Error(
      /bucket not found/i.test(error.message)
        ? "Falta el bucket mascotas-fotos. Ejecutá supabase/chapitas/07_mascotas_ficha_extendida.sql."
        : "No se pudo subir la foto.",
    );
  }
  const { data } = supabase.storage.from("mascotas-fotos").getPublicUrl(path);
  return data.publicUrl;
}

export const MASCOTA_PHOTO_TYPES = PHOTO_TYPES;
export const MASCOTA_MAX_PHOTO_BYTES = MAX_PHOTO_BYTES;

function especieFromPayload(payload) {
  const select = especieSelectValue(payload?.especie);
  const detalle =
    String(payload?.especie_detalle || "").trim() ||
    especieDetalleFromValue(payload?.especie);
  if (esEspecieAve(select) && !detalle) {
    throw new Error("Indicá qué ave es.");
  }
  return composeEspecie(select, detalle);
}

function buildMascotaRow(tutor, payload, { id, fotoUrl = null, qrSvg = null } = {}) {
  return {
    id,
    tutor_id: tutor.id,
    nombre_mascota: String(payload.nombre_mascota || "").trim(),
    especie: especieFromPayload(payload),
    raza: String(payload.raza || "").trim() || null,
    color: String(payload.color || "").trim() || null,
    sexo: payload.sexo,
    castrado:
      payload.castrado === "si" ? true : payload.castrado === "no" ? false : null,
    temperamento: payload.temperamento || null,
    fecha_nacimiento: payload.fecha_nacimiento || null,
    peso: payload.peso === "" || payload.peso == null ? null : Number(payload.peso),
    nro_chip: String(payload.nro_chip || "").trim() || null,
    enfermedad: String(payload.enfermedad || "").trim() || null,
    medicacion: String(payload.medicacion || "").trim() || null,
    datos_adicionales: String(payload.datos_adicionales || "").trim() || null,
    clinica_cabecera_id: payload.clinica_cabecera_id || null,
    clinica_ref_nombre: String(payload.clinica_ref_nombre || "").trim() || null,
    clinica_ref_direccion: String(payload.clinica_ref_direccion || "").trim() || null,
    clinica_ref_telefono: String(payload.clinica_ref_telefono || "").trim() || null,
    foto_url: fotoUrl,
    nombre_dueno: tutor.nombre_completo || "",
    email_tutor: tutor.email || "",
    telefono_contacto: tutor.telefono || "",
    telefono_secundario: tutor.telefono_secundario || null,
    qr_svg: qrSvg,
  };
}

async function insertMascotaRow(row) {
  const hasClinicaRef = Boolean(
    row.clinica_ref_nombre || row.clinica_ref_direccion || row.clinica_ref_telefono,
  );

  let { data, error } = await supabase.from("mascotas").insert(row).select().single();

  if (
    error &&
    /temperamento/i.test(error.message || "") &&
    /schema cache|does not exist|could not find/i.test(error.message || "") &&
    !/check constraint|violates/i.test(error.message || "")
  ) {
    delete row.temperamento;
    ({ data, error } = await supabase.from("mascotas").insert(row).select().single());
  }

  if (error && /\bcolor\b/i.test(error.message || "")) {
    if (row.color) {
      throw new Error(
        "Falta la columna color. Ejecutá supabase/chapitas/75_mascota_color.sql en Supabase.",
      );
    }
    delete row.color;
    ({ data, error } = await supabase.from("mascotas").insert(row).select().single());
  }

  if (error && /clinica_ref_/i.test(error.message || "")) {
    if (hasClinicaRef) {
      throw new Error(
        "Faltan las columnas de clínica de referencia. Ejecutá supabase/chapitas/38_mascota_clinica_referencia.sql en Supabase y recargá el schema.",
      );
    }
    delete row.clinica_ref_nombre;
    delete row.clinica_ref_direccion;
    delete row.clinica_ref_telefono;
    ({ data, error } = await supabase.from("mascotas").insert(row).select().single());
  }

  if (error && /clinica_cabecera/i.test(error.message || "")) {
    delete row.clinica_cabecera_id;
    ({ data, error } = await supabase.from("mascotas").insert(row).select().single());
  }

  if (error && /fecha_nacimiento|peso/i.test(error.message || "")) {
    delete row.fecha_nacimiento;
    delete row.peso;
    ({ data, error } = await supabase.from("mascotas").insert(row).select().single());
  }

  if (error) {
    const msg = error.message || "";
    if (/nro_sistema|mascota_nro_sistema/i.test(msg)) {
      throw new Error(
        "Falta el número de sistema. Ejecutá supabase/chapitas/66_mascota_nro_sistema.sql en Supabase.",
      );
    }
    if (/mascotas_especie_perro_gato_check|especie_perro_gato/i.test(msg)) {
      throw new Error(
        "Falta actualizar el catálogo de especies. Ejecutá supabase/chapitas/74_mascotas_especie_catalogo.sql en Supabase.",
      );
    }
    if (/mascotas_id_check/i.test(msg) || /violates check constraint.*id/i.test(msg)) {
      throw new Error(
        "Falta habilitar mascotas digitales. Ejecutá supabase/chapitas/31_mascota_digital_vincular_chapita.sql.",
      );
    }
    if (/mascotas_temperamento_check|temperamentos_validos/i.test(msg)) {
      throw new Error(
        "No se pudo guardar más de un temperamento. Ejecutá supabase/chapitas/90_temperamento_multiple.sql en Supabase.",
      );
    }
    throw new Error(msg || "No se pudo crear la mascota.");
  }
  return data;
}

/**
 * Crea una mascota del tutor sin identificador físico (id DIG-…).
 * @param {{ foto?: File|null, fotoUrl?: string|null, skipCabeceraSync?: boolean }} [opts]
 *   skipCabeceraSync: omitir alta en clínica de cabecera (p. ej. si `crearPaciente` ya lo hace).
 */
export async function crearMascotaSinChapita(
  tutor,
  payload,
  { foto, fotoUrl: fotoUrlOpt, skipCabeceraSync = false } = {},
) {
  if (!tutor?.id) throw new Error("Sesión de tutor inválida.");
  const nombre = String(payload.nombre_mascota || "").trim();
  if (!nombre) throw new Error("Ingresá el nombre de la mascota.");
  if (!payload.especie) throw new Error("Elegí la especie.");
  if (!payload.sexo) throw new Error("Elegí el sexo.");
  if (payload.castrado !== "si" && payload.castrado !== "no" && payload.castrado !== "ns") {
    throw new Error("Indicá si está castrado/a.");
  }
  if (!String(payload.temperamento || "").trim()) {
    throw new Error("Indicá al menos un temperamento.");
  }

  const id = newDigitalMascotaId();
  // Si ya hay URL (p. ej. pre-subida desde clínica), usarla para que el sync de cabecera no cree el paciente sin foto.
  const fotoUrl =
    String(fotoUrlOpt || "").trim() || (await uploadFotoMascota(id, foto || null));
  const row = buildMascotaRow(tutor, payload, { id, fotoUrl, qrSvg: null });
  const created = await insertMascotaRow(row);
  const cabeceraId = created?.clinica_cabecera_id || row.clinica_cabecera_id;
  if (cabeceraId && !skipCabeceraSync) {
    try {
      await sincronizarMascotaPorClinicaCabecera(created?.id || id);
    } catch (err) {
      console.error("No se pudo sincronizar la mascota en la clínica de cabecera:", err);
    }
  }
  return created;
}

/**
 * Activa un identificador físico disponible y crea la ficha de mascota para el tutor.
 */
export async function crearMascotaConIdentificador(
  tutor,
  chapitaId,
  payload,
  { foto, fotoUrl: fotoUrlOpt, skipCabeceraSync = false } = {},
) {
  if (!tutor?.id) throw new Error("Sesión de tutor inválida.");
  const disponible = await chapitaDisponibleParaActivar(chapitaId);
  if (!disponible.ok) throw new Error(disponible.message || "Identificador no disponible.");

  const id = disponible.id;
  const fotoUrl =
    String(fotoUrlOpt || "").trim() || (await uploadFotoMascota(id, foto || null));
  let qrSvg = null;
  try {
    qrSvg = await generateChapitaQrSvg(id);
  } catch {
    qrSvg = null;
  }
  const row = buildMascotaRow(tutor, payload, { id, fotoUrl, qrSvg });
  const created = await insertMascotaRow(row);
  const cabeceraId = created?.clinica_cabecera_id || row.clinica_cabecera_id;
  if (cabeceraId && !skipCabeceraSync) {
    try {
      await sincronizarMascotaPorClinicaCabecera(created?.id || id);
    } catch (err) {
      console.error("No se pudo sincronizar la mascota en la clínica de cabecera:", err);
    }
  }
  return created;
}

export async function chapitaDisponibleParaActivar(chapitaCodigo) {
  const id = getCanonicalInsertChapitaId(chapitaCodigo) || normalizeChapitaId(chapitaCodigo);
  if (!id || isDigitalMascotaId(id)) {
    return { ok: false, id: null, message: "Código de identificador no válido." };
  }

  const { data, error } = await supabase.rpc("chapita_disponible_para_activar", {
    p_chapita_id: id,
  });

  if (error) {
    if (/chapita_disponible_para_activar|schema cache|does not exist/i.test(error.message)) {
      // Fallback sin RPC: inventario chapitas + no activada en mascotas.
      const { data: existente } = await supabase
        .from("mascotas")
        .select("id")
        .eq("id", id)
        .maybeSingle();
      if (existente) {
        return { ok: false, id, message: "Ese identificador ya está activado." };
      }
      const { data: enInventario } = await supabase
        .from("chapitas")
        .select("id")
        .eq("id", id)
        .maybeSingle();
      if (enInventario?.id) {
        return { ok: true, id, message: "" };
      }
      return {
        ok: false,
        id,
        message: "Ese identificador no está en inventario o no es válido.",
      };
    }
    return { ok: false, id, message: error.message };
  }

  if (!data) {
    return {
      ok: false,
      id,
      message: "Ese identificador no está disponible (ya usado o no registrado en inventario).",
    };
  }
  return { ok: true, id, message: "" };
}

/**
 * Vincula un identificador físico a una mascota digital del tutor.
 * Migra el id DIG-… → código de identificador.
 */
export async function vincularChapitaAMascotaDigital({
  tutorId,
  mascotaDigitalId,
  chapitaCodigo,
}) {
  if (!tutorId) throw new Error("Sesión de tutor inválida.");
  if (!isDigitalMascotaId(mascotaDigitalId)) {
    throw new Error("Solo se pueden vincular identificadores a mascotas sin identificador.");
  }

  const disponible = await chapitaDisponibleParaActivar(chapitaCodigo);
  if (!disponible.ok) throw new Error(disponible.message);

  const { data, error } = await supabase.rpc("vincular_chapita_a_mascota_digital", {
    p_tutor_id: tutorId,
    p_mascota_digital_id: mascotaDigitalId,
    p_chapita_id: disponible.id,
  });

  if (error) {
    if (/vincular_chapita_a_mascota_digital|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta la función de vínculo. Ejecutá supabase/chapitas/31_mascota_digital_vincular_chapita.sql.",
      );
    }
    throw new Error(error.message || "No se pudo vincular el identificador.");
  }

  // Generar QR de la chapita física (best-effort).
  try {
    const qrSvg = await generateChapitaQrSvg(disponible.id);
    await supabase.from("mascotas").update({ qr_svg: qrSvg }).eq("id", disponible.id);
  } catch {
    /* ignore */
  }

  // Migrar tratamientos / recordatorios del tutor DIG- → chapita.
  try {
    await supabase
      .from("tutor_tratamientos")
      .update({ mascota_id: disponible.id })
      .eq("mascota_id", mascotaDigitalId);
  } catch {
    /* ignore */
  }
  try {
    await supabase
      .from("tutor_recordatorios")
      .update({ mascota_id: disponible.id })
      .eq("mascota_id", mascotaDigitalId);
  } catch {
    /* ignore */
  }

  return { ...(data || {}), chapita_id: disponible.id };
}

const ESTADOS_CITA_CANCELABLES = ["pendiente", "confirmada", "lista_espera", "en_espera"];

function missingDeleteMascotaSchema(error) {
  return /mascotas_delete_tutor|permission denied|row-level security|RLS|42501/i.test(
    `${error?.message || ""} ${error?.code || ""}`,
  );
}

async function listarPacientesClinicaDeMascota(mascotaId) {
  const { data, error } = await supabase
    .from("clinica_pacientes")
    .select("id, clinica_id, nombre, activo")
    .or(`mascota_chapita_id.eq.${mascotaId},chapita_codigo.eq.${mascotaId}`);
  if (error) {
    if (/clinica_pacientes|schema cache|does not exist/i.test(error.message || "")) return [];
    throw new Error(error.message || "No se pudieron buscar las fichas de clínica.");
  }
  return data ?? [];
}

async function cancelarTurnosDePacientes(tutor, pacienteIds) {
  if (!pacienteIds.length) return;
  const { data, error } = await supabase
    .from("clinica_citas")
    .select("id")
    .in("paciente_id", pacienteIds)
    .in("estado", ESTADOS_CITA_CANCELABLES);
  if (error) {
    if (/clinica_citas|schema cache|does not exist/i.test(error.message || "")) return;
    throw new Error(error.message || "No se pudieron revisar los turnos de la mascota.");
  }
  for (const cita of data ?? []) {
    try {
      await cancelarCitaTutor(tutor.id, tutor.email, cita.id);
    } catch (err) {
      console.error("No se pudo cancelar un turno al eliminar la mascota:", err);
    }
  }
}

async function ocultarPacientesEnClinicas(pacienteIds) {
  if (!pacienteIds.length) return;
  const { error } = await supabase
    .from("clinica_pacientes")
    .update({ activo: false })
    .in("id", pacienteIds);
  if (error) {
    if (/activo|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "No se pudo actualizar la ficha en la clínica. Ejecutá supabase/chapitas/11_clinica_operativa.sql.",
      );
    }
    throw new Error(error.message || "No se pudieron actualizar las fichas de clínica.");
  }
}

/**
 * El tutor titular elimina su mascota.
 * Si está en alguna clínica, oculta esas fichas (historial se conserva) y cancela turnos abiertos.
 */
export async function eliminarMascotaTutor(tutor, mascotaId) {
  const tutorId = tutor?.id;
  const id = String(mascotaId || "").trim();
  if (!tutorId) throw new Error("Sesión de tutor inválida.");
  if (!id) throw new Error("Falta la mascota.");

  const { data: mascota, error: readError } = await supabase
    .from("mascotas")
    .select("id, tutor_id, nombre_mascota")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    throw new Error(readError.message || "No se pudo leer la mascota.");
  }
  if (!mascota) throw new Error("No se encontró la mascota.");
  if (String(mascota.tutor_id || "") !== String(tutorId)) {
    throw new Error("Solo el tutor titular puede eliminar esta mascota.");
  }

  const pacientes = await listarPacientesClinicaDeMascota(id);
  const pacienteIds = pacientes.map((p) => p.id).filter(Boolean);
  const activosAntes = pacientes.filter((p) => p.activo !== false).map((p) => p.id);

  await cancelarTurnosDePacientes(tutor, pacienteIds);
  await ocultarPacientesEnClinicas(pacienteIds);

  const { data: deleted, error: deleteError } = await supabase
    .from("mascotas")
    .delete()
    .eq("id", id)
    .eq("tutor_id", tutorId)
    .select("id");

  async function restaurarFichasClinica() {
    if (!activosAntes.length) return;
    await supabase.from("clinica_pacientes").update({ activo: true }).in("id", activosAntes);
  }

  if (deleteError) {
    await restaurarFichasClinica();
    throw new Error(
      missingDeleteMascotaSchema(deleteError)
        ? "Falta habilitar el borrado de mascotas. Ejecutá supabase/chapitas/93_tutor_eliminar_mascota.sql en Supabase."
        : deleteError.message || "No se pudo eliminar la mascota.",
    );
  }
  if (!deleted?.length) {
    await restaurarFichasClinica();
    throw new Error(
      "No se pudo eliminar la mascota. Ejecutá supabase/chapitas/93_tutor_eliminar_mascota.sql en Supabase.",
    );
  }

  return { id, nombre: mascota.nombre_mascota, clinicas: pacientes.length };
}
