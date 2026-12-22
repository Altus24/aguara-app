import {
  IMAGE_COMPRESS_PHOTO,
  IMAGE_UPLOAD_TYPES,
  prepareImageFileForUpload,
} from "@/lib/compressImage";
import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  calcEdad,
  propagarDatosMascotaAClinicaPacientes,
  sincronizarMascotaPorClinicaCabecera,
} from "@/lib/chapitas/tutorPortal";

async function syncCabeceraBestEffort(mascotaId) {
  if (!mascotaId) return;
  try {
    await sincronizarMascotaPorClinicaCabecera(mascotaId);
  } catch (err) {
    console.error("No se pudo sincronizar la mascota en la clínica de cabecera:", err);
  }
}

/** Actualiza fichas clínicas ya vinculadas (cualquier clínica, no solo cabecera). */
async function syncPacientesBestEffort(mascotaId) {
  if (!mascotaId) return;
  try {
    await propagarDatosMascotaAClinicaPacientes(mascotaId);
  } catch (err) {
    console.error("No se pudo propagar datos de la mascota a clínicas:", err);
  }
}

const PHOTO_TYPES = IMAGE_UPLOAD_TYPES;
const MAX_PHOTO_BYTES = IMAGE_COMPRESS_PHOTO.maxBytes;

function missing(error) {
  if (/mascotas|clinica_|schema cache|does not exist/i.test(error?.message || "")) {
    return new Error(
      "Falta el esquema clínico de mascota. Ejecutá supabase/chapitas/14_mascota_perfil_clinico.sql en Supabase.",
    );
  }
  return null;
}

/** Evita reintentar tablas ausentes en prod (p. ej. 404 de tutor_desparasitaciones). */
const MISSING_TABLES = new Set();

function tableMissing(name) {
  return MISSING_TABLES.has(name);
}

function markTableMissing(name) {
  MISSING_TABLES.add(name);
}

function isMissingTableError(error, tableName) {
  const blob = `${error?.message || ""} ${error?.code || ""} ${error?.details || ""}`;
  return new RegExp(
    `${tableName}|schema cache|does not exist|PGRST205|Could not find the table|404`,
    "i",
  ).test(blob);
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw missing(error) || new Error(error.message);
  return data;
}

/** Sin firma_imagen: el listado del tutor no la muestra; el modal pide detalle al abrir. */
const CONSULTAS_PERFIL_SELECTS = [
  "id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, agregar_pedido_estudio, pedido_estudio_texto, incluir_diagnostico_pedido_estudio, incluir_diagnostico_receta, incluir_uso_veterinario_receta, cerrada, firmado_por, cerrado_en, clinicas(id, nombre), clinica_veterinarios(id, nombre, matricula)",
  "id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, incluir_uso_veterinario_receta, cerrada, firmado_por, cerrado_en, clinicas(id, nombre), clinica_veterinarios(id, nombre, matricula)",
  "id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, cerrada, firmado_por, cerrado_en, clinicas(id, nombre), clinica_veterinarios(id, nombre, matricula)",
  // Mismo shape que historialClinicoTutor (probado con sesión tutor).
  "id, paciente_id, clinica_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, observaciones, cerrada, firmado_por, clinica_pacientes(id, nombre, especie, raza, foto_url), clinica_veterinarios(id, nombre), clinicas(id, nombre)",
  "id, paciente_id, clinica_id, fecha, motivo, diagnostico, tratamiento, medicacion, observaciones, cerrada, firmado_por, clinica_veterinarios(id, nombre), clinicas(id, nombre)",
  "id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, observaciones, cerrada, firmado_por, cerrado_en",
  "id, fecha, motivo, diagnostico, tratamiento, medicacion, cerrada, firmado_por",
];

export async function listarConsultasPerfilMascota(pacienteIds) {
  if (!pacienteIds?.length) return [];
  let lastError = null;
  for (const select of CONSULTAS_PERFIL_SELECTS) {
    const { data, error } = await supabase
      .from("clinica_consultas")
      .select(select)
      .in("paciente_id", pacienteIds)
      .order("fecha", { ascending: false })
      .limit(50);
    if (!error) {
      return (data || []).map((row) => ({
        ...row,
        agregar_pedido_estudio: Boolean(row.agregar_pedido_estudio),
        pedido_estudio_texto: row.pedido_estudio_texto ?? null,
        incluir_diagnostico_pedido_estudio: Boolean(
          row.incluir_diagnostico_pedido_estudio,
        ),
        incluir_diagnostico_receta: Boolean(row.incluir_diagnostico_receta),
        incluir_uso_veterinario_receta: Boolean(row.incluir_uso_veterinario_receta),
      }));
    }
    lastError = error;
    // Cualquier fallo de esquema/relación/columna → probar select más liviano.
    // No abortar en el primero: en prod a veces falla el embed y el Historial igual anda.
    const msg = `${error.message || ""} ${error.code || ""} ${error.details || ""}`;
    if (!/schema cache|does not exist|column|Could not find|PGRST|relationship|embed/i.test(msg)) {
      throw missing(error) || new Error(error.message);
    }
  }
  throw missing(lastError) || new Error(lastError?.message || "No se pudieron cargar las consultas.");
}

async function uploadFotoMascota(mascotaId, file) {
  if (!file) throw new Error("Elegí una foto.");
  file = await prepareImageFileForUpload(file, IMAGE_COMPRESS_PHOTO);
  if (!PHOTO_TYPES.has(file.type)) {
    throw new Error("La foto tiene que ser JPG, PNG o WebP.");
  }
  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error("La foto no puede superar 4 MB.");
  }
  const extension =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${mascotaId}/${crypto.randomUUID()}.${extension}`;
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

/** Actualiza la foto de perfil de la mascota (y fichas clínicas con la misma chapita). */
export async function actualizarFotoMascota(chapitaId, file) {
  if (!chapitaId) throw new Error("Falta la mascota.");
  const fotoUrl = await uploadFotoMascota(chapitaId, file);
  const { data, error } = await supabase
    .from("mascotas")
    .update({ foto_url: fotoUrl })
    .eq("id", chapitaId)
    .select("id, foto_url")
    .single();
  if (error) throw missing(error) || new Error(error.message);

  // Best-effort: alinear foto en pacientes clínicos vinculados a la chapita.
  const { error: syncError } = await supabase
    .from("clinica_pacientes")
    .update({ foto_url: fotoUrl })
    .or(`mascota_chapita_id.eq.${chapitaId},chapita_codigo.eq.${chapitaId}`);
  if (syncError && !/clinica_pacientes|schema cache|does not exist/i.test(syncError.message || "")) {
    console.error(syncError);
  }

  return data;
}

export async function actualizarDatosBasicosMascota(
  chapitaId,
  {
    nombre_mascota,
    especie,
    raza,
    color,
    sexo,
    nro_chip,
    fecha_nacimiento,
    peso,
    castrado,
    temperamento,
    enfermedad,
    alergias,
    medicacion,
    datos_adicionales,
    clinica_cabecera_id,
    clinica_ref_nombre,
    clinica_ref_direccion,
    clinica_ref_telefono,
    fallecido,
  },
) {
  const payload = {
    fecha_nacimiento: fecha_nacimiento || null,
    peso: peso === "" || peso == null ? null : Number(peso),
  };
  if (nombre_mascota !== undefined) {
    const nombre = String(nombre_mascota || "").trim();
    if (!nombre) throw new Error("Ingresá el nombre de la mascota.");
    payload.nombre_mascota = nombre;
  }
  if (especie !== undefined) payload.especie = especie || null;
  if (raza !== undefined) payload.raza = String(raza || "").trim() || null;
  if (color !== undefined) payload.color = String(color || "").trim() || null;
  if (sexo !== undefined) payload.sexo = sexo || null;
  if (nro_chip !== undefined) payload.nro_chip = String(nro_chip || "").trim() || null;
  if (castrado === "si" || castrado === true) payload.castrado = true;
  else if (castrado === "no" || castrado === false) payload.castrado = false;
  else if (castrado === "ns" || castrado === "" || castrado == null) payload.castrado = null;
  if (temperamento !== undefined) payload.temperamento = temperamento || null;
  if (enfermedad !== undefined) {
    payload.enfermedad = String(enfermedad || "").trim() || null;
  }
  if (alergias !== undefined) {
    payload.alergias = String(alergias || "").trim() || null;
  }
  if (medicacion !== undefined) {
    payload.medicacion = String(medicacion || "").trim() || null;
  }
  if (datos_adicionales !== undefined) {
    payload.datos_adicionales = String(datos_adicionales || "").trim() || null;
  }
  if (clinica_cabecera_id !== undefined) {
    payload.clinica_cabecera_id = clinica_cabecera_id || null;
  }
  if (clinica_ref_nombre !== undefined) {
    payload.clinica_ref_nombre = String(clinica_ref_nombre || "").trim() || null;
  }
  if (clinica_ref_direccion !== undefined) {
    payload.clinica_ref_direccion = String(clinica_ref_direccion || "").trim() || null;
  }
  if (clinica_ref_telefono !== undefined) {
    payload.clinica_ref_telefono = String(clinica_ref_telefono || "").trim() || null;
  }
  if (fallecido !== undefined) {
    const esFallecido = Boolean(fallecido);
    payload.fallecido = esFallecido;
    if (!esFallecido) {
      payload.fallecido_desde = null;
    } else {
      const { data: actual } = await supabase
        .from("mascotas")
        .select("fallecido_desde")
        .eq("id", chapitaId)
        .maybeSingle();
      if (!actual?.fallecido_desde) {
        payload.fallecido_desde = new Date().toISOString();
      }
    }
  }

  const hasClinicaRefValues = Boolean(
    payload.clinica_ref_nombre ||
      payload.clinica_ref_direccion ||
      payload.clinica_ref_telefono,
  );

  let { data, error } = await supabase
    .from("mascotas")
    .update(payload)
    .eq("id", chapitaId)
    .select(
      "id, nombre_mascota, especie, raza, color, sexo, nro_chip, fecha_nacimiento, peso, castrado, temperamento, enfermedad, alergias, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, fallecido, fallecido_desde",
    )
    .single();

  if (error && /\balergias\b/i.test(error.message || "")) {
    if (payload.alergias) {
      throw new Error(
        "Falta la columna alergias. Ejecutá supabase/chapitas/76_mascota_alergias.sql en Supabase.",
      );
    }
    delete payload.alergias;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select(
        "id, nombre_mascota, especie, raza, color, sexo, nro_chip, fecha_nacimiento, peso, castrado, temperamento, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, fallecido, fallecido_desde",
      )
      .single());
  }

  if (error && /\bcolor\b/i.test(error.message || "")) {
    if (payload.color) {
      throw new Error(
        "Falta la columna color. Ejecutá supabase/chapitas/75_mascota_color.sql en Supabase.",
      );
    }
    delete payload.color;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select(
        "id, nombre_mascota, especie, raza, sexo, nro_chip, fecha_nacimiento, peso, castrado, temperamento, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, fallecido, fallecido_desde",
      )
      .single());
  }

  if (error && /fallecido/i.test(error.message || "")) {
    if (payload.fallecido != null) {
      throw new Error(
        "Falta el esquema de mascota fallecida. Ejecutá supabase/chapitas/58_mascota_fallecido.sql en Supabase.",
      );
    }
    delete payload.fallecido;
    delete payload.fallecido_desde;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select(
        "id, nombre_mascota, especie, raza, sexo, nro_chip, fecha_nacimiento, peso, castrado, temperamento, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono",
      )
      .single());
  }

  if (error && /enfermedad|medicacion|datos_adicionales/i.test(error.message || "")) {
    delete payload.enfermedad;
    delete payload.medicacion;
    delete payload.datos_adicionales;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select(
        "id, nombre_mascota, especie, raza, sexo, nro_chip, fecha_nacimiento, peso, castrado, temperamento, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono",
      )
      .single());
  }

  if (
    error &&
    /temperamento/i.test(error.message || "") &&
    /schema cache|does not exist|could not find/i.test(error.message || "") &&
    !/check constraint|violates/i.test(error.message || "")
  ) {
    delete payload.temperamento;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select(
        "id, fecha_nacimiento, peso, castrado, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono",
      )
      .single());
  }

  if (error && /clinica_ref_/i.test(error.message || "")) {
    if (hasClinicaRefValues) {
      throw new Error(
        "Faltan las columnas de clínica de referencia. Ejecutá supabase/chapitas/38_mascota_clinica_referencia.sql en Supabase y recargá el schema.",
      );
    }
    delete payload.clinica_ref_nombre;
    delete payload.clinica_ref_direccion;
    delete payload.clinica_ref_telefono;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select("id, fecha_nacimiento, peso, castrado, temperamento, clinica_cabecera_id")
      .single());
  }

  if (error && /clinica_cabecera/i.test(error.message || "")) {
    delete payload.clinica_cabecera_id;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select(
        hasClinicaRefValues
          ? "id, fecha_nacimiento, peso, castrado, temperamento, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono"
          : "id, fecha_nacimiento, peso, castrado, temperamento",
      )
      .single());
    if (error && /clinica_ref_/i.test(error.message || "") && hasClinicaRefValues) {
      throw new Error(
        "Faltan las columnas de clínica de referencia. Ejecutá supabase/chapitas/38_mascota_clinica_referencia.sql en Supabase y recargá el schema.",
      );
    }
  }

  if (error && /mascotas_temperamento_check|temperamentos_validos/i.test(error.message || "")) {
    throw new Error(
      "No se pudo guardar más de un temperamento. Ejecutá supabase/chapitas/90_temperamento_multiple.sql en Supabase.",
    );
  }
  if (error) throw missing(error) || new Error(error.message);
  // Sync clínico en segundo plano: no alargar el guardado del tutor.
  if (data?.clinica_cabecera_id || payload.clinica_cabecera_id) {
    void syncCabeceraBestEffort(chapitaId);
  }
  void syncPacientesBestEffort(chapitaId);
  return data;
}

export async function actualizarClinicaReferenciaMascota(
  chapitaId,
  {
    clinica_cabecera_id,
    clinica_ref_nombre,
    clinica_ref_direccion,
    clinica_ref_telefono,
    /** Si true, permite guardar sin clínica (limpia cabecera y referencia). */
    permitirVacio = false,
  } = {},
) {
  const payload = {
    clinica_cabecera_id:
      clinica_cabecera_id === undefined ? undefined : clinica_cabecera_id || null,
    clinica_ref_nombre: String(clinica_ref_nombre || "").trim() || null,
    clinica_ref_direccion: String(clinica_ref_direccion || "").trim() || null,
    clinica_ref_telefono: String(clinica_ref_telefono || "").trim() || null,
  };
  if (payload.clinica_cabecera_id === undefined) {
    delete payload.clinica_cabecera_id;
  }

  const sinDatos =
    !payload.clinica_ref_nombre &&
    !payload.clinica_ref_direccion &&
    !payload.clinica_ref_telefono &&
    !payload.clinica_cabecera_id;

  if (sinDatos && !permitirVacio) {
    throw new Error("Indicá al menos el nombre de la clínica.");
  }

  let { data, error } = await supabase
    .from("mascotas")
    .update(payload)
    .eq("id", chapitaId)
    .select(
      "id, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono",
    )
    .single();

  if (error && /clinica_ref_/i.test(error.message || "")) {
    throw new Error(
      "Faltan las columnas de clínica de referencia. Ejecutá supabase/chapitas/38_mascota_clinica_referencia.sql en Supabase y recargá el schema.",
    );
  }

  if (error && /clinica_cabecera/i.test(error.message || "")) {
    delete payload.clinica_cabecera_id;
    ({ data, error } = await supabase
      .from("mascotas")
      .update(payload)
      .eq("id", chapitaId)
      .select("id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono")
      .single());
    if (error && /clinica_ref_/i.test(error.message || "")) {
      throw new Error(
        "Faltan las columnas de clínica de referencia. Ejecutá supabase/chapitas/38_mascota_clinica_referencia.sql en Supabase y recargá el schema.",
      );
    }
  }

  if (error) throw missing(error) || new Error(error.message);
  if (data?.clinica_cabecera_id || payload.clinica_cabecera_id) {
    void syncCabeceraBestEffort(chapitaId);
  }
  return data;
}

function normalizeHorariosPayload(list) {
  return (Array.isArray(list) ? list : [])
    .map((h) => String(h || "").trim().slice(0, 5))
    .filter((h) => /^\d{2}:\d{2}$/.test(h));
}

export async function crearTratamiento(clinicaId, payload) {
  return run(
    supabase
      .from("clinica_tratamientos")
      .insert({
        clinica_id: clinicaId,
        paciente_id: payload.paciente_id,
        titulo: payload.titulo.trim(),
        detalle: payload.detalle?.trim() || null,
        fecha_inicio: payload.fecha_inicio || new Date().toISOString().slice(0, 10),
        fecha_fin: payload.de_por_vida ? null : payload.fecha_fin || null,
        de_por_vida: Boolean(payload.de_por_vida),
        horarios: normalizeHorariosPayload(payload.horarios),
        activo: true,
      })
      .select("id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo")
      .single(),
  );
}

function basePerfil(mascota, extras = {}) {
  const fechaNacimiento = extras.fecha_nacimiento ?? mascota.fecha_nacimiento ?? null;
  const peso = extras.peso ?? mascota.peso ?? null;
  return {
    chapitaId: mascota.id,
    tutor_id: mascota.tutor_id,
    nombre: mascota.nombre_mascota,
    especie: mascota.especie || null,
    raza: mascota.raza || null,
    color: mascota.color || null,
    sexo: mascota.sexo || null,
    castrado: mascota.castrado,
    temperamento: mascota.temperamento || null,
    nro_sistema: mascota.nro_sistema || null,
    nro_chip: mascota.nro_chip || null,
    foto_url: mascota.foto_url || null,
    enfermedad: mascota.enfermedad || null,
    alergias: extras.alergias ?? mascota.alergias ?? null,
    medicacion: mascota.medicacion || null,
    datos_adicionales: mascota.datos_adicionales || null,
    clinica_cabecera_id: mascota.clinica_cabecera_id || null,
    clinica_cabecera: extras.clinica_cabecera ?? mascota.clinicas ?? null,
    clinica_ref_nombre: mascota.clinica_ref_nombre || null,
    clinica_ref_direccion: mascota.clinica_ref_direccion || null,
    clinica_ref_telefono: mascota.clinica_ref_telefono || null,
    fecha_nacimiento: fechaNacimiento,
    peso,
    edad: calcEdad(fechaNacimiento),
    vacunas: extras.vacunas ?? [],
    desparasitaciones: extras.desparasitaciones ?? [],
    archivos: extras.archivos ?? [],
    recordatorios: extras.recordatorios ?? [],
    consultas: extras.consultas ?? [],
    proximaCita: extras.proximaCita ?? null,
    tratamientos: extras.tratamientos ?? [],
    tieneVinculoClinico: Boolean(extras.tieneVinculoClinico),
    pacienteIds: extras.pacienteIds ?? [],
    /** Vínculos clínica_pacientes (para resolver esquema vacunatorio). */
    pacientesVinculados: extras.pacientesVinculados ?? [],
    /** Paciente clínico preferido para adjuntos (carnet, etc.). */
    pacienteArchivo: extras.pacienteArchivo ?? null,
    perdida: Boolean(mascota.perdida),
    perdida_desde: mascota.perdida_desde || null,
    fallecido: Boolean(mascota.fallecido),
    fallecido_desde: mascota.fallecido_desde || null,
  };
}

const PERFIL_SELECT_FULL =
  "id, tutor_id, nombre_mascota, especie, raza, color, sexo, castrado, temperamento, nro_sistema, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, alergias, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, perdida, perdida_desde, fallecido, fallecido_desde, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)";

const PERFIL_SELECT_SIN_NRO =
  "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, alergias, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, perdida, perdida_desde, fallecido, fallecido_desde, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)";

const PERFIL_SELECT_SIN_COLOR =
  "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_sistema, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, alergias, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, perdida, perdida_desde, fallecido, fallecido_desde, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)";

const PERFIL_SELECT_SIN_ALERGIAS =
  "id, tutor_id, nombre_mascota, especie, raza, color, sexo, castrado, temperamento, nro_sistema, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, perdida, perdida_desde, fallecido, fallecido_desde, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)";

export async function marcarMascotaPerdida(chapitaId, perdida) {
  if (!chapitaId) throw new Error("Falta la mascota.");
  const payload = perdida
    ? { perdida: true, perdida_desde: new Date().toISOString() }
    : { perdida: false, perdida_desde: null };

  const { data, error } = await supabase
    .from("mascotas")
    .update(payload)
    .eq("id", chapitaId)
    .select("id, perdida, perdida_desde")
    .single();

  if (error) {
    if (/perdida|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "Falta el esquema de mascota perdida. Ejecutá supabase/chapitas/45_mascota_perdida.sql en Supabase.",
      );
    }
    throw missing(error) || new Error(error.message);
  }
  return data;
}

/**
 * @param {string} chapitaId
 * @param {{ secondary?: boolean }} [opts]
 *   secondary=false → solo datos de cabecera + vacunas/desparas (primer paint rápido).
 *   Completar con enriquecerPerfilClinicoMascota().
 */
export async function cargarPerfilClinicoMascota(chapitaId, { secondary = true } = {}) {
  let { data: mascota, error } = await supabase
    .from("mascotas")
    .select(PERFIL_SELECT_FULL)
    .eq("id", chapitaId)
    .maybeSingle();

  if (error && /\balergias\b/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(PERFIL_SELECT_SIN_ALERGIAS)
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) mascota = { ...mascota, alergias: null };
  }

  if (error && /\bcolor\b/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(PERFIL_SELECT_SIN_COLOR)
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) mascota = { ...mascota, color: null };
  }

  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(PERFIL_SELECT_SIN_NRO)
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) mascota = { ...mascota, nro_sistema: null };
  }

  if (error && /fallecido/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(
        "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, perdida, perdida_desde, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)",
      )
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) {
      mascota = { ...mascota, fallecido: false, fallecido_desde: null };
    }
  }

  if (error && /perdida/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(
        "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)",
      )
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) {
      mascota = {
        ...mascota,
        perdida: false,
        perdida_desde: null,
        fallecido: false,
        fallecido_desde: null,
      };
    }
  }

  if (error && /enfermedad|medicacion|datos_adicionales/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(
        "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)",
      )
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) {
      mascota = {
        ...mascota,
        enfermedad: null,
        medicacion: null,
        datos_adicionales: null,
      };
    }
  }

  if (error && /clinica_ref_/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(
        "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinicas:clinica_cabecera_id(id, nombre, ciudad, direccion, telefono)",
      )
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) {
      mascota = {
        ...mascota,
        clinica_ref_nombre: null,
        clinica_ref_direccion: null,
        clinica_ref_telefono: null,
      };
    }
  }

  if (error && /temperamento/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(
        "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales, clinica_cabecera_id, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono, clinicas:clinica_cabecera_id(id, nombre, ciudad)",
      )
      .eq("id", chapitaId)
      .maybeSingle());
    if (!error && mascota) mascota = { ...mascota, temperamento: null };
  }

  if (error && /clinica_cabecera|clinicas:/i.test(error.message || "")) {
    ({ data: mascota, error } = await supabase
      .from("mascotas")
      .select(
        "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales, clinica_ref_nombre, clinica_ref_direccion, clinica_ref_telefono",
      )
      .eq("id", chapitaId)
      .maybeSingle());
    if (error && /clinica_ref_/i.test(error.message || "")) {
      ({ data: mascota, error } = await supabase
        .from("mascotas")
        .select(
          "id, tutor_id, nombre_mascota, especie, raza, sexo, castrado, temperamento, nro_chip, foto_url, fecha_nacimiento, peso, enfermedad, medicacion, datos_adicionales",
        )
        .eq("id", chapitaId)
        .maybeSingle());
      if (!error && mascota) {
        mascota = {
          ...mascota,
          clinica_ref_nombre: null,
          clinica_ref_direccion: null,
          clinica_ref_telefono: null,
        };
      }
    }
    if (!error && mascota) {
      mascota = { ...mascota, clinica_cabecera_id: null, clinicas: null };
    }
  }

  if (error) throw missing(error) || new Error(error.message);
  if (!mascota) {
    return null;
  }

  const pacientes =
    (await run(
      supabase
        .from("clinica_pacientes")
        .select("id, clinica_id, cliente_id, fecha_nacimiento, peso, nombre, alergias, activo")
        .or(`mascota_chapita_id.eq.${chapitaId},chapita_codigo.eq.${chapitaId}`),
    )) ?? [];

  const pacienteIds = pacientes.map((p) => p.id);
  const fechaNacimiento =
    mascota.fecha_nacimiento || pacientes.find((p) => p.fecha_nacimiento)?.fecha_nacimiento || null;
  const peso =
    mascota.peso ?? pacientes.find((p) => p.peso != null)?.peso ?? null;
  const alergias =
    mascota.alergias ||
    pacientes.find((p) => String(p.alergias || "").trim())?.alergias ||
    null;
  const pacienteArchivo = (() => {
    if (!pacientes.length) return null;
    const pool = pacientes.filter((p) => p.activo !== false);
    const candidatos = pool.length ? pool : pacientes;
    const cabecera = mascota.clinica_cabecera_id
      ? candidatos.find((p) => String(p.clinica_id) === String(mascota.clinica_cabecera_id))
      : null;
    const row = cabecera || candidatos[0];
    if (!row?.id || !row?.clinica_id) return null;
    return { paciente_id: row.id, clinica_id: row.clinica_id };
  })();

  const tutorVacunasPromise = (async () => {
    if (!mascota.tutor_id) return [];
    let query = supabase
      .from("tutor_vacunas")
      .select(
        "id, tutor_id, nombre, fecha, proxima_fecha, lote, notas, imagen_url, imagen_modificado_en, imagen_modificado_por, mascota_id, paciente_id",
      )
      .eq("tutor_id", mascota.tutor_id)
      .order("fecha", { ascending: false });
    if (pacienteIds.length) {
      query = query.or(
        `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
      );
    } else {
      query = query.eq("mascota_id", chapitaId);
    }
    let { data, error } = await query;
    if (error && /imagen_modificado_en|imagen_modificado_por/i.test(error.message || "")) {
      let mid = supabase
        .from("tutor_vacunas")
        .select(
          "id, tutor_id, nombre, fecha, proxima_fecha, lote, notas, imagen_url, mascota_id, paciente_id",
        )
        .eq("tutor_id", mascota.tutor_id)
        .order("fecha", { ascending: false });
      if (pacienteIds.length) {
        mid = mid.or(
          `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
        );
      } else {
        mid = mid.eq("mascota_id", chapitaId);
      }
      ({ data, error } = await mid);
    }
    if (error && /imagen_url|schema cache|does not exist/i.test(error.message || "")) {
      let legacy = supabase
        .from("tutor_vacunas")
        .select("id, tutor_id, nombre, fecha, proxima_fecha, lote, notas, mascota_id, paciente_id")
        .eq("tutor_id", mascota.tutor_id)
        .order("fecha", { ascending: false });
      if (pacienteIds.length) {
        legacy = legacy.or(
          `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
        );
      } else {
        legacy = legacy.eq("mascota_id", chapitaId);
      }
      ({ data, error } = await legacy);
    }
    if (error) {
      if (/tutor_vacunas|schema cache|does not exist/i.test(error.message)) return [];
      throw missing(error) || new Error(error.message);
    }
    return (data ?? []).map((v) => ({ ...v, origen: "tutor" }));
  })();

  const tutorDesparasitacionesPromise = secondary
    ? (async () => {
        if (!mascota.tutor_id) return [];
        if (tableMissing("tutor_desparasitaciones")) return [];
        let query = supabase
          .from("tutor_desparasitaciones")
          .select("id, producto, fecha, proxima_fecha, notas, mascota_id, paciente_id")
          .eq("tutor_id", mascota.tutor_id)
          .order("fecha", { ascending: false });
        if (pacienteIds.length) {
          query = query.or(
            `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
          );
        } else {
          query = query.eq("mascota_id", chapitaId);
        }
        const { data, error } = await query;
        if (error) {
          if (isMissingTableError(error, "tutor_desparasitaciones")) {
            markTableMissing("tutor_desparasitaciones");
            return [];
          }
          throw missing(error) || new Error(error.message);
        }
        return (data ?? []).map((d) => ({ ...d, origen: "tutor" }));
      })()
    : Promise.resolve([]);

  const tutorTratamientosPromise = secondary
    ? (async () => {
        if (!mascota.tutor_id) return [];
        let query = supabase
          .from("tutor_tratamientos")
          .select(
            "id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo, mascota_id, paciente_id",
          )
          .eq("tutor_id", mascota.tutor_id)
          .eq("activo", true)
          .order("fecha_inicio", { ascending: false });
        if (pacienteIds.length) {
          query = query.or(
            `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
          );
        } else {
          query = query.eq("mascota_id", chapitaId);
        }
        const { data, error } = await query;
        if (error) {
          if (/tutor_tratamientos|schema cache|does not exist|horarios/i.test(error.message)) {
            if (/horarios/i.test(error.message || "")) {
              let q2 = supabase
                .from("tutor_tratamientos")
                .select(
                  "id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, activo, mascota_id, paciente_id",
                )
                .eq("tutor_id", mascota.tutor_id)
                .eq("activo", true)
                .order("fecha_inicio", { ascending: false });
              if (pacienteIds.length) {
                q2 = q2.or(
                  `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
                );
              } else {
                q2 = q2.eq("mascota_id", chapitaId);
              }
              const retry = await q2;
              if (!retry.error) {
                return (retry.data ?? []).map((t) => ({
                  ...t,
                  horarios: [],
                  origen: "tutor",
                }));
              }
            }
            if (/tutor_tratamientos|schema cache|does not exist/i.test(error.message)) {
              return [];
            }
          }
          throw missing(error) || new Error(error.message);
        }
        return (data ?? []).map((t) => ({ ...t, origen: "tutor" }));
      })()
    : Promise.resolve([]);

  const tutorRecordatoriosPromise = secondary
    ? (async () => {
        if (!mascota.tutor_id) return [];
        let query = supabase
          .from("tutor_recordatorios")
          .select(
            "id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, mascota_id, paciente_id",
          )
          .eq("tutor_id", mascota.tutor_id)
          .eq("activo", true)
          .order("fecha_proxima", { ascending: true });
        if (pacienteIds.length) {
          query = query.or(
            `mascota_id.eq.${chapitaId},paciente_id.in.(${pacienteIds.join(",")})`,
          );
        } else {
          query = query.eq("mascota_id", chapitaId);
        }
        const { data, error } = await query;
        if (error) {
          if (/tutor_recordatorios|schema cache|does not exist/i.test(error.message)) {
            return [];
          }
          throw missing(error) || new Error(error.message);
        }
        return (data ?? []).map((r) => ({ ...r, origen: "tutor" }));
      })()
    : Promise.resolve([]);

  function filtrarTratamientosActivos(rows) {
    const hoy = new Date().toISOString().slice(0, 10);
    return (rows ?? []).filter((t) => {
      if (t.activo === false) return false;
      if (t.de_por_vida) return true;
      if (!t.fecha_fin) return true;
      return t.fecha_fin >= hoy;
    });
  }

  if (!pacienteIds.length) {
    const [tutorVacunas, tutorDesparasitaciones, tutorTratamientos, tutorRecordatorios] =
      await Promise.all([
        tutorVacunasPromise,
        tutorDesparasitacionesPromise,
        tutorTratamientosPromise,
        tutorRecordatoriosPromise,
      ]);
    return basePerfil(mascota, {
      fecha_nacimiento: fechaNacimiento,
      peso,
      alergias,
      vacunas: tutorVacunas,
      desparasitaciones: tutorDesparasitaciones,
      archivos: [],
      recordatorios: tutorRecordatorios,
      tratamientos: filtrarTratamientosActivos(tutorTratamientos),
      tieneVinculoClinico: false,
      pacienteArchivo: null,
      pacienteIds: [],
      pacientesVinculados: [],
      _fichaParcial: !secondary,
    });
  }

  const nowISO = new Date().toISOString();
  const clinicaVacunasPromise = (async () => {
    let { data, error } = await supabase
      .from("clinica_vacunas")
      .select(
        "id, nombre, fecha, proxima_fecha, notas, imagen_url, imagen_modificado_en, imagen_modificado_por",
      )
      .in("paciente_id", pacienteIds)
      .order("fecha", { ascending: false });
    if (error && /imagen_modificado_en|imagen_modificado_por/i.test(error.message || "")) {
      ({ data, error } = await supabase
        .from("clinica_vacunas")
        .select("id, nombre, fecha, proxima_fecha, notas, imagen_url")
        .in("paciente_id", pacienteIds)
        .order("fecha", { ascending: false }));
    }
    if (error && /imagen_url|schema cache|does not exist/i.test(error.message || "")) {
      ({ data, error } = await supabase
        .from("clinica_vacunas")
        .select("id, nombre, fecha, proxima_fecha, notas")
        .in("paciente_id", pacienteIds)
        .order("fecha", { ascending: false }));
    }
    if (error) throw missing(error) || new Error(error.message);
    return data ?? [];
  })();

  const clinicaDesparasPromise = run(
    supabase
      .from("clinica_desparasitaciones")
      .select("id, producto, tipo, fecha, proxima_fecha, notas")
      .in("paciente_id", pacienteIds)
      .order("fecha", { ascending: false }),
  );

  // Primero vacunas/desparas (pestaña por defecto). El resto puede ir en 2º round.
  const [vacunas, desparasitaciones, tutorVacunas, tutorDesparasitaciones] =
    await Promise.all([
      clinicaVacunasPromise,
      clinicaDesparasPromise,
      tutorVacunasPromise,
      tutorDesparasitacionesPromise,
    ]);

  const vacunasMerged = [
    ...(vacunas ?? []).map((v) => ({ ...v, origen: "clinica" })),
    ...(tutorVacunas ?? []),
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const desparasitacionesMerged = [
    ...(desparasitaciones ?? []).map((d) => ({ ...d, origen: "clinica" })),
    ...(tutorDesparasitaciones ?? []),
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  if (!secondary) {
    return basePerfil(mascota, {
      fecha_nacimiento: fechaNacimiento,
      peso,
      alergias,
      vacunas: vacunasMerged,
      desparasitaciones: desparasitacionesMerged,
      archivos: [],
      recordatorios: [],
      consultas: [],
      proximaCita: null,
      tratamientos: [],
      tieneVinculoClinico: true,
      pacienteIds,
      pacientesVinculados: (pacientes || []).map((p) => ({
        id: p.id,
        clinica_id: p.clinica_id,
      })),
      pacienteArchivo,
      _fichaParcial: true,
    });
  }

  // Consultas HC se cargan aparte (listarConsultasPerfilMascota) para no bloquear el primer paint.
  const [archivos, recordatoriosClinica, citas, tratamientos, tutorTratamientos, tutorRecordatorios] =
    await Promise.all([
      (async () => {
        let { data, error } = await supabase
          .from("clinica_archivos")
          .select("id, consulta_id, nombre, tipo, url, creado_en, creado_por")
          .in("paciente_id", pacienteIds)
          .order("creado_en", { ascending: false });
        if (error && /creado_por/i.test(error.message || "")) {
          ({ data, error } = await supabase
            .from("clinica_archivos")
            .select("id, consulta_id, nombre, tipo, url, creado_en")
            .in("paciente_id", pacienteIds)
            .order("creado_en", { ascending: false }));
        }
        if (error) throw missing(error) || new Error(error.message);
        return data ?? [];
      })(),
      run(
        supabase
          .from("clinica_recordatorios")
          .select("id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo")
          .in("paciente_id", pacienteIds)
          .eq("activo", true)
          .order("fecha_proxima", { ascending: true }),
      ),
      run(
        supabase
          .from("clinica_citas")
          .select(
            "id, inicio, fin, estado, motivo, clinicas(nombre, ciudad), clinica_veterinarios(nombre)",
          )
          .in("paciente_id", pacienteIds)
          .in("estado", ["pendiente", "confirmada", "en_espera", "en_atencion", "lista_espera"])
          .gte("inicio", nowISO)
          .order("inicio", { ascending: true })
          .limit(1),
      ),
      run(
        supabase
          .from("clinica_tratamientos")
          .select(
            "id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo, clinica_id, clinicas(nombre)",
          )
          .in("paciente_id", pacienteIds)
          .eq("activo", true)
          .order("fecha_inicio", { ascending: false }),
      ),
      tutorTratamientosPromise,
      tutorRecordatoriosPromise,
    ]);

  const tratamientosMerged = filtrarTratamientosActivos([
    ...(tratamientos ?? []).map((t) => ({
      ...t,
      origen: "clinica",
      clinica_nombre: t.clinicas?.nombre || null,
    })),
    ...(tutorTratamientos ?? []),
  ]).sort((a, b) => new Date(b.fecha_inicio) - new Date(a.fecha_inicio));

  const recordatoriosMerged = [
    ...(recordatoriosClinica ?? []).map((r) => ({ ...r, origen: "clinica" })),
    ...(tutorRecordatorios ?? []),
  ].sort((a, b) =>
    String(a.fecha_proxima || "9999-12-31").localeCompare(
      String(b.fecha_proxima || "9999-12-31"),
    ),
  );

  return basePerfil(mascota, {
    fecha_nacimiento: fechaNacimiento,
    peso,
    alergias,
    vacunas: vacunasMerged,
    desparasitaciones: desparasitacionesMerged,
    archivos: archivos ?? [],
    recordatorios: recordatoriosMerged,
    consultas: [],
    proximaCita: citas?.[0] || null,
    tratamientos: tratamientosMerged,
    tieneVinculoClinico: true,
    pacienteIds,
    pacientesVinculados: (pacientes || []).map((p) => ({
      id: p.id,
      clinica_id: p.clinica_id,
    })),
    pacienteArchivo,
    _fichaParcial: false,
  });
}

/** Completa tratamientos / recordatorios / archivos / cita tras un load rápido. */
export async function enriquecerPerfilClinicoMascota(chapitaId) {
  return cargarPerfilClinicoMascota(chapitaId, { secondary: true });
}
