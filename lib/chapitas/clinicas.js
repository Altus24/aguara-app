import { MENSAJE_FALTA_ESQUEMA_ACEPTACION_CLINICA } from "@/lib/chapitas/aceptacionLegal";
import { supabase } from "@/lib/chapitas/supabaseClient";
import { normalizeClinicEmail } from "@/lib/chapitas/clinicSession";
import { orIlike, sanitizeSearchTerm } from "@/lib/chapitas/postgrestSearch";
import {
  CLINICA_ESTADO_APROBADA,
  CLINICA_ESTADO_PENDIENTE,
  CLINICA_ESTADO_RECHAZADA,
} from "@/lib/chapitas/clinicaRegistro";
import {
  normalizeEspeciesAceptadas,
  normalizeEspeciesOtros,
} from "@/lib/chapitas/especiesClinica";
import { normalizeRecetaConfig } from "@/lib/chapitas/recetaConfig";
import {
  formatEspecialidades,
  normalizeEspecialidades,
  parseEspecialidades,
} from "@/lib/chapitas/especialidadesVet";
import { DIAS_PRUEBA_AL_APROBAR, fechaAccesoDesdeDias } from "@/lib/chapitas/clinicaAcceso";
import {
  assertFranjaDentroAperturaClinica,
  horariosAperturaClinica,
} from "@/lib/chapitas/agendaSlots";
import { normalizeZonasCobertura } from "@/lib/chapitas/ubicacionesAr";
import { normalizeNotifCanales } from "@/lib/chapitas/notifCanales";
import {
  IMAGE_COMPRESS_LOGO,
  IMAGE_UPLOAD_TYPES,
  prepareImageFileForUpload,
} from "@/lib/compressImage";

const CLINICA_SELECT =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura, especies_aceptadas, especies_otros, especialidades, acceso_hasta";

const CLINICA_SELECT_SIN_ACCESO =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura, especies_aceptadas, especies_otros, especialidades";

const CLINICA_SELECT_SIN_ESPECIALIDADES =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura, especies_aceptadas, especies_otros";

const CLINICA_SELECT_SIN_ESPECIES_OTROS =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura, especies_aceptadas";

const CLINICA_SELECT_SIN_ESPECIES =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura";

const CLINICA_SELECT_SIN_ZONAS =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial";

const CLINICA_SELECT_SIN_LOCAL =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config, estado_registro, solicitado_en, aprobado_en, director_tecnico_id";

const CLINICA_SELECT_SIN_REGISTRO =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url, receta_config";

const CLINICA_SELECT_SIN_RECETA =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor, logo_url";

const LOGO_MAX_BYTES = IMAGE_COMPRESS_LOGO.maxBytes;
const LOGO_TYPES = IMAGE_UPLOAD_TYPES;

function migrationHintForClinicaSchemaError(message = "") {
  if (/codigo_sistema|clinica_producto_categorias.*codigo/i.test(message)) {
    return "80_clinica_producto_categorias_codigo_sistema.sql";
  }
  if (/clinica_producto_categorias/i.test(message)) {
    return "57_clinica_producto_categorias.sql";
  }
  if (/clinica_proveedores/i.test(message)) {
    return "56_clinica_proveedores.sql";
  }
  if (/clinica_productos/i.test(message)) {
    return "54_clinica_productos_stock_precios.sql (y 55/57 si aplica)";
  }
  if (/relation[^']*clinicas[^_]|table[^']*\bclinicas\b/i.test(message)) {
    return "10_clinicas.sql";
  }
  return null;
}

function missingTableError(error, label = "clínicas") {
  const message = error?.message || "";
  if (!/clinicas|clinica_|schema cache|does not exist|column/i.test(message)) {
    return null;
  }

  const migration = migrationHintForClinicaSchemaError(message);
  if (migration) {
    return new Error(
      `Falta el esquema de ${label}. Ejecutá supabase/chapitas/${migration} en Supabase.`,
    );
  }

  if (/clinica_/i.test(message)) {
    return new Error(
      `Falta el esquema de ${label}. Revisá las migraciones en supabase/chapitas/ (p. ej. 57 categorías, 56 proveedores, 54–55 productos).`,
    );
  }

  return new Error(
    `Falta el esquema de ${label}. Ejecutá supabase/chapitas/10_clinicas.sql en Supabase.`,
  );
}

export async function subirLogoClinica(clinicaId, file) {
  const prepared = await prepareImageFileForUpload(file, IMAGE_COMPRESS_LOGO);
  if (!prepared) throw new Error("Seleccioná una imagen.");
  if (!LOGO_TYPES.has(prepared.type)) {
    throw new Error("El logo tiene que ser JPG, PNG o WebP.");
  }
  if (prepared.size > LOGO_MAX_BYTES) {
    throw new Error("El logo no puede superar 2 MB.");
  }
  file = prepared;
  const extension =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${clinicaId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from("clinica-logos").upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) {
    throw new Error(
      /bucket not found/i.test(uploadError.message)
        ? "Falta el bucket clinica-logos. Ejecutá supabase/chapitas/44_clinica_logo.sql."
        : uploadError.message || "No se pudo subir el logo.",
    );
  }
  const { data } = supabase.storage.from("clinica-logos").getPublicUrl(path);
  return data.publicUrl;
}

const CLINICA_SELECT_LEGACY =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, permite_citas_tutor";

function withClinicaFallbacks(row) {
  if (!row) return row;
  return {
    ...row,
    logo_url: row.logo_url ?? null,
    receta_config: normalizeRecetaConfig(row.receta_config),
    estado_registro: row.estado_registro || CLINICA_ESTADO_APROBADA,
    solicitado_en: row.solicitado_en ?? null,
    aprobado_en: row.aprobado_en ?? null,
    director_tecnico_id: row.director_tecnico_id ?? null,
    sin_local_comercial: Boolean(row.sin_local_comercial),
    zonas_cobertura: normalizeZonasCobertura(row.zonas_cobertura),
    especies_aceptadas: normalizeEspeciesAceptadas(
      row.especies_aceptadas,
      row.especies_otros,
    ),
    especies_otros: normalizeEspeciesOtros(row.especies_otros, row.especies_aceptadas),
    especialidades: normalizeEspecialidades(row.especialidades),
    acceso_hasta: row.acceso_hasta ?? null,
    notif_push_mobile: Boolean(row.notif_push_mobile),
    notif_canales: normalizeNotifCanales(row.notif_canales),
  };
}

function isMissingColumnError(error, column) {
  return new RegExp(`${column}|schema cache|does not exist`, "i").test(error?.message || "");
}

async function selectClinica(buildQuery) {
  const conNotif = await buildQuery(`${CLINICA_SELECT}, notif_push_mobile, notif_canales`);
  if (!conNotif.error) return withClinicaFallbacks(conNotif.data);

  const baseError = /notif_push_mobile|notif_canales/i.test(conNotif.error.message || "")
    ? null
    : conNotif.error;

  const full = baseError ? { error: baseError, data: null } : await buildQuery(CLINICA_SELECT);
  if (!full.error) return withClinicaFallbacks(full.data);

  if (isMissingColumnError(full.error, "acceso_hasta")) {
    const sinAcceso = await buildQuery(CLINICA_SELECT_SIN_ACCESO);
    if (!sinAcceso.error) return withClinicaFallbacks(sinAcceso.data);
    return selectClinicaFallbackEspecialidades(buildQuery, sinAcceso.error);
  }

  return selectClinicaFallbackEspecialidades(buildQuery, full.error);
}

async function selectClinicaFallbackEspecialidades(buildQuery, previousError) {
  if (isMissingColumnError(previousError, "especialidades")) {
    const sinEsp = await buildQuery(CLINICA_SELECT_SIN_ESPECIALIDADES);
    if (!sinEsp.error) return withClinicaFallbacks(sinEsp.data);
    return selectClinicaFallbackEspeciesOtros(buildQuery, sinEsp.error);
  }

  return selectClinicaFallbackEspeciesOtros(buildQuery, previousError);
}

async function selectClinicaFallbackEspeciesOtros(buildQuery, previousError) {
  if (isMissingColumnError(previousError, "especies_otros")) {
    const sinOtros = await buildQuery(CLINICA_SELECT_SIN_ESPECIES_OTROS);
    if (!sinOtros.error) return withClinicaFallbacks(sinOtros.data);
    return selectClinicaFallbackEspecies(buildQuery, sinOtros.error);
  }

  return selectClinicaFallbackEspecies(buildQuery, previousError);
}

async function selectClinicaFallbackEspecies(buildQuery, previousError) {
  if (isMissingColumnError(previousError, "especies_aceptadas")) {
    const sinEspecies = await buildQuery(CLINICA_SELECT_SIN_ESPECIES);
    if (!sinEspecies.error) return withClinicaFallbacks(sinEspecies.data);
    return selectClinicaFallbackZonas(buildQuery, sinEspecies.error);
  }

  return selectClinicaFallbackZonas(buildQuery, previousError);
}

async function selectClinicaFallbackZonas(buildQuery, previousError) {
  if (isMissingColumnError(previousError, "zonas_cobertura")) {
    const sinZonas = await buildQuery(CLINICA_SELECT_SIN_ZONAS);
    if (!sinZonas.error) return withClinicaFallbacks(sinZonas.data);
    return selectClinicaFallbackSinLocal(buildQuery, sinZonas.error);
  }

  return selectClinicaFallbackSinLocal(buildQuery, previousError);
}

async function selectClinicaFallbackSinLocal(buildQuery, previousError) {
  if (isMissingColumnError(previousError, "sin_local_comercial")) {
    const sinLocal = await buildQuery(CLINICA_SELECT_SIN_LOCAL);
    if (!sinLocal.error) return withClinicaFallbacks(sinLocal.data);
    return selectClinicaFallbackSinRegistro(buildQuery, sinLocal.error);
  }
  return selectClinicaFallbackSinRegistro(buildQuery, previousError);
}

async function selectClinicaFallbackSinRegistro(buildQuery, previousError) {
  if (isMissingColumnError(previousError, "estado_registro|director_tecnico|solicitado_en|aprobado_en")) {
    const sinRegistro = await buildQuery(CLINICA_SELECT_SIN_REGISTRO);
    if (!sinRegistro.error) return withClinicaFallbacks(sinRegistro.data);

    if (isMissingColumnError(sinRegistro.error, "receta_config")) {
      const sinReceta = await buildQuery(CLINICA_SELECT_SIN_RECETA);
      if (!sinReceta.error) return withClinicaFallbacks(sinReceta.data);
      if (isMissingColumnError(sinReceta.error, "logo_url")) {
        const legacy = await buildQuery(CLINICA_SELECT_LEGACY);
        if (legacy.error) throw legacy.error;
        return withClinicaFallbacks(legacy.data);
      }
      throw sinReceta.error;
    }
    throw sinRegistro.error;
  }

  if (isMissingColumnError(previousError, "receta_config")) {
    const sinReceta = await buildQuery(CLINICA_SELECT_SIN_RECETA);
    if (!sinReceta.error) return withClinicaFallbacks(sinReceta.data);
    if (isMissingColumnError(sinReceta.error, "logo_url")) {
      const legacy = await buildQuery(CLINICA_SELECT_LEGACY);
      if (legacy.error) throw legacy.error;
      return withClinicaFallbacks(legacy.data);
    }
    throw sinReceta.error;
  }

  if (isMissingColumnError(previousError, "logo_url")) {
    const legacy = await buildQuery(CLINICA_SELECT_LEGACY);
    if (legacy.error) throw legacy.error;
    return withClinicaFallbacks(legacy.data);
  }

  throw previousError;
}

/**
 * @param {object} fields
 * @param {{ estado_registro?: string, termsVersion?: string }} [options]
 */
export async function crearClinica(
  {
    nombre,
    email,
    telefono,
    direccion,
    ciudad,
    provincia,
    descripcion,
    sin_local_comercial,
    zonas_cobertura,
    especialidades,
    maps_url,
  },
  options = {},
) {
  const estado = options.estado_registro || CLINICA_ESTADO_APROBADA;
  const nowIso = new Date().toISOString();
  const sinLocal = Boolean(sin_local_comercial);
  const zonas = sinLocal ? normalizeZonasCobertura(zonas_cobertura) : [];
  if (sinLocal && !zonas.length) {
    throw new Error("Seleccioná al menos un departamento como zona de cobertura.");
  }
  // `especialidades` del payload ya no se persiste en clinicas.especialidades:
  // la oferta vive en clinica_servicios (ver sincronizarOfertaClinica).
  const ofertaNombres = normalizeEspecialidades(especialidades);
  const mapsUrlNorm = String(maps_url || "").trim() || null;
  const ciudadValor = sinLocal ? zonas.join(", ") : (ciudad || "").trim();
  const base = {
    nombre: nombre.trim(),
    email: normalizeClinicEmail(email),
    telefono: telefono.trim(),
    direccion: sinLocal ? "" : (direccion || "").trim(),
    ciudad: ciudadValor,
    provincia: (provincia || "Mendoza").trim(),
    descripcion: descripcion?.trim() || null,
    maps_url: mapsUrlNorm,
  };
  const withLocal = {
    ...base,
    sin_local_comercial: sinLocal,
  };
  const withZonas = {
    ...withLocal,
    zonas_cobertura: zonas,
  };
  const withRegistro = {
    ...withZonas,
    estado_registro: estado,
    solicitado_en: estado === CLINICA_ESTADO_PENDIENTE ? nowIso : null,
    aprobado_en: estado === CLINICA_ESTADO_APROBADA ? nowIso : null,
  };
  // Solo cuando la propia clínica acepta; las altas de admin no lo mandan.
  const withLegal = options.termsVersion
    ? { ...withRegistro, terms_version: options.termsVersion }
    : withRegistro;

  let inserted = await supabase.from("clinicas").insert(withLegal).select(CLINICA_SELECT_LEGACY).single();
  if (inserted.error && /terms_version|accepted_at/i.test(inserted.error.message || "")) {
    throw new Error(MENSAJE_FALTA_ESQUEMA_ACEPTACION_CLINICA);
  }

  if (inserted.error && isMissingColumnError(inserted.error, "zonas_cobertura")) {
    if (sinLocal && zonas.length) {
      throw new Error(
        "Falta la columna zonas_cobertura. Ejecutá supabase/chapitas/53_clinica_zonas_cobertura.sql en Supabase.",
      );
    }
    inserted = await supabase
      .from("clinicas")
      .insert({
        ...withLocal,
        estado_registro: withRegistro.estado_registro,
        solicitado_en: withRegistro.solicitado_en,
        aprobado_en: withRegistro.aprobado_en,
        ...(options.termsVersion ? { terms_version: options.termsVersion } : {}),
      })
      .select(CLINICA_SELECT_LEGACY)
      .single();
  }

  if (inserted.error && isMissingColumnError(inserted.error, "sin_local_comercial")) {
    if (sinLocal) {
      throw new Error(
        "Falta la columna sin_local_comercial. Ejecutá supabase/chapitas/52_clinica_sin_local_comercial.sql en Supabase.",
      );
    }
    inserted = await supabase
      .from("clinicas")
      .insert({
        ...base,
        estado_registro: withRegistro.estado_registro,
        solicitado_en: withRegistro.solicitado_en,
        aprobado_en: withRegistro.aprobado_en,
        ...(options.termsVersion ? { terms_version: options.termsVersion } : {}),
      })
      .select(CLINICA_SELECT_LEGACY)
      .single();
  }

  if (inserted.error && isMissingColumnError(inserted.error, "estado_registro|solicitado_en|aprobado_en")) {
    if (estado === CLINICA_ESTADO_PENDIENTE) {
      throw new Error(
        "Falta el esquema de aprobación. Ejecutá supabase/chapitas/51_clinica_registro_aprobacion.sql en Supabase.",
      );
    }
    inserted = await supabase
      .from("clinicas")
      .insert(sinLocal ? withZonas : base)
      .select(CLINICA_SELECT_LEGACY)
      .single();
    if (inserted.error && isMissingColumnError(inserted.error, "zonas_cobertura")) {
      if (sinLocal && zonas.length) {
        throw new Error(
          "Falta la columna zonas_cobertura. Ejecutá supabase/chapitas/53_clinica_zonas_cobertura.sql en Supabase.",
        );
      }
      inserted = await supabase
        .from("clinicas")
        .insert(sinLocal ? withLocal : base)
        .select(CLINICA_SELECT_LEGACY)
        .single();
    }
    if (inserted.error && isMissingColumnError(inserted.error, "sin_local_comercial")) {
      if (sinLocal) {
        throw new Error(
          "Falta la columna sin_local_comercial. Ejecutá supabase/chapitas/52_clinica_sin_local_comercial.sql en Supabase.",
        );
      }
      inserted = await supabase.from("clinicas").insert(base).select(CLINICA_SELECT_LEGACY).single();
    }
  }

  if (inserted.error) {
    if (inserted.error.code === "23505") {
      throw new Error("Ya hay una clínica registrada con ese email.");
    }
    throw missingTableError(inserted.error) || new Error("No se pudo registrar la clínica.");
  }

  await asegurarServiciosGenerales(inserted.data.id).catch(() => null);
  if (ofertaNombres.length) {
    await sincronizarOfertaClinica(inserted.data.id, ofertaNombres).catch(() => null);
  }
  try {
    return (await obtenerClinica(inserted.data.id)) || withClinicaFallbacks(inserted.data);
  } catch {
    return withClinicaFallbacks(inserted.data);
  }
}

/**
 * Alta pública: clínica pendiente + director técnico matriculado obligatorio.
 */
export async function crearClinicaConDirectorTecnico({ clinica, director }) {
  const { crearVeterinario } = await import("@/lib/chapitas/clinicaOps");

  const nombreDir = String(director?.nombre || "").trim();
  const matricula = String(director?.matricula || "").trim();
  if (nombreDir.length < 2) {
    throw new Error("Ingresá el nombre del director técnico.");
  }
  if (matricula.length < 2) {
    throw new Error("El director técnico debe tener matrícula profesional.");
  }

  const created = await crearClinica(clinica, {
    estado_registro: CLINICA_ESTADO_PENDIENTE,
    termsVersion: clinica?.termsVersion,
  });

  try {
    const vet = await crearVeterinario(created.id, {
      nombre: nombreDir,
      matricula,
      especialidad: formatEspecialidades(director.especialidad) || null,
      email: director.email || clinica.email || null,
      firma_digital: director.firma_digital || null,
    });
    return await actualizarClinica(created.id, {
      director_tecnico_id: vet.id,
    });
  } catch (err) {
    // Rollback best-effort si falló el director.
    await supabase.from("clinicas").delete().eq("id", created.id);
    throw err;
  }
}

export async function aprobarClinica(id) {
  const accesoHasta = fechaAccesoDesdeDias(DIAS_PRUEBA_AL_APROBAR).toISOString();
  try {
    return await actualizarClinica(id, {
      estado_registro: CLINICA_ESTADO_APROBADA,
      aprobado_en: new Date().toISOString(),
      acceso_hasta: accesoHasta,
    });
  } catch (err) {
    // Migración 72 aún no aplicada: aprobar sin período de prueba.
    if (/acceso_hasta|schema cache|does not exist/i.test(err?.message || "")) {
      return actualizarClinica(id, {
        estado_registro: CLINICA_ESTADO_APROBADA,
        aprobado_en: new Date().toISOString(),
      });
    }
    throw err;
  }
}

export async function rechazarClinica(id) {
  return actualizarClinica(id, {
    estado_registro: CLINICA_ESTADO_RECHAZADA,
    aprobado_en: null,
  });
}

export async function obtenerClinicaPorEmail(email) {
  const emailNorm = normalizeClinicEmail(email);
  try {
    return await selectClinica((select) =>
      supabase.from("clinicas").select(select).eq("email", emailNorm).maybeSingle(),
    );
  } catch (error) {
    throw missingTableError(error) || new Error("No se pudo buscar la clínica.");
  }
}

export async function obtenerClinica(id) {
  try {
    return await selectClinica((select) =>
      supabase.from("clinicas").select(select).eq("id", id).maybeSingle(),
    );
  } catch (error) {
    throw missingTableError(error) || new Error("No se pudo cargar la clínica.");
  }
}

export async function actualizarClinica(id, fields) {
  const payload = {
    ...fields,
    actualizado_en: new Date().toISOString(),
  };
  if (payload.email) payload.email = normalizeClinicEmail(payload.email);
  if (payload.receta_config != null) {
    payload.receta_config = normalizeRecetaConfig(payload.receta_config);
  }
  if (payload.zonas_cobertura != null) {
    payload.zonas_cobertura = normalizeZonasCobertura(payload.zonas_cobertura);
  }
  // Columna legacy: la oferta se gestiona solo vía clinica_servicios.
  if (payload.especialidades != null) {
    delete payload.especialidades;
  }
  if (payload.especies_aceptadas != null) {
    payload.especies_aceptadas = normalizeEspeciesAceptadas(payload.especies_aceptadas);
    payload.especies_otros = null;
  } else if (payload.especies_otros != null) {
    payload.especies_otros =
      normalizeEspeciesOtros(payload.especies_otros, []) || null;
  }
  if (payload.notif_canales != null) {
    payload.notif_canales = normalizeNotifCanales(payload.notif_canales);
  }
  if (payload.notif_push_mobile != null) {
    payload.notif_push_mobile = Boolean(payload.notif_push_mobile);
  }
  if (payload.sin_local_comercial === true) {
    payload.direccion = "";
    const zonas =
      payload.zonas_cobertura != null
        ? normalizeZonasCobertura(payload.zonas_cobertura)
        : normalizeZonasCobertura([]);
    if (payload.zonas_cobertura != null) {
      payload.ciudad = zonas.join(", ");
    }
  } else if (payload.sin_local_comercial === false && payload.zonas_cobertura == null) {
    payload.zonas_cobertura = [];
  }

  let { data, error } = await supabase
    .from("clinicas")
    .update(payload)
    .eq("id", id)
    .select(`${CLINICA_SELECT}, notif_push_mobile, notif_canales`)
    .single();

  if (error && /notif_push_mobile|notif_canales/i.test(error.message || "")) {
    if (payload.notif_canales != null || payload.notif_push_mobile != null) {
      throw new Error(
        "Falta el esquema de notificaciones de clínica. Ejecutá supabase/chapitas/100_clinica_notif_canales.sql en Supabase.",
      );
    }
    ({ data, error } = await supabase
      .from("clinicas")
      .update(payload)
      .eq("id", id)
      .select(CLINICA_SELECT)
      .single());
  }

  if (error) {
    if (error.code === "23505") {
      throw new Error("Ya hay una clínica registrada con ese email.");
    }
  if (isMissingColumnError(error, "especies_otros")) {
      throw new Error(
        "Falta la columna especies_otros. Ejecutá supabase/chapitas/62_clinica_especies_otros.sql en Supabase.",
      );
    }
    if (isMissingColumnError(error, "especies_aceptadas")) {
      throw new Error(
        "Falta la columna especies_aceptadas. Ejecutá supabase/chapitas/61_clinica_especies_aceptadas.sql en Supabase.",
      );
    }
    if (isMissingColumnError(error, "zonas_cobertura")) {
      throw new Error(
        "Falta la columna zonas_cobertura. Ejecutá supabase/chapitas/53_clinica_zonas_cobertura.sql en Supabase.",
      );
    }
    if (isMissingColumnError(error, "sin_local_comercial")) {
      throw new Error(
        "Falta la columna sin_local_comercial. Ejecutá supabase/chapitas/52_clinica_sin_local_comercial.sql en Supabase.",
      );
    }
    if (isMissingColumnError(error, "estado_registro|director_tecnico|solicitado_en|aprobado_en")) {
      throw new Error(
        "Falta el esquema de aprobación. Ejecutá supabase/chapitas/51_clinica_registro_aprobacion.sql en Supabase.",
      );
    }
    if (isMissingColumnError(error, "receta_config")) {
      throw new Error(
        "Falta la columna receta_config. Ejecutá supabase/chapitas/50_clinica_receta_config.sql en Supabase.",
      );
    }
    if (isMissingColumnError(error, "logo_url")) {
      throw new Error(
        "Falta la columna logo_url. Ejecutá supabase/chapitas/44_clinica_logo.sql en Supabase.",
      );
    }
    throw missingTableError(error) || new Error("No se pudo guardar la ubicación.");
  }
  return withClinicaFallbacks(data);
}

export async function eliminarClinica(id) {
  const { error } = await supabase.from("clinicas").delete().eq("id", id);
  if (error) {
    throw (
      missingTableError(error) ||
      new Error(
        /permission|policy|RLS/i.test(error.message)
          ? "Falta permiso de borrado. Ejecutá supabase/chapitas/15_clinicas_admin_delete.sql en Supabase."
          : "No se pudo eliminar la clínica.",
      )
    );
  }
}


const CLINICA_ADMIN_LIST_SELECT =
  "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, logo_url, permite_citas_tutor, creado_en, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura, acceso_hasta";

/**
 * Búsqueda admin bajo demanda.
 * - sin `q`: últimos `limit` (default 5)
 * - `pendientesOnly`: solicitudes pendientes
 */
export async function buscarClinicasAdmin(
  q = "",
  { pendientesOnly = false, limit = 5, recientesOnly = false } = {},
) {
  const term = sanitizeSearchTerm(q);
  const onlyRecent = recientesOnly || (!pendientesOnly && term.length < 2);
  if (!pendientesOnly && !onlyRecent && term.length < 2) return [];

  const run = async (selectCols) => {
    let query = supabase.from("clinicas").select(selectCols);
    if (pendientesOnly) {
      query = query.eq("estado_registro", CLINICA_ESTADO_PENDIENTE);
    } else if (!onlyRecent) {
      const filter = orIlike(
        ["nombre", "email", "telefono", "ciudad", "direccion"],
        term,
      );
      if (filter) query = query.or(filter);
    }
    return query.order("creado_en", { ascending: false }).limit(limit);
  };

  let { data, error } = await run(CLINICA_ADMIN_LIST_SELECT);
  if (error && isMissingColumnError(error, "acceso_hasta")) {
    ({ data, error } = await run(
      "id, nombre, email, telefono, direccion, ciudad, provincia, descripcion, maps_url, logo_url, permite_citas_tutor, creado_en, estado_registro, solicitado_en, aprobado_en, director_tecnico_id, sin_local_comercial, zonas_cobertura",
    ));
  }
  if (
    error &&
    isMissingColumnError(error, "estado_registro|director_tecnico|solicitado_en|aprobado_en")
  ) {
    ({ data, error } = await run(
      "id, nombre, email, telefono, direccion, ciudad, provincia, creado_en",
    ));
    if (!error) {
      return (data || []).map((c) => withClinicaFallbacks({ ...c, estado_registro: "aprobada" }));
    }
  }
  if (error) {
    throw missingTableError(error) || new Error(error.message || "No se pudieron buscar clínicas.");
  }
  return (data || []).map((c) => withClinicaFallbacks(c));
}

/** Listado liviano para selects (pagos, etc.). */
export async function listarClinicasAdminOpciones({ limit = 500 } = {}) {
  const { data, error } = await supabase
    .from("clinicas")
    .select("id, nombre, email, acceso_hasta, estado_registro")
    .order("nombre")
    .limit(limit);
  if (error && isMissingColumnError(error, "acceso_hasta")) {
    const legacy = await supabase
      .from("clinicas")
      .select("id, nombre, email, estado_registro")
      .order("nombre")
      .limit(limit);
    if (legacy.error) {
      throw (
        missingTableError(legacy.error) ||
        new Error(legacy.error.message || "No se pudieron cargar clínicas.")
      );
    }
    return (legacy.data || []).map((c) => ({ ...c, acceso_hasta: null }));
  }
  if (error) {
    throw missingTableError(error) || new Error(error.message || "No se pudieron cargar clínicas.");
  }
  return data || [];
}

/** Fallback si aún no corrieron el catálogo de servicios generales. */
const SERVICIOS_GENERALES_FALLBACK = [
  {
    codigo: "consulta",
    nombre: "Consultas generales",
    descripcion: "Consulta clínica de rutina.",
    orden: 10,
    activo_por_defecto: true,
  },
  {
    codigo: "vacunacion",
    nombre: "Vacunación y desparasitación",
    descripcion:
      "Vacunas y antiparasitarios. Registra la vacuna en el historial y permite programar el recordatorio de refuerzo.",
    orden: 20,
    activo_por_defecto: true,
  },
  {
    codigo: "domicilio",
    nombre: "Atención a domicilio",
    descripcion: "Visita veterinaria a domicilio.",
    orden: 30,
    activo_por_defecto: false,
  },
  {
    codigo: "ecografia",
    nombre: "Ecografías",
    descripcion: "Estudios ecográficos.",
    orden: 40,
    activo_por_defecto: false,
  },
  {
    codigo: "radiografia",
    nombre: "Radiografías",
    descripcion: "Estudios radiográficos.",
    orden: 50,
    activo_por_defecto: false,
  },
  {
    codigo: "laboratorio",
    nombre: "Análisis / laboratorio",
    descripcion: "Laboratorio / análisis de sangre u otros.",
    orden: 60,
    activo_por_defecto: false,
  },
  {
    codigo: "cirugia_general",
    nombre: "Cirugía general",
    descripcion: "Procedimientos quirúrgicos generales.",
    orden: 70,
    activo_por_defecto: false,
  },
  {
    codigo: "cirugia_traumatologica",
    nombre: "Cirugía traumatológica",
    descripcion: "Cirugía ortopédica y traumatológica.",
    orden: 80,
    activo_por_defecto: false,
  },
  {
    codigo: "odontologia",
    nombre: "Odontología / limpieza dental",
    descripcion: "Limpieza o tratamientos dentales.",
    orden: 90,
    activo_por_defecto: false,
  },
  {
    codigo: "cardiologia",
    nombre: "Cardiología",
    descripcion: "Atención cardiológica.",
    orden: 100,
    activo_por_defecto: false,
  },
  {
    codigo: "dermatologia",
    nombre: "Dermatología",
    descripcion: "Atención dermatológica.",
    orden: 110,
    activo_por_defecto: false,
  },
  {
    codigo: "endocrinologia",
    nombre: "Endocrinología",
    descripcion: "Atención endocrinológica.",
    orden: 120,
    activo_por_defecto: false,
  },
  {
    codigo: "oncologia",
    nombre: "Oncología",
    descripcion: "Atención oncológica.",
    orden: 130,
    activo_por_defecto: false,
  },
  {
    codigo: "oftalmologia",
    nombre: "Oftalmología",
    descripcion: "Atención oftalmológica.",
    orden: 140,
    activo_por_defecto: false,
  },
  {
    codigo: "internacion",
    nombre: "Internación",
    descripcion: "Internación / hospitalización.",
    orden: 150,
    activo_por_defecto: false,
  },
  {
    codigo: "urgencia",
    nombre: "Guardia / urgencias",
    descripcion: "Atención de guardia y urgencias.",
    orden: 160,
    activo_por_defecto: true,
  },
];

function normalizeNombreServicio(nombre) {
  return String(nombre || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Alias de nombres legacy → código del catálogo. */
const SERVICIO_NOMBRE_A_CODIGO = {
  consulta: "consulta",
  "consulta general": "consulta",
  "consultas generales": "consulta",
  "consulta clinica": "consulta",
  vacunacion: "vacunacion",
  vacuna: "vacunacion",
  vacunas: "vacunacion",
  "vacunacion y desparasitacion": "vacunacion",
  desparasitacion: "vacunacion",
  desparasitar: "vacunacion",
  domicilio: "domicilio",
  "atencion a domicilio": "domicilio",
  "visita a domicilio": "domicilio",
  ecografia: "ecografia",
  ecografias: "ecografia",
  radiografia: "radiografia",
  radiografias: "radiografia",
  rayos: "radiografia",
  laboratorio: "laboratorio",
  "analisis clinicos": "laboratorio",
  "analisis laboratorio": "laboratorio",
  analisis: "laboratorio",
  cirugia: "cirugia_general",
  "cirugia general": "cirugia_general",
  "cirugia traumatologica": "cirugia_traumatologica",
  traumatologia: "cirugia_traumatologica",
  odontologia: "odontologia",
  "odontologia limpieza dental": "odontologia",
  dental: "odontologia",
  "limpieza dental": "odontologia",
  cardiologia: "cardiologia",
  dermatologia: "dermatologia",
  endocrinologia: "endocrinologia",
  oncologia: "oncologia",
  oftalmologia: "oftalmologia",
  internacion: "internacion",
  hospitalizacion: "internacion",
  urgencia: "urgencia",
  urgencias: "urgencia",
  guardia: "urgencia",
  "guardia urgencias": "urgencia",
};

function codigoCatalogoPorNombre(nombre, catalogo) {
  const norm = normalizeNombreServicio(nombre);
  if (!norm) return null;
  if (SERVICIO_NOMBRE_A_CODIGO[norm]) return SERVICIO_NOMBRE_A_CODIGO[norm];
  for (const g of catalogo || []) {
    if (normalizeNombreServicio(g.nombre) === norm) return g.codigo;
  }
  return null;
}

/** Códigos de servicio que no requieren orden médica del tutor. */
const SERVICIOS_SIN_ORDEN_MEDICA = new Set([
  "consulta",
  "urgencia",
  "vacunacion",
  "domicilio",
]);

/**
 * True si al sacar turno el tutor debe adjuntar una orden médica.
 * No aplica a consulta clínica/general, urgencia/guardia,
 * vacunación/desparasitación ni atención a domicilio.
 */
export function servicioRequiereOrdenMedica(servicio) {
  if (!servicio) return false;
  const codigoDirecto = String(servicio.codigo || "")
    .toLowerCase()
    .trim();
  const codigo =
    codigoDirecto ||
    codigoCatalogoPorNombre(servicio.nombre, SERVICIOS_GENERALES_FALLBACK);
  if (codigo && SERVICIOS_SIN_ORDEN_MEDICA.has(codigo)) return false;
  if (codigo) return true;
  const norm = normalizeNombreServicio(servicio.nombre);
  if (!norm) return false;
  const mapped = SERVICIO_NOMBRE_A_CODIGO[norm];
  if (mapped && SERVICIOS_SIN_ORDEN_MEDICA.has(mapped)) return false;
  // Servicio propio / especialidad: sí requiere orden.
  return true;
}

export function esServicioVacunacion(servicio) {
  if (!servicio) return false;
  const codigo = String(servicio.codigo || "").toLowerCase();
  if (codigo === "vacunacion") {
    // Solo el del catálogo, no variantes tipo "vacunacion antirrabica".
    const norm = normalizeNombreServicio(servicio.nombre);
    return (
      !norm ||
      norm === "vacunacion" ||
      norm === "vacuna" ||
      norm === "vacunas" ||
      norm === "vacunacion y desparasitacion"
    );
  }
  return codigoCatalogoPorNombre(servicio.nombre, []) === "vacunacion";
}

export function esServicioGeneral(servicio, catalogoCodigos) {
  if (!servicio) return false;
  const codigo = String(servicio.codigo || "").toLowerCase();
  if (!codigo) return false;
  if (catalogoCodigos instanceof Set) return catalogoCodigos.has(codigo);
  return SERVICIOS_GENERALES_FALLBACK.some((g) => g.codigo === codigo);
}

export async function listarServiciosGenerales() {
  const { data, error } = await supabase
    .from("servicios_generales")
    .select("codigo, nombre, descripcion, orden, activo_por_defecto")
    .order("orden", { ascending: true });

  if (error) {
    if (/servicios_generales|schema cache|does not exist/i.test(error.message)) {
      return SERVICIOS_GENERALES_FALLBACK;
    }
    throw (
      missingTableError(error, "servicios generales") ||
      new Error("No se pudo cargar el catálogo de servicios.")
    );
  }
  return data?.length ? data : SERVICIOS_GENERALES_FALLBACK;
}

async function listarServiciosRaw(clinicaId) {
  let { data, error } = await supabase
    .from("clinica_servicios")
    .select("id, nombre, descripcion, precio, activo, codigo")
    .eq("clinica_id", clinicaId)
    .order("creado_en", { ascending: true });

  if (error && /codigo|schema cache|does not exist/i.test(error.message)) {
    ({ data, error } = await supabase
      .from("clinica_servicios")
      .select("id, nombre, descripcion, precio, activo")
      .eq("clinica_id", clinicaId)
      .order("creado_en", { ascending: true }));
    if (!error) {
      return (data ?? []).map((s) => ({ ...s, codigo: null }));
    }
  }

  if (error) {
    throw missingTableError(error, "servicios") || new Error("No se pudieron cargar los servicios.");
  }
  return data ?? [];
}

function ordenarServicios(items, catalogo) {
  const orden = new Map((catalogo || []).map((g) => [g.codigo, g.orden]));
  return [...(items || [])].sort((a, b) => {
    const oa = orden.has(a.codigo) ? orden.get(a.codigo) : 1000;
    const ob = orden.has(b.codigo) ? orden.get(b.codigo) : 1000;
    if (oa !== ob) return oa - ob;
    return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
  });
}

function nombreCoincideConCatalogo(row, catalogoByCodigo) {
  const codigo = String(row.codigo || "").toLowerCase();
  const cat = catalogoByCodigo.get(codigo);
  if (!cat) return false;
  const norm = normalizeNombreServicio(row.nombre);
  const expected = normalizeNombreServicio(cat.nombre);
  if (norm === expected) return true;
  return SERVICIO_NOMBRE_A_CODIGO[norm] === codigo;
}

/**
 * Vincula servicios legacy (sin código o duplicados) al catálogo y elimina extras.
 */
async function deduplicarServiciosClinica(clinicaId, catalogo, actuales) {
  const catalogoByCodigo = new Map(
    (catalogo || []).map((g) => [String(g.codigo).toLowerCase(), g]),
  );

  // 0) Quitar / borrar mal clasificados (ej. "vacunacion antirrabica" con codigo vacunacion).
  for (const row of [...actuales]) {
    const codigo = String(row.codigo || "").toLowerCase();
    const norm = normalizeNombreServicio(row.nombre);
    const esAntirrabica =
      norm === "vacunacion antirrabica" ||
      norm === "vacuna antirrabica" ||
      norm.includes("antirrab");

    if (esAntirrabica) {
      await supabase.from("clinica_veterinario_servicios").delete().eq("servicio_id", row.id);
      await supabase.from("clinica_servicios").delete().eq("id", row.id);
      const idx = actuales.indexOf(row);
      if (idx >= 0) actuales.splice(idx, 1);
      continue;
    }

    if (codigo && catalogoByCodigo.has(codigo) && !nombreCoincideConCatalogo(row, catalogoByCodigo)) {
      // Variante propia mal etiquetada como general → vuelve a ser propio.
      await supabase.from("clinica_servicios").update({ codigo: null }).eq("id", row.id);
      row.codigo = null;
    }
  }

  // 1) Asignar codigo a filas sin código que coincidan por nombre exacto/alias.
  for (const row of actuales) {
    if (row.codigo) continue;
    const codigo = codigoCatalogoPorNombre(row.nombre, catalogo);
    if (!codigo) continue;
    const { error } = await supabase
      .from("clinica_servicios")
      .update({
        codigo,
        nombre: catalogoByCodigo.get(codigo)?.nombre || row.nombre,
      })
      .eq("id", row.id);
    if (!error) {
      row.codigo = codigo;
      if (catalogoByCodigo.get(codigo)?.nombre) {
        row.nombre = catalogoByCodigo.get(codigo).nombre;
      }
    }
  }

  // 2) Por cada código, dejar una sola fila (preferir nombre de catálogo + activa).
  const grupos = new Map();
  for (const row of actuales) {
    const codigo = String(row.codigo || "").toLowerCase();
    if (!codigo || !catalogoByCodigo.has(codigo)) continue;
    if (!grupos.has(codigo)) grupos.set(codigo, []);
    grupos.get(codigo).push(row);
  }

  for (const [, rows] of grupos) {
    if (rows.length < 2) continue;
    rows.sort((a, b) => {
      const aMatch = nombreCoincideConCatalogo(a, catalogoByCodigo) ? 0 : 1;
      const bMatch = nombreCoincideConCatalogo(b, catalogoByCodigo) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      const aActivo = a.activo === false ? 1 : 0;
      const bActivo = b.activo === false ? 1 : 0;
      if (aActivo !== bActivo) return aActivo - bActivo;
      const aPrecio = a.precio != null ? 0 : 1;
      const bPrecio = b.precio != null ? 0 : 1;
      if (aPrecio !== bPrecio) return aPrecio - bPrecio;
      return String(a.id).localeCompare(String(b.id));
    });
    const keeper = rows[0];
    const extras = rows.slice(1);
    for (const extra of extras) {
      await supabase
        .from("clinica_veterinario_servicios")
        .update({ servicio_id: keeper.id })
        .eq("servicio_id", extra.id);
      await supabase.from("clinica_veterinario_servicios").delete().eq("servicio_id", extra.id);
      await supabase.from("clinica_servicios").delete().eq("id", extra.id);
    }
  }
}

/**
 * Asegura que la clínica tenga una fila por cada servicio del catálogo general.
 * No pisa activo/precio si ya existe. Deduplica por código/nombre.
 */
export async function asegurarServiciosGenerales(clinicaId) {
  const [catalogo, iniciales] = await Promise.all([
    listarServiciosGenerales(),
    listarServiciosRaw(clinicaId),
  ]);

  await deduplicarServiciosClinica(clinicaId, catalogo, iniciales);
  const actuales = await listarServiciosRaw(clinicaId);

  const byCodigo = new Map();
  for (const s of actuales) {
    const codigo = String(s.codigo || "").toLowerCase();
    if (codigo) byCodigo.set(codigo, s);
  }

  // Vincular por nombre si aún falta el código en el mapa.
  for (const s of actuales) {
    if (s.codigo) continue;
    const codigo = codigoCatalogoPorNombre(s.nombre, catalogo);
    if (!codigo || byCodigo.has(codigo)) continue;
    await supabase
      .from("clinica_servicios")
      .update({
        codigo,
        nombre: catalogo.find((g) => g.codigo === codigo)?.nombre || s.nombre,
      })
      .eq("id", s.id);
    byCodigo.set(codigo, { ...s, codigo });
  }

  const faltantes = catalogo.filter((g) => !byCodigo.has(String(g.codigo).toLowerCase()));
  if (faltantes.length) {
    const payload = faltantes.map((g) => ({
      clinica_id: clinicaId,
      nombre: g.nombre,
      descripcion: g.descripcion || null,
      codigo: g.codigo,
      activo: g.activo_por_defecto !== false,
    }));

    let { error } = await supabase.from("clinica_servicios").insert(payload);
    if (error && /codigo|schema cache|does not exist/i.test(error.message)) {
      const vac = faltantes.find((g) => g.codigo === "vacunacion");
      if (vac && !actuales.some((s) => esServicioVacunacion(s))) {
        ({ error } = await supabase.from("clinica_servicios").insert({
          clinica_id: clinicaId,
          nombre: vac.nombre,
          descripcion: vac.descripcion || null,
          activo: true,
        }));
      } else {
        error = null;
      }
    }
    if (error && /duplicate|unique|23505/i.test(error.message || "")) {
      error = null;
    }
    if (error) {
      throw (
        missingTableError(error, "servicios") ||
        new Error("No se pudieron sincronizar los servicios generales.")
      );
    }
  }

  const finalRows = await listarServiciosRaw(clinicaId);
  await deduplicarServiciosClinica(clinicaId, catalogo, finalRows);
  return ordenarServicios(await listarServiciosRaw(clinicaId), catalogo);
}

/** @deprecated usar asegurarServiciosGenerales */
export async function asegurarServicioVacunacion(clinicaId) {
  const rows = await asegurarServiciosGenerales(clinicaId);
  return rows.find((s) => esServicioVacunacion(s)) || null;
}

export async function listarServicios(clinicaId) {
  return asegurarServiciosGenerales(clinicaId).catch(async () => listarServiciosRaw(clinicaId));
}

/** Solo los que la clínica ofrece (activo). Para citas / agenda. */
export async function listarServiciosActivos(clinicaId) {
  const rows = await listarServicios(clinicaId);
  return rows.filter((s) => s.activo !== false);
}

/** Nombres del catálogo general (fallback local; UI de registro sin round-trip). */
export function nombresCatalogoServicios() {
  return SERVICIOS_GENERALES_FALLBACK.map((g) => g.nombre);
}

/**
 * Fuente única de oferta de la clínica: activa/desactiva `clinica_servicios`
 * según nombres (catálogo o texto libre). No escribe `clinicas.especialidades`.
 * Si `nombres` está vacío, no cambia la activación (deja defaults del seed).
 *
 * @param {string} clinicaId
 * @param {string|string[]|null|undefined} nombres
 * @returns {Promise<object[]>} servicios activos tras sincronizar
 */
export async function sincronizarOfertaClinica(clinicaId, nombres) {
  if (!clinicaId) return [];
  const seleccion = normalizeEspecialidades(nombres);
  const rows = await asegurarServiciosGenerales(clinicaId);
  if (!seleccion.length) {
    return rows.filter((s) => s.activo !== false);
  }

  const catalogo = await listarServiciosGenerales();
  const catalogCodigos = new Set(
    (catalogo || []).map((g) => String(g.codigo || "").toLowerCase()).filter(Boolean),
  );
  /** @type {Set<string>} */
  const selectedCodigos = new Set();
  /** @type {string[]} */
  const libres = [];

  for (const nombre of seleccion) {
    const codigo = codigoCatalogoPorNombre(nombre, catalogo);
    if (codigo) selectedCodigos.add(String(codigo).toLowerCase());
    else libres.push(nombre);
  }

  for (const row of rows) {
    const codigo = String(row.codigo || "").toLowerCase();
    if (!codigo || !catalogCodigos.has(codigo)) continue;
    const want = selectedCodigos.has(codigo);
    const isActive = row.activo !== false;
    if (want !== isActive) {
      await actualizarServicio(row.id, { activo: want });
      row.activo = want;
    }
  }

  const actuales = await listarServiciosRaw(clinicaId);
  for (const nombre of libres) {
    const norm = normalizeNombreServicio(nombre);
    const existente = actuales.find((r) => normalizeNombreServicio(r.nombre) === norm);
    if (!existente) {
      await crearServicio(clinicaId, { nombre });
    } else if (existente.activo === false) {
      await actualizarServicio(existente.id, { activo: true });
    }
  }

  return listarServiciosActivos(clinicaId);
}

export async function crearServicio(clinicaId, { nombre, descripcion, precio, codigo }) {
  const payload = {
    clinica_id: clinicaId,
    nombre: nombre.trim(),
    descripcion: descripcion?.trim() || null,
    precio: precio === "" || precio == null ? null : Number(precio),
    codigo: codigo?.trim() || null,
    activo: true,
  };

  let { data, error } = await supabase
    .from("clinica_servicios")
    .insert(payload)
    .select("id, nombre, descripcion, precio, activo, codigo")
    .single();

  if (error && /codigo|schema cache|does not exist/i.test(error.message)) {
    delete payload.codigo;
    ({ data, error } = await supabase
      .from("clinica_servicios")
      .insert(payload)
      .select("id, nombre, descripcion, precio, activo")
      .single());
  }

  if (error) {
    throw missingTableError(error, "servicios") || new Error("No se pudo agregar el servicio.");
  }
  return data;
}

export async function actualizarServicio(id, fields) {
  const payload = {};
  if (fields.activo != null) payload.activo = Boolean(fields.activo);
  if (fields.precio !== undefined) {
    payload.precio = fields.precio === "" || fields.precio == null ? null : Number(fields.precio);
  }
  if (fields.descripcion !== undefined) {
    payload.descripcion = fields.descripcion?.trim() || null;
  }
  if (fields.nombre != null) payload.nombre = String(fields.nombre).trim();

  let { data, error } = await supabase
    .from("clinica_servicios")
    .update(payload)
    .eq("id", id)
    .select("id, nombre, descripcion, precio, activo, codigo")
    .single();

  if (error && /codigo|schema cache|does not exist/i.test(error.message)) {
    ({ data, error } = await supabase
      .from("clinica_servicios")
      .update(payload)
      .eq("id", id)
      .select("id, nombre, descripcion, precio, activo")
      .single());
  }

  if (error) {
    throw missingTableError(error, "servicios") || new Error("No se pudo actualizar el servicio.");
  }
  return data;
}

export async function eliminarServicio(id) {
  const { data: row } = await supabase
    .from("clinica_servicios")
    .select("id, codigo")
    .eq("id", id)
    .maybeSingle();

  if (row?.codigo && esServicioGeneral({ codigo: row.codigo })) {
    throw new Error(
      "Los servicios generales no se eliminan: desactivá la opción “Lo ofrecemos”.",
    );
  }

  const { error } = await supabase.from("clinica_servicios").delete().eq("id", id);
  if (error) {
    throw missingTableError(error, "servicios") || new Error("No se pudo eliminar el servicio.");
  }
}

export async function listarHorarios(clinicaId, { veterinarioId } = {}) {
  let query = supabase
    .from("clinica_horarios")
    .select(
      "id, dia_semana, hora_inicio, hora_fin, activo, veterinario_id, clinica_veterinarios(id, nombre)",
    )
    .eq("clinica_id", clinicaId)
    .order("dia_semana", { ascending: true })
    .order("hora_inicio", { ascending: true });

  if (veterinarioId) query = query.eq("veterinario_id", veterinarioId);

  const { data, error } = await query;

  if (error) {
    // Compat: si aún no corrieron 17_veterinario_horarios.sql
    if (/veterinario_id|schema cache|does not exist/i.test(error.message)) {
      const legacy = await supabase
        .from("clinica_horarios")
        .select("id, dia_semana, hora_inicio, hora_fin, activo")
        .eq("clinica_id", clinicaId)
        .order("dia_semana", { ascending: true })
        .order("hora_inicio", { ascending: true });
      if (legacy.error) {
        throw (
          missingTableError(legacy.error, "horarios") ||
          new Error("No se pudieron cargar los horarios.")
        );
      }
      return (legacy.data ?? []).map((h) => ({ ...h, veterinario_id: null }));
    }
    throw missingTableError(error, "horarios") || new Error("No se pudieron cargar los horarios.");
  }
  return data ?? [];
}

export async function crearHorario(clinicaId, { diaSemana, horaInicio, horaFin, veterinarioId }) {
  const rows = await crearHorarios(clinicaId, {
    dias: [diaSemana],
    horaInicio,
    horaFin,
    veterinarioId,
  });
  return rows[0] || null;
}

/** Inserta una o varias franjas (mismo horario en varios días). */
export async function crearHorarios(clinicaId, { dias, horaInicio, horaFin, veterinarioId }) {
  // veterinarioId null/undefined/"" = horario de apertura del local
  const vetId = veterinarioId || null;
  const diasNorm = [...new Set((dias || []).map((d) => Number(d)))].filter(
    (d) => Number.isFinite(d) && d >= 0 && d <= 6,
  );
  if (!diasNorm.length) {
    throw new Error("Elegí al menos un día.");
  }
  if (!horaInicio || !horaFin) {
    throw new Error("Indicá hora de inicio y fin.");
  }
  if (horaInicio >= horaFin) {
    throw new Error("La hora de fin tiene que ser posterior a la de inicio.");
  }

  // Agenda del vet: debe quedar dentro de la apertura del local.
  if (vetId) {
    const todos = await listarHorarios(clinicaId);
    assertFranjaDentroAperturaClinica({
      dias: diasNorm,
      horaInicio,
      horaFin,
      aperturas: horariosAperturaClinica(todos),
    });
  }

  const payload = diasNorm.map((dia_semana) => ({
    clinica_id: clinicaId,
    veterinario_id: vetId,
    dia_semana,
    hora_inicio: horaInicio,
    hora_fin: horaFin,
  }));

  const { data, error } = await supabase
    .from("clinica_horarios")
    .insert(payload)
    .select(
      "id, dia_semana, hora_inicio, hora_fin, activo, veterinario_id, clinica_veterinarios(id, nombre)",
    );

  if (error) {
    if (/veterinario_id|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de horarios por veterinario. Ejecutá supabase/chapitas/17_veterinario_horarios.sql.",
      );
    }
    throw missingTableError(error, "horarios") || new Error("No se pudo guardar el horario.");
  }
  return data ?? [];
}

export async function listarServiciosDeVeterinario(veterinarioId) {
  if (!veterinarioId) return [];
  const { data, error } = await supabase
    .from("clinica_veterinario_servicios")
    .select("servicio_id, clinica_servicios(id, nombre, descripcion, precio, activo, codigo)")
    .eq("veterinario_id", veterinarioId);
  if (error) {
    if (/clinica_veterinario_servicios|schema cache|does not exist/i.test(error.message)) {
      return [];
    }
    throw (
      missingTableError(error, "servicios del veterinario") ||
      new Error("No se pudieron cargar los servicios del veterinario.")
    );
  }
  return (data || [])
    .map((row) => row.clinica_servicios)
    .filter((s) => s && s.activo !== false);
}

/**
 * Servicios elegibles al sacar un turno.
 * Siempre parte de la oferta activa de la clínica, y si hay veterinario concreto
 * restringe a lo que ese vet atiende (mapa vet↔servicio o especialidad).
 *
 * @param {{
 *   serviciosClinica?: object[],
 *   serviciosVeterinario?: object[]|null,
 *   especialidad?: string|null,
 *   veterinarioId?: string|null,
 *   segunDisponibilidad?: boolean,
 * }} opts
 * @returns {object[]}
 */
export function filtrarServiciosParaTurno({
  serviciosClinica = [],
  serviciosVeterinario = null,
  especialidad = "",
  veterinarioId = "",
  segunDisponibilidad = false,
} = {}) {
  const clinica = (serviciosClinica || []).filter((s) => s && s.activo !== false);
  if (!clinica.length) return [];

  // Sin vet concreto: toda la oferta activa de la clínica.
  if (segunDisponibilidad || !veterinarioId) return clinica;

  // null = mapa del vet todavía cargando → no restringir (evita resetear el select).
  if (serviciosVeterinario == null) return clinica;

  const clinicaById = new Map(clinica.map((s) => [String(s.id), s]));

  // Mapa explícito vet↔servicio: intersección con oferta de la clínica.
  if (Array.isArray(serviciosVeterinario) && serviciosVeterinario.length > 0) {
    return serviciosVeterinario
      .map((s) => clinicaById.get(String(s.id)))
      .filter(Boolean);
  }

  // Mapa vacío explícito: filtrar por especialidad del vet si está cargada.
  const esp = String(especialidad || "").trim();
  if (esp) {
    return clinica.filter((s) => especialidadCompatibleConServicio(esp, s));
  }

  // Vet sin servicios ni especialidad configurados: oferta de clínica (compat).
  return clinica;
}

export async function listarIdsServiciosDeVeterinario(veterinarioId) {
  if (!veterinarioId) return [];
  const { data, error } = await supabase
    .from("clinica_veterinario_servicios")
    .select("servicio_id")
    .eq("veterinario_id", veterinarioId);
  if (error) {
    if (/clinica_veterinario_servicios|schema cache|does not exist/i.test(error.message)) {
      return [];
    }
    throw (
      missingTableError(error, "servicios del veterinario") ||
      new Error("No se pudieron cargar los servicios del veterinario.")
    );
  }
  return (data || []).map((r) => r.servicio_id);
}

/**
 * True si la especialidad del vet encaja con el servicio (por nombre/código).
 * Usado cuando el vet aún no tiene mapa explícito vet↔servicios.
 */
export function especialidadCompatibleConServicio(especialidad, servicio) {
  if (!especialidad || !servicio) return false;
  const partes = parseEspecialidades(especialidad);
  if (!partes.length) return false;
  return partes.some((esp) => especialidadUnaCompatibleConServicio(esp, servicio));
}

function especialidadUnaCompatibleConServicio(especialidad, servicio) {
  const espNorm = normalizeNombreServicio(especialidad);
  const srvNorm = normalizeNombreServicio(servicio.nombre);
  if (!espNorm || !srvNorm) return false;
  if (espNorm === srvNorm) return true;
  if (espNorm.includes(srvNorm) || srvNorm.includes(espNorm)) return true;
  const espCodigo =
    SERVICIO_NOMBRE_A_CODIGO[espNorm] || codigoCatalogoPorNombre(especialidad, []);
  const srvCodigo =
    String(servicio.codigo || "").toLowerCase().trim() ||
    codigoCatalogoPorNombre(servicio.nombre, []);
  return Boolean(espCodigo && srvCodigo && espCodigo === srvCodigo);
}

/**
 * True si el vet puede atender el servicio.
 * - Sin servicio → true
 * - Con servicios cargados en el vet → solo si incluye servicioId
 * - Sin mapa de servicios:
 *   - sin especialidad → true (compat. clínicas sin configuración)
 *   - con especialidad → solo si es compatible con el servicio
 */
export async function veterinarioOfreceServicio(
  veterinarioId,
  servicioId,
  { servicio = null, especialidad = null } = {},
) {
  if (!servicioId || !veterinarioId) return true;
  const ids = await listarIdsServiciosDeVeterinario(veterinarioId);
  const sid = String(servicioId);
  // Mapa explícito vet↔servicio: solo esos ids.
  if (ids.length) return ids.some((id) => String(id) === sid);

  // Sin mapa: si no hay especialidad, cualquier servicio de la clínica.
  const esp = String(especialidad || "").trim();
  if (!esp) return true;
  // Con especialidad y sin mapa: intentar match; si el servicio no trae nombre, no excluir.
  if (servicio?.nombre) return especialidadCompatibleConServicio(esp, servicio);
  return true;
}

export async function validarVeterinarioOfreceServicio(veterinarioId, servicioId) {
  if (!servicioId) return;
  if (!veterinarioId) {
    throw new Error("Elegí un veterinario para ese tipo de consulta.");
  }
  const [{ data: vet }, { data: servicio }] = await Promise.all([
    supabase
      .from("clinica_veterinarios")
      .select("id, clinica_id, especialidad")
      .eq("id", veterinarioId)
      .maybeSingle(),
    supabase
      .from("clinica_servicios")
      .select("id, nombre, codigo, activo, clinica_id")
      .eq("id", servicioId)
      .maybeSingle(),
  ]);
  if (!servicio) {
    throw new Error("Ese tipo de consulta no existe en la clínica.");
  }
  if (servicio.activo === false) {
    throw new Error(
      "Ese tipo de consulta no está activo en la oferta de la clínica. Elegí otro servicio.",
    );
  }
  if (
    vet?.clinica_id &&
    servicio.clinica_id &&
    String(vet.clinica_id) !== String(servicio.clinica_id)
  ) {
    throw new Error("El servicio no pertenece a la misma clínica que el veterinario.");
  }
  const ok = await veterinarioOfreceServicio(veterinarioId, servicioId, {
    servicio: servicio || { id: servicioId },
    especialidad: vet?.especialidad,
  });
  if (!ok) {
    throw new Error(
      "Ese veterinario no atiende ese tipo de consulta. Elegí otro profesional o cambiá el servicio.",
    );
  }
}

/**
 * Filtra veterinarios compatibles con un servicio (mapa vet↔servicio o especialidad).
 * Sin servicio → devuelve la lista intacta.
 */
export async function filtrarVeterinariosPorServicio(vets, servicio) {
  const list = Array.isArray(vets) ? vets : [];
  if (!servicio?.id) return list;
  const checked = await Promise.all(
    list.map(async (vet) => {
      const ok = await veterinarioOfreceServicio(vet.id, servicio.id, {
        servicio,
        especialidad: vet.especialidad,
      });
      return ok ? vet : null;
    }),
  );
  return checked.filter(Boolean);
}

/** Reemplaza los servicios asociados al veterinario y sincroniza `especialidad`. */
export async function guardarServiciosDeVeterinario(veterinarioId, servicioIds) {
  if (!veterinarioId) throw new Error("Falta el veterinario.");
  const ids = [
    ...new Set((servicioIds || []).map((id) => String(id || "").trim()).filter(Boolean)),
  ];

  const { error: delError } = await supabase
    .from("clinica_veterinario_servicios")
    .delete()
    .eq("veterinario_id", veterinarioId);
  if (delError) {
    if (/clinica_veterinario_servicios|schema cache|does not exist/i.test(delError.message)) {
      throw new Error(
        "Falta esquema de servicios por veterinario. Ejecutá supabase/chapitas/28_clinica_horario_vet_servicios.sql.",
      );
    }
    throw (
      missingTableError(delError, "servicios del veterinario") ||
      new Error("No se pudieron actualizar los servicios del veterinario.")
    );
  }

  let inserted = [];
  let nombres = [];
  if (ids.length) {
    const { data, error } = await supabase
      .from("clinica_veterinario_servicios")
      .insert(ids.map((servicio_id) => ({ veterinario_id: veterinarioId, servicio_id })))
      .select("servicio_id");
    if (error) {
      throw (
        missingTableError(error, "servicios del veterinario") ||
        new Error("No se pudieron guardar los servicios del veterinario.")
      );
    }
    inserted = data ?? [];

    const { data: serviciosRows, error: nombresError } = await supabase
      .from("clinica_servicios")
      .select("id, nombre")
      .in("id", ids);
    if (!nombresError && serviciosRows?.length) {
      const byId = new Map(serviciosRows.map((s) => [String(s.id), s.nombre]));
      nombres = ids.map((id) => byId.get(String(id))).filter(Boolean);
    }
  }

  const { error: espError } = await supabase
    .from("clinica_veterinarios")
    .update({ especialidad: formatEspecialidades(nombres) })
    .eq("id", veterinarioId);
  if (espError) {
    throw (
      missingTableError(espError, "veterinarios") ||
      new Error("No se pudo actualizar la especialidad del veterinario.")
    );
  }

  return inserted;
}

export async function actualizarHorario(id, { diaSemana, horaInicio, horaFin }) {
  if (!id) throw new Error("Falta el horario.");
  const dia = Number(diaSemana);
  if (!Number.isFinite(dia) || dia < 0 || dia > 6) {
    throw new Error("Elegí un día válido.");
  }
  if (!horaInicio || !horaFin) {
    throw new Error("Indicá hora de inicio y fin.");
  }
  if (horaInicio >= horaFin) {
    throw new Error("La hora de fin tiene que ser posterior a la de inicio.");
  }

  const { data: existing, error: readError } = await supabase
    .from("clinica_horarios")
    .select("id, clinica_id, veterinario_id")
    .eq("id", id)
    .single();

  if (readError) {
    throw (
      missingTableError(readError, "horarios") ||
      new Error("No se encontró el horario a actualizar.")
    );
  }

  if (existing?.veterinario_id && existing?.clinica_id) {
    const todos = await listarHorarios(existing.clinica_id);
    assertFranjaDentroAperturaClinica({
      dias: [dia],
      horaInicio,
      horaFin,
      aperturas: horariosAperturaClinica(todos),
    });
  }

  const { data, error } = await supabase
    .from("clinica_horarios")
    .update({
      dia_semana: dia,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
    })
    .eq("id", id)
    .select(
      "id, dia_semana, hora_inicio, hora_fin, activo, veterinario_id, clinica_veterinarios(id, nombre)",
    )
    .single();

  if (error) {
    throw missingTableError(error, "horarios") || new Error("No se pudo actualizar el horario.");
  }
  return data;
}

export async function eliminarHorario(id) {
  const { error } = await supabase.from("clinica_horarios").delete().eq("id", id);
  if (error) {
    throw missingTableError(error, "horarios") || new Error("No se pudo eliminar el horario.");
  }
}

const PRODUCTO_SELECT =
  "id, nombre, descripcion, stock, stock_minimo, unidad, precio, precio_costo_sin_iva, precio_costo_con_iva, iva_porcentaje, ganancia_porcentaje, fecha_vencimiento, dias_alerta_vencimiento, proveedor_id, categoria_id, activo";

const PROVEEDOR_SELECT = "id, nombre, direccion, telefono, sitio_web, activo, creado_en";

const CATEGORIA_SELECT = "id, nombre, es_sistema, codigo_sistema, creado_en";

export const CATEGORIAS_INVENTARIO_DEFAULT = [
  { codigo: "farmacos", nombre: "Fármacos" },
  { codigo: "accesorios_descartables", nombre: "Descartables" },
  { codigo: "alimentos", nombre: "Alimentos" },
];

// Nombres por defecto anteriores: se reemplazan solo si la clínica no los personalizó.
const CATEGORIAS_NOMBRE_ANTERIOR = {
  accesorios_descartables: "Accesorios Descartables",
};

const CATEGORIA_SISTEMA_CODIGOS = new Set(
  CATEGORIAS_INVENTARIO_DEFAULT.map((d) => d.codigo),
);

const IVA_DEFAULT = 21;
const DIAS_ALERTA_VENCIMIENTO_DEFAULT = 30;

function toNullableNumber(value) {
  if (value === "" || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toNullableDate(value) {
  if (value === "" || value == null) return null;
  const raw = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  return raw;
}

function startOfTodayLocal() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseFechaLocal(value) {
  const raw = toNullableDate(value) || (typeof value === "string" ? value.slice(0, 10) : "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, day] = raw.split("-").map(Number);
  return new Date(y, m - 1, day);
}

function normalizeProductoPayload(input = {}) {
  const iva = toNullableNumber(input.iva_porcentaje);
  return {
    nombre: input.nombre != null ? String(input.nombre).trim() : undefined,
    descripcion:
      input.descripcion === undefined
        ? undefined
        : input.descripcion?.trim()
          ? String(input.descripcion).trim()
          : null,
    stock:
      input.stock === undefined ? undefined : Math.max(0, Math.floor(Number(input.stock) || 0)),
    stock_minimo:
      input.stock_minimo === undefined
        ? undefined
        : Math.max(0, Math.floor(Number(input.stock_minimo) || 0)),
    unidad: input.unidad === undefined ? undefined : String(input.unidad || "u").trim() || "u",
    precio: input.precio === undefined ? undefined : toNullableNumber(input.precio),
    precio_costo_sin_iva:
      input.precio_costo_sin_iva === undefined
        ? undefined
        : toNullableNumber(input.precio_costo_sin_iva),
    precio_costo_con_iva:
      input.precio_costo_con_iva === undefined
        ? undefined
        : toNullableNumber(input.precio_costo_con_iva),
    iva_porcentaje: iva == null ? undefined : Math.max(0, iva),
    ganancia_porcentaje:
      input.ganancia_porcentaje === undefined
        ? undefined
        : toNullableNumber(input.ganancia_porcentaje),
    fecha_vencimiento:
      input.fecha_vencimiento === undefined
        ? undefined
        : toNullableDate(input.fecha_vencimiento),
    dias_alerta_vencimiento:
      input.dias_alerta_vencimiento === undefined
        ? undefined
        : Math.max(0, Math.floor(Number(input.dias_alerta_vencimiento) || 0)),
    proveedor_id:
      input.proveedor_id === undefined
        ? undefined
        : input.proveedor_id
          ? String(input.proveedor_id)
          : null,
    categoria_id:
      input.categoria_id === undefined
        ? undefined
        : input.categoria_id
          ? String(input.categoria_id)
          : null,
  };
}

/** Stock bajo cuando stock <= stock_minimo (default 3 si el campo no vino). */
export function productoStockBajo(producto) {
  const stock = Number(producto?.stock) || 0;
  const minRaw = Number(producto?.stock_minimo);
  const min = Number.isFinite(minRaw) && minRaw >= 0 ? minRaw : 3;
  return stock <= min;
}

export function stockMinimoDe(producto) {
  const minRaw = Number(producto?.stock_minimo);
  return Number.isFinite(minRaw) && minRaw >= 0 ? minRaw : 3;
}

export function diasAlertaVencimientoDe(producto) {
  const raw = Number(producto?.dias_alerta_vencimiento);
  return Number.isFinite(raw) && raw >= 0 ? raw : DIAS_ALERTA_VENCIMIENTO_DEFAULT;
}

/** Días restantes hasta el vencimiento (negativo = ya venció). null si no hay fecha. */
export function diasHastaVencimiento(producto) {
  const fecha = parseFechaLocal(producto?.fecha_vencimiento);
  if (!fecha) return null;
  const hoy = startOfTodayLocal();
  return Math.round((fecha.getTime() - hoy.getTime()) / 86400000);
}

/** En ventana de alerta o ya vencido. */
export function productoProximoVencer(producto) {
  const dias = diasHastaVencimiento(producto);
  if (dias == null) return false;
  return dias <= diasAlertaVencimientoDe(producto);
}

export function productoVencido(producto) {
  const dias = diasHastaVencimiento(producto);
  return dias != null && dias < 0;
}

/** Entra a pedidos sugeridos si hay stock bajo o vencimiento cercano/vencido. */
export function productoNecesitaPedido(producto) {
  return productoStockBajo(producto) || productoProximoVencer(producto);
}

/** Cantidad sugerida: lo que falta para alcanzar el stock mínimo. */
export function cantidadPedidoSugerida(producto) {
  const stock = Number(producto?.stock) || 0;
  const min = stockMinimoDe(producto);
  const faltante = min - stock;
  if (faltante > 0) return faltante;
  // Solo alerta de vencimiento (stock ya ≥ mínimo): sugerir reponer el mínimo.
  return Math.max(1, min);
}

export function motivosPedidoSugerido(producto) {
  const motivos = [];
  if (productoStockBajo(producto)) motivos.push("stock_bajo");
  if (productoVencido(producto)) motivos.push("vencido");
  else if (productoProximoVencer(producto)) motivos.push("vencimiento");
  return motivos;
}

export async function listarProductos(clinicaId) {
  const { data, error } = await supabase
    .from("clinica_productos")
    .select(PRODUCTO_SELECT)
    .eq("clinica_id", clinicaId)
    .order("nombre", { ascending: true });

  if (error) {
    // Compatibilidad si aún no corrieron migraciones de inventario.
    if (
      /stock_minimo|precio_costo|ganancia_porcentaje|iva_porcentaje|fecha_vencimiento|dias_alerta_vencimiento|proveedor_id|categoria_id|schema cache/i.test(
        error.message || "",
      )
    ) {
      const legacy = await supabase
        .from("clinica_productos")
        .select("id, nombre, descripcion, stock, unidad, precio, activo")
        .eq("clinica_id", clinicaId)
        .order("nombre", { ascending: true });
      if (legacy.error) {
        throw (
          missingTableError(legacy.error, "productos") ||
          new Error("No se pudo cargar el stock.")
        );
      }
      return (legacy.data ?? []).map((row) => ({
        ...row,
        stock_minimo: 3,
        precio_costo_sin_iva: null,
        precio_costo_con_iva: null,
        iva_porcentaje: IVA_DEFAULT,
        ganancia_porcentaje: null,
        fecha_vencimiento: null,
        dias_alerta_vencimiento: DIAS_ALERTA_VENCIMIENTO_DEFAULT,
        proveedor_id: null,
        categoria_id: null,
      }));
    }
    throw missingTableError(error, "productos") || new Error("No se pudo cargar el stock.");
  }
  return data ?? [];
}

export async function crearProducto(clinicaId, input) {
  const payload = normalizeProductoPayload(input);
  const { data, error } = await supabase
    .from("clinica_productos")
    .insert({
      clinica_id: clinicaId,
      nombre: payload.nombre,
      descripcion: payload.descripcion ?? null,
      stock: payload.stock ?? 0,
      stock_minimo: payload.stock_minimo ?? 3,
      unidad: payload.unidad || "u",
      precio: payload.precio ?? null,
      precio_costo_sin_iva: payload.precio_costo_sin_iva ?? null,
      precio_costo_con_iva: payload.precio_costo_con_iva ?? null,
      iva_porcentaje: payload.iva_porcentaje ?? IVA_DEFAULT,
      ganancia_porcentaje: payload.ganancia_porcentaje ?? null,
      fecha_vencimiento: payload.fecha_vencimiento ?? null,
      dias_alerta_vencimiento:
        payload.dias_alerta_vencimiento ?? DIAS_ALERTA_VENCIMIENTO_DEFAULT,
      proveedor_id: payload.proveedor_id ?? null,
      categoria_id: payload.categoria_id ?? null,
    })
    .select(PRODUCTO_SELECT)
    .single();

  if (error) {
    throw missingTableError(error, "productos") || new Error("No se pudo agregar el producto.");
  }
  return data;
}

function normalizeProveedorPayload(input = {}) {
  return {
    nombre: input.nombre != null ? String(input.nombre).trim() : undefined,
    direccion:
      input.direccion === undefined
        ? undefined
        : input.direccion?.trim()
          ? String(input.direccion).trim()
          : null,
    telefono:
      input.telefono === undefined
        ? undefined
        : input.telefono?.trim()
          ? String(input.telefono).trim()
          : null,
    sitio_web:
      input.sitio_web === undefined
        ? undefined
        : input.sitio_web?.trim()
          ? String(input.sitio_web).trim()
          : null,
    activo: input.activo === undefined ? undefined : Boolean(input.activo),
  };
}

export async function listarProveedores(clinicaId) {
  const { data, error } = await supabase
    .from("clinica_proveedores")
    .select(PROVEEDOR_SELECT)
    .eq("clinica_id", clinicaId)
    .order("nombre", { ascending: true });

  if (error) {
    throw (
      missingTableError(error, "proveedores") ||
      new Error("No se pudo cargar los proveedores. Ejecutá supabase/chapitas/56_clinica_proveedores.sql.")
    );
  }
  return data ?? [];
}

export async function crearProveedor(clinicaId, input) {
  const payload = normalizeProveedorPayload(input);
  if (!payload.nombre || payload.nombre.length < 2) {
    throw new Error("Ingresá el nombre del proveedor.");
  }
  const { data, error } = await supabase
    .from("clinica_proveedores")
    .insert({
      clinica_id: clinicaId,
      nombre: payload.nombre,
      direccion: payload.direccion ?? null,
      telefono: payload.telefono ?? null,
      sitio_web: payload.sitio_web ?? null,
    })
    .select(PROVEEDOR_SELECT)
    .single();

  if (error) {
    throw missingTableError(error, "proveedores") || new Error("No se pudo crear el proveedor.");
  }
  return data;
}

export async function actualizarProveedor(id, input) {
  const payload = normalizeProveedorPayload(input);
  const update = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value !== undefined) update[key] = value;
  }
  if (Object.keys(update).length === 0) {
    throw new Error("No hay cambios para guardar.");
  }
  const { data, error } = await supabase
    .from("clinica_proveedores")
    .update(update)
    .eq("id", id)
    .select(PROVEEDOR_SELECT)
    .single();

  if (error) {
    throw (
      missingTableError(error, "proveedores") ||
      new Error("No se pudo actualizar el proveedor.")
    );
  }
  return data;
}

export async function eliminarProveedor(id) {
  const { error } = await supabase.from("clinica_proveedores").delete().eq("id", id);
  if (error) {
    throw (
      missingTableError(error, "proveedores") ||
      new Error("No se pudo eliminar el proveedor.")
    );
  }
}

/**
 * Pedidos sugeridos a partir de stock bajo / vencimiento cercano.
 * Agrupa por proveedor (sin asignar = "Sin proveedor").
 */
export function armarPedidosSugeridos(productos, proveedores = []) {
  const byId = new Map((proveedores || []).map((p) => [p.id, p]));
  const items = (productos || [])
    .filter((p) => productoNecesitaPedido(p))
    .map((p) => ({
      producto: p,
      cantidad: cantidadPedidoSugerida(p),
      motivos: motivosPedidoSugerido(p),
      proveedor: p.proveedor_id ? byId.get(p.proveedor_id) || null : null,
    }))
    .sort((a, b) => String(a.producto.nombre).localeCompare(String(b.producto.nombre), "es"));

  const groups = new Map();
  for (const item of items) {
    const key = item.proveedor?.id || "__sin_proveedor__";
    if (!groups.has(key)) {
      groups.set(key, {
        proveedor: item.proveedor,
        items: [],
      });
    }
    groups.get(key).items.push(item);
  }

  return {
    totalItems: items.length,
    groups: [...groups.values()].sort((a, b) => {
      const na = a.proveedor?.nombre || "Sin proveedor";
      const nb = b.proveedor?.nombre || "Sin proveedor";
      if (!a.proveedor && b.proveedor) return 1;
      if (a.proveedor && !b.proveedor) return -1;
      return na.localeCompare(nb, "es");
    }),
  };
}

export async function actualizarProducto(id, input) {
  const payload = normalizeProductoPayload(input);
  const update = {};
  for (const [key, value] of Object.entries(payload)) {
    if (value !== undefined) update[key] = value;
  }
  if (Object.keys(update).length === 0) {
    throw new Error("No hay cambios para guardar.");
  }

  const { data, error } = await supabase
    .from("clinica_productos")
    .update(update)
    .eq("id", id)
    .select(PRODUCTO_SELECT)
    .single();

  if (error) {
    throw missingTableError(error, "productos") || new Error("No se pudo actualizar el producto.");
  }
  return data;
}

/** Suma cantidad al stock existente y opcionalmente actualiza precios / mínimo. */
export async function sumarStockProducto(id, cantidad, extras = {}) {
  const add = Math.max(0, Math.floor(Number(cantidad) || 0));
  const { data: actual, error: readError } = await supabase
    .from("clinica_productos")
    .select("stock")
    .eq("id", id)
    .single();

  if (readError) {
    throw (
      missingTableError(readError, "productos") ||
      new Error("No se pudo leer el producto para sumar stock.")
    );
  }

  return actualizarProducto(id, {
    ...extras,
    stock: Math.max(0, (Number(actual?.stock) || 0) + add),
  });
}

export async function actualizarStockProducto(id, stock) {
  return actualizarProducto(id, { stock });
}

export async function eliminarProducto(id) {
  const { error } = await supabase.from("clinica_productos").delete().eq("id", id);
  if (error) {
    throw missingTableError(error, "productos") || new Error("No se pudo eliminar el producto.");
  }
}

async function vincularCodigosSistemaPendientes(clinicaId) {
  const { data: sistemaRows, error } = await supabase
    .from("clinica_producto_categorias")
    .select("id, codigo_sistema, creado_en")
    .eq("clinica_id", clinicaId)
    .eq("es_sistema", true)
    .order("creado_en", { ascending: true });

  if (error) {
    throw (
      missingTableError(error, "categorías") ||
      new Error("No se pudieron vincular las categorías de sistema.")
    );
  }

  const rows = sistemaRows ?? [];
  const usedCodes = new Set(
    rows.map((r) => r.codigo_sistema).filter((c) => c && CATEGORIA_SISTEMA_CODIGOS.has(c)),
  );
  const orphans = rows.filter((r) => !r.codigo_sistema);
  const missingCodes = CATEGORIAS_INVENTARIO_DEFAULT.map((d) => d.codigo).filter(
    (c) => !usedCodes.has(c),
  );

  if (orphans.length === 0 || orphans.length !== missingCodes.length) return;

  for (let i = 0; i < orphans.length; i += 1) {
    const codigo = missingCodes[i];
    const { error: updateError } = await supabase
      .from("clinica_producto_categorias")
      .update({ codigo_sistema: codigo })
      .eq("id", orphans[i].id)
      .is("codigo_sistema", null);

    if (updateError) {
      if (/unique|duplicate/i.test(updateError.message || "")) continue;
      throw (
        missingTableError(updateError, "categorías") ||
        new Error("No se pudo vincular el código de una categoría de sistema.")
      );
    }
  }
}

async function asegurarCategoriasDefault(clinicaId) {
  if (!clinicaId) return;

  await vincularCodigosSistemaPendientes(clinicaId);

  const defaultRows = CATEGORIAS_INVENTARIO_DEFAULT.map(({ codigo, nombre }) => ({
    clinica_id: clinicaId,
    codigo_sistema: codigo,
    nombre,
    es_sistema: true,
  }));

  const { error: upsertError } = await supabase
    .from("clinica_producto_categorias")
    .upsert(defaultRows, { onConflict: "clinica_id,codigo_sistema", ignoreDuplicates: true });

  if (upsertError) {
    const { data: existentes, error: readError } = await supabase
      .from("clinica_producto_categorias")
      .select("codigo_sistema")
      .eq("clinica_id", clinicaId)
      .not("codigo_sistema", "is", null);

    if (readError) {
      throw (
        missingTableError(readError, "categorías") ||
        missingTableError(upsertError, "categorías") ||
        new Error(
          "No se pudieron cargar las categorías. Ejecutá supabase/chapitas/80_clinica_producto_categorias_codigo_sistema.sql.",
        )
      );
    }

    const have = new Set((existentes || []).map((r) => r.codigo_sistema).filter(Boolean));
    const missing = CATEGORIAS_INVENTARIO_DEFAULT.filter((d) => !have.has(d.codigo));
    for (const { codigo, nombre } of missing) {
      const { error: insertError } = await supabase.from("clinica_producto_categorias").insert({
        clinica_id: clinicaId,
        codigo_sistema: codigo,
        nombre,
        es_sistema: true,
      });
      if (insertError && !/duplicate|unique/i.test(insertError.message || "")) {
        throw (
          missingTableError(insertError, "categorías") ||
          new Error("No se pudieron crear las categorías por defecto.")
        );
      }
    }
  }
}

async function actualizarNombresDefaultAnteriores(rows) {
  const resultado = [...rows];
  for (const { codigo, nombre } of CATEGORIAS_INVENTARIO_DEFAULT) {
    const anterior = CATEGORIAS_NOMBRE_ANTERIOR[codigo];
    if (!anterior) continue;
    const idx = resultado.findIndex(
      (r) => r.codigo_sistema === codigo && String(r.nombre || "").trim() === anterior,
    );
    if (idx < 0 || resultado.some((r) => r.nombre === nombre)) continue;

    const row = resultado[idx];
    const { data, error } = await supabase
      .from("clinica_producto_categorias")
      .update({ nombre })
      .eq("id", row.id)
      .eq("nombre", row.nombre)
      .select(CATEGORIA_SELECT)
      .maybeSingle();
    if (!error && data) resultado[idx] = data;
  }
  return resultado;
}

export async function listarCategoriasProducto(clinicaId) {
  await asegurarCategoriasDefault(clinicaId);
  const { data, error } = await supabase
    .from("clinica_producto_categorias")
    .select(CATEGORIA_SELECT)
    .eq("clinica_id", clinicaId)
    .order("nombre", { ascending: true });

  if (error) {
    throw (
      missingTableError(error, "categorías") ||
      new Error(
        "No se pudieron cargar las categorías. Ejecutá supabase/chapitas/80_clinica_producto_categorias_codigo_sistema.sql.",
      )
    );
  }

  const rows = await actualizarNombresDefaultAnteriores(data ?? []);
  const defaultRank = new Map(
    CATEGORIAS_INVENTARIO_DEFAULT.map((d, i) => [d.codigo, i]),
  );
  return [...rows].sort((a, b) => {
    const ra = a.codigo_sistema && defaultRank.has(a.codigo_sistema)
      ? defaultRank.get(a.codigo_sistema)
      : 1000;
    const rb = b.codigo_sistema && defaultRank.has(b.codigo_sistema)
      ? defaultRank.get(b.codigo_sistema)
      : 1000;
    if (ra !== rb) return ra - rb;
    return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
  });
}

export async function crearCategoriaProducto(clinicaId, nombre) {
  const clean = String(nombre || "").trim();
  if (clean.length < 2) throw new Error("Ingresá un nombre de categoría.");

  const { data, error } = await supabase
    .from("clinica_producto_categorias")
    .insert({
      clinica_id: clinicaId,
      nombre: clean,
      es_sistema: false,
    })
    .select(CATEGORIA_SELECT)
    .single();

  if (error) {
    if (/unique|duplicate/i.test(error.message || "")) {
      throw new Error("Esa categoría ya existe.");
    }
    throw (
      missingTableError(error, "categorías") ||
      new Error("No se pudo crear la categoría.")
    );
  }
  return data;
}

export async function actualizarCategoriaProducto(id, nombre) {
  const clean = String(nombre || "").trim();
  if (clean.length < 2) throw new Error("Ingresá un nombre de categoría.");
  if (!id) throw new Error("No se encontró la categoría.");

  // Solo se actualiza el nombre visible; codigo_sistema no se modifica aquí.
  const { data, error } = await supabase
    .from("clinica_producto_categorias")
    .update({ nombre: clean })
    .eq("id", id)
    .select(CATEGORIA_SELECT)
    .single();

  if (error) {
    if (/unique|duplicate/i.test(error.message || "")) {
      throw new Error("Esa categoría ya existe.");
    }
    throw (
      missingTableError(error, "categorías") ||
      new Error("No se pudo actualizar la categoría.")
    );
  }
  return data;
}

export async function eliminarCategoriaProducto(id) {
  const { data: row, error: readError } = await supabase
    .from("clinica_producto_categorias")
    .select("id, es_sistema, nombre")
    .eq("id", id)
    .single();

  if (readError) {
    throw (
      missingTableError(readError, "categorías") ||
      new Error("No se encontró la categoría.")
    );
  }
  if (row?.es_sistema) {
    throw new Error(`La categoría “${row.nombre}” es del sistema y no se puede eliminar.`);
  }

  const { error } = await supabase.from("clinica_producto_categorias").delete().eq("id", id);
  if (error) {
    throw (
      missingTableError(error, "categorías") ||
      new Error("No se pudo eliminar la categoría.")
    );
  }
}

export const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
