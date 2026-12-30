import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  adjuntarArchivoACita,
  desactivarPacienteCompartidoEnClinica,
  endOfDayISO,
  esCitaPasada,
  esCitaProximaTutor,
  esNotificacionCitaVencida,
  etiquetaEstado,
  etiquetaEstadoCitaTutor,
  listarCitasRango,
  listarVeterinarios,
  startOfDayISO,
} from "@/lib/chapitas/clinicaOps";
import { propagarContactoTutorAMascotas } from "@/lib/chapitas/tutores";
import {
  generarSlotsDeHorario,
  generarSlotsDisponibles,
  horariosDeVeterinario,
  slotsVeterinarioEnClinica,
} from "@/lib/chapitas/agendaSlots";
import { validarDisponibilidadVeterinario } from "@/lib/chapitas/agendaDisponibilidad";
import {
  filtrarVeterinariosPorServicio,
  listarHorarios,
  listarServiciosActivos,
  validarVeterinarioOfreceServicio,
} from "@/lib/chapitas/clinicas";
import { dispatchPushNotification } from "@/lib/chapitas/dispatchPush";
import { desactivarRecordatoriosVencidos } from "@/lib/chapitas/desactivarRecordatoriosVencidos";
import { componerDireccion } from "@/lib/chapitas/tutorPerfilPrefs";
import { proximaFechaDesparasitacion } from "@/lib/chapitas/desparasitaciones";
import { proximaFechaDesdeAplicacion } from "@/lib/chapitas/vacunas";
import { formatDate, formatDateTime } from "@/lib/dateFormat";
import { parseEspecialidades } from "@/lib/chapitas/especialidadesVet";

const TUTOR_SELECT =
  "id, nombre_completo, email, telefono, telefono_secundario, direccion, dni, clinica_preferida_id, calle, numeracion, tipo_vivienda, piso_depto, localidad, provincia, maps_url, notif_push_mobile, recordatorio_anticipacion, recordatorio_canales";

const TUTOR_SELECT_LEGACY =
  "id, nombre_completo, email, telefono, telefono_secundario, direccion, clinica_preferida_id";

export {
  generarSlotsDeHorario,
  generarSlotsDisponibles,
  horariosDeVeterinario,
  horariosAperturaClinica,
  horariosPropiosVeterinario,
  slotsVeterinarioEnClinica,
} from "@/lib/chapitas/agendaSlots";

function missing(error, label = "portal tutor") {
  if (/tutores|clinica_|mascotas|schema cache|does not exist/i.test(error?.message || "")) {
    return new Error(
      `Falta esquema (${label}). Ejecutá supabase/chapitas/13_tutor_portal.sql en Supabase.`,
    );
  }
  return null;
}

async function run(query, label) {
  const { data, error } = await query;
  if (error) throw missing(error, label) || new Error(error.message);
  return data;
}

export function calcEdad(fechaNacimiento) {
  if (!fechaNacimiento) return null;
  const born = new Date(`${fechaNacimiento}T12:00:00`);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  let months = now.getMonth() - born.getMonth();
  if (now.getDate() < born.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years <= 0) return months <= 0 ? "<1m" : `${months}m`;
  if (months === 0) return `${years}a`;
  return `${years}a ${months}m`;
}

export { etiquetaEstado, etiquetaEstadoCitaTutor, esCitaPasada, esCitaProximaTutor };

/* ---------- Perfil ---------- */
export async function obtenerTutor(id) {
  const { data, error } = await supabase
    .from("tutores")
    .select(TUTOR_SELECT)
    .eq("id", id)
    .single();
  if (!error) return data;
  if (
    /calle|maps_url|recordatorio_|notif_push|dni|schema cache|does not exist/i.test(
      error.message || "",
    )
  ) {
    return run(
      supabase.from("tutores").select(TUTOR_SELECT_LEGACY).eq("id", id).single(),
      "tutores",
    );
  }
  throw missing(error, "tutores") || new Error(error.message);
}

export async function actualizarTutor(id, payload) {
  const direccion = payload.direccion?.trim() || componerDireccion(payload) || null;
  const full = {
    nombre_completo: payload.nombre_completo.trim(),
    telefono: payload.telefono.trim(),
    telefono_secundario: payload.telefono_secundario?.trim() || null,
    direccion,
    clinica_preferida_id: payload.clinica_preferida_id || null,
    calle: payload.calle?.trim() || null,
    numeracion: payload.numeracion?.trim() || null,
    tipo_vivienda: payload.tipo_vivienda || null,
    piso_depto: payload.piso_depto?.trim() || null,
    localidad: payload.localidad?.trim() || null,
    provincia: payload.provincia?.trim() || null,
    maps_url: payload.maps_url?.trim() || null,
    notif_push_mobile: Boolean(payload.notif_push_mobile),
    recordatorio_anticipacion: Array.isArray(payload.recordatorio_anticipacion)
      ? payload.recordatorio_anticipacion
      : [],
    recordatorio_canales: Array.isArray(payload.recordatorio_canales)
      ? payload.recordatorio_canales
      : ["app"],
  };
  if (Object.prototype.hasOwnProperty.call(payload, "dni")) {
    full.dni = payload.dni?.trim() || null;
  }

  let { data, error } = await supabase
    .from("tutores")
    .update(full)
    .eq("id", id)
    .select(TUTOR_SELECT)
    .single();

  if (error && /dni|schema cache|does not exist/i.test(error.message || "")) {
    delete full.dni;
    ({ data, error } = await supabase
      .from("tutores")
      .update(full)
      .eq("id", id)
      .select(TUTOR_SELECT_LEGACY)
      .single());
  }

  if (!error && data) {
    // El perfil Aguará es la fuente: reflejarlo en las fichas de cliente de las clínicas.
    const syncPayload = {
      nombre_completo: data.nombre_completo,
      telefono: data.telefono,
      telefono_secundario: data.telefono_secundario,
      direccion: data.direccion,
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
    // QR público lee contacto denormalizado en mascotas.
    await propagarContactoTutorAMascotas(id, data);
    return data;
  }

  if (/calle|maps_url|recordatorio_|notif_push|schema cache|does not exist/i.test(error.message || "")) {
    throw new Error(
      "Falta esquema de perfil ampliado. Ejecutá supabase/chapitas/36_tutor_perfil_ubicacion_notif.sql.",
    );
  }
  throw missing(error, "tutores") || new Error(error.message);
}

function soloClinicasAprobadas(rows) {
  return (rows || []).filter((c) => {
    const estado = String(c.estado_registro || "aprobada").toLowerCase();
    return estado === "aprobada";
  });
}

function withClinicaTutorUbicacion(rows) {
  return (rows || []).map((c) => ({
    ...c,
    sin_local_comercial: Boolean(c.sin_local_comercial),
    zonas_cobertura: Array.isArray(c.zonas_cobertura)
      ? c.zonas_cobertura.map((z) => String(z || "").trim()).filter(Boolean)
      : [],
  }));
}

export async function listarClinicas() {
  const withDomicilio = await supabase
    .from("clinicas")
    .select(
      "id, nombre, ciudad, provincia, direccion, telefono, maps_url, permite_citas_tutor, logo_url, estado_registro, sin_local_comercial, zonas_cobertura",
    )
    .order("nombre");
  if (!withDomicilio.error) {
    return withClinicaTutorUbicacion(soloClinicasAprobadas(withDomicilio.data));
  }

  const withEstado = await supabase
    .from("clinicas")
    .select(
      "id, nombre, ciudad, provincia, direccion, telefono, maps_url, permite_citas_tutor, logo_url, estado_registro",
    )
    .order("nombre");
  if (!withEstado.error) {
    return withClinicaTutorUbicacion(soloClinicasAprobadas(withEstado.data));
  }

  if (!/estado_registro|schema cache|does not exist/i.test(withEstado.error.message || "")) {
    // otro error: seguir con fallbacks
  }

  const withProv = await supabase
    .from("clinicas")
    .select(
      "id, nombre, ciudad, provincia, direccion, telefono, maps_url, permite_citas_tutor, logo_url",
    )
    .order("nombre");
  if (!withProv.error) return withClinicaTutorUbicacion(withProv.data ?? []);

  const withMaps = await supabase
    .from("clinicas")
    .select("id, nombre, ciudad, direccion, telefono, maps_url, permite_citas_tutor, logo_url")
    .order("nombre");
  if (!withMaps.error) {
    return withClinicaTutorUbicacion(
      (withMaps.data ?? []).map((c) => ({ ...c, provincia: null })),
    );
  }

  const withLogo = await supabase
    .from("clinicas")
    .select("id, nombre, ciudad, direccion, telefono, permite_citas_tutor, logo_url")
    .order("nombre");
  if (!withLogo.error) {
    return withClinicaTutorUbicacion(
      (withLogo.data ?? []).map((c) => ({ ...c, maps_url: null, provincia: null })),
    );
  }

  const withFlag = await supabase
    .from("clinicas")
    .select("id, nombre, ciudad, direccion, telefono, permite_citas_tutor")
    .order("nombre");
  if (!withFlag.error) {
    return withClinicaTutorUbicacion(
      (withFlag.data ?? []).map((c) => ({
        ...c,
        logo_url: null,
        maps_url: null,
        provincia: null,
      })),
    );
  }

  // Compat: si aún no corrieron 13_tutor_portal.sql
  return withClinicaTutorUbicacion(
    (
      (await run(
        supabase
          .from("clinicas")
          .select("id, nombre, ciudad, direccion, telefono")
          .order("nombre"),
        "clinicas",
      )) ?? []
    ).map((c) => ({
      ...c,
      permite_citas_tutor: true,
      logo_url: null,
      maps_url: null,
      provincia: null,
    })),
  );
}

export async function listarClinicasParaTurnos() {
  const all = await listarClinicas();
  return all.filter((c) => c.permite_citas_tutor !== false);
}

/**
 * Oferta activa por clínica (nombres de `clinica_servicios` con activo).
 * Misma API que usaba el filtro de “especialidades” del tutor.
 * @param {string[]} [clinicaIds]
 * @returns {Promise<Map<string, string[]>>}
 */
export async function listarEspecialidadesPorClinica(clinicaIds) {
  const ids = (clinicaIds || []).filter(Boolean);
  if (!ids.length) return new Map();

  let { data, error } = await supabase
    .from("clinica_servicios")
    .select("clinica_id, nombre, activo, codigo")
    .in("clinica_id", ids);

  if (error && /codigo|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("clinica_servicios")
      .select("clinica_id, nombre, activo")
      .in("clinica_id", ids));
  }

  if (error) {
    if (/clinica_servicios|schema cache|does not exist/i.test(error.message || "")) {
      return listarEspecialidadesPorClinicaDesdeColumnaLegacy(ids);
    }
    throw new Error(error.message || "No se pudieron cargar los servicios de las clínicas.");
  }

  /** @type {Map<string, Set<string>>} */
  const sets = new Map();
  for (const row of data || []) {
    if (row.activo === false) continue;
    const nombre = String(row.nombre || "").trim();
    if (!nombre) continue;
    if (!sets.has(row.clinica_id)) sets.set(row.clinica_id, new Set());
    sets.get(row.clinica_id).add(nombre);
    if (String(row.codigo || "").toLowerCase() === "domicilio") {
      sets.get(row.clinica_id).add("Atención a domicilio");
    }
  }

  /** @type {Map<string, string[]>} */
  const out = new Map();
  for (const [clinicaId, set] of sets) {
    out.set(
      clinicaId,
      [...set].sort((a, b) => a.localeCompare(b, "es")),
    );
  }
  return out;
}

/** Fallback: columna legacy `clinicas.especialidades` o especialidades de vets. */
async function listarEspecialidadesPorClinicaDesdeColumnaLegacy(ids) {
  const { data, error } = await supabase
    .from("clinicas")
    .select("id, especialidades")
    .in("id", ids);

  if (error) {
    if (/especialidades|schema cache|does not exist/i.test(error.message || "")) {
      return listarEspecialidadesPorClinicaDesdeVets(ids);
    }
    throw new Error(error.message || "No se pudieron cargar especialidades.");
  }

  /** @type {Map<string, string[]>} */
  const out = new Map();
  for (const row of data || []) {
    const partes = parseEspecialidades(row.especialidades);
    if (!partes.length) continue;
    out.set(
      row.id,
      [...partes].sort((a, b) => a.localeCompare(b, "es")),
    );
  }
  return out;
}

async function listarEspecialidadesPorClinicaDesdeVets(ids) {
  const { data, error } = await supabase
    .from("clinica_veterinarios")
    .select("clinica_id, especialidad, activo")
    .in("clinica_id", ids);

  if (error) {
    if (/schema cache|does not exist/i.test(error.message || "")) return new Map();
    throw new Error(error.message || "No se pudieron cargar especialidades.");
  }

  /** @type {Map<string, Set<string>>} */
  const sets = new Map();
  for (const row of data || []) {
    if (row.activo === false) continue;
    const partes = parseEspecialidades(row.especialidad);
    if (!partes.length) continue;
    if (!sets.has(row.clinica_id)) sets.set(row.clinica_id, new Set());
    for (const esp of partes) sets.get(row.clinica_id).add(esp);
  }

  /** @type {Map<string, string[]>} */
  const out = new Map();
  for (const [id, set] of sets) {
    out.set(id, [...set].sort((a, b) => a.localeCompare(b, "es")));
  }
  return out;
}

/**
 * Especialidades cargadas en veterinarios activos, por clínica.
 * @param {string[]} [clinicaIds]
 * @returns {Promise<Map<string, string[]>>}
 */
export async function listarEspecialidadesVetPorClinica(clinicaIds) {
  const ids = (clinicaIds || []).filter(Boolean);
  if (!ids.length) return new Map();
  return listarEspecialidadesPorClinicaDesdeVets(ids);
}

/** Valor especial del select de veterinario en el portal tutor. */
export const VET_SEGUN_DISPONIBILIDAD = "__segun_disponibilidad__";

export async function listarVeterinariosParaTurnos(clinicaId) {
  const vets = await listarVeterinarios(clinicaId);
  return vets.filter((v) => v.activo !== false);
}

export async function listarHorariosYOcupacion(
  clinicaId,
  fechaISO,
  veterinarioId,
  { citaIdExcluir } = {},
) {
  const day = new Date(`${fechaISO}T12:00:00`);
  const [horariosAll, citasAll] = await Promise.all([
    listarHorarios(clinicaId),
    listarCitasRango(clinicaId, startOfDayISO(day), endOfDayISO(day)),
  ]);
  const horarios = veterinarioId
    ? horariosDeVeterinario(horariosAll, veterinarioId)
    : horariosAll.filter((h) => !h.veterinario_id);
  // Solo bloquean el slot las citas del mismo veterinario (u otras sin vet asignado)
  const citas = (veterinarioId
    ? citasAll.filter((c) => !c.veterinario_id || c.veterinario_id === veterinarioId)
    : citasAll
  ).filter((c) => !(citaIdExcluir && c.id === citaIdExcluir));
  const slotsDia = veterinarioId
    ? slotsVeterinarioEnClinica(horariosAll, fechaISO, veterinarioId)
    : generarSlotsDeHorario(horarios, fechaISO);
  const ocupados = new Set(
    (citas || [])
      .filter((c) => c.inicio && !["cancelada", "no_asistio"].includes(c.estado))
      .map((c) => {
        const d = new Date(c.inicio);
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      }),
  );
  const slots = slotsDia.filter((s) => !ocupados.has(s));
  return {
    horarios,
    citas,
    slotsDia,
    slots,
    sinHorarios: !horarios.length,
    sinAtencionEseDia: Boolean(horarios.length) && slotsDia.length === 0,
    sinLibres: Boolean(slotsDia.length) && slots.length === 0,
  };
}

/**
 * Une los horarios libres de todos los veterinarios activos de la clínica.
 * `porHora[HH:MM]` = ids de vets disponibles en ese slot.
 * Si `servicioId` está definido, solo incluye vets que ofrecen ese servicio
 * (o sin servicios configurados, para no romper clínicas sin mapa vet↔servicio).
 */
export async function listarSlotsSegunDisponibilidad(
  clinicaId,
  fechaISO,
  { citaIdExcluir, servicioId } = {},
) {
  let vets = await listarVeterinariosParaTurnos(clinicaId);
  if (servicioId) {
    const servicios = await listarServiciosActivos(clinicaId).catch(() => []);
    const servicio =
      (servicios || []).find((s) => String(s.id) === String(servicioId)) || {
        id: servicioId,
      };
    vets = await filtrarVeterinariosPorServicio(vets, servicio);
  }
  const porHora = {};
  let algunoConAgenda = false;
  await Promise.all(
    vets.map(async (vet) => {
      const data = await listarHorariosYOcupacion(clinicaId, fechaISO, vet.id, {
        citaIdExcluir,
      });
      if (data.horarios?.length) algunoConAgenda = true;
      for (const slot of data.slots) {
        if (!porHora[slot]) porHora[slot] = [];
        porHora[slot].push(vet.id);
      }
    }),
  );
  const slots = Object.keys(porHora).sort();
  return { slots, porHora, vets, algunoConAgenda };
}

/**
 * Lista veterinarios realmente libres en fecha/hora y compatibles con el servicio.
 */
export async function listarCandidatosSegunDisponibilidad({
  clinicaId,
  fecha,
  hora,
  servicioId = null,
  citaIdExcluir = null,
}) {
  if (!clinicaId || !fecha || !hora) {
    throw new Error("Elegí fecha y horario disponible.");
  }

  const { porHora, vets } = await listarSlotsSegunDisponibilidad(clinicaId, fecha, {
    citaIdExcluir,
    servicioId: servicioId || null,
  });

  if (servicioId && !vets.length) {
    throw new Error(
      "Ningún veterinario de la clínica atiende ese tipo de consulta. Elegí otro servicio o un profesional específico.",
    );
  }

  const candidatos = porHora[hora] || [];
  if (!candidatos.length) {
    throw new Error(
      servicioId
        ? "Ese horario no está libre para ningún veterinario que atienda ese tipo de consulta."
        : "Ese horario no está disponible según la agenda de los veterinarios. Elegí otra fecha u horario.",
    );
  }

  const inicioLocal = `${fecha}T${hora}:00`;
  const validos = [];
  for (const vetId of candidatos) {
    try {
      await validarDisponibilidadVeterinario({
        clinicaId,
        veterinarioId: vetId,
        inicio: inicioLocal,
        citaIdExcluir,
        requerirVeterinario: true,
      });
      await validarVeterinarioOfreceServicio(vetId, servicioId);
      validos.push(vetId);
    } catch {
      // Probar el siguiente candidato
    }
  }

  if (!validos.length) {
    throw new Error(
      servicioId
        ? "No quedó ningún veterinario libre en ese horario para ese tipo de consulta."
        : "No quedó ningún veterinario libre en ese horario. Elegí otro turno.",
    );
  }

  return validos;
}

/**
 * Elige un vet libre. Si hay varios, la clínica debe decidir → null.
 * Si hay uno solo, lo asigna automáticamente.
 */
export async function elegirVeterinarioSegunDisponibilidad(opts) {
  const candidatos = await listarCandidatosSegunDisponibilidad(opts);
  return candidatos.length === 1 ? candidatos[0] : null;
}

const CLIENTE_ASEGURAR_SELECT =
  "id, clinica_id, nombre_completo, email, telefono, tutor_id, activo, creado_en";

function preferirClienteActivo(rows) {
  if (!rows?.length) return null;
  const ordered = [...rows].sort((a, b) =>
    String(a.creado_en || "").localeCompare(String(b.creado_en || "")),
  );
  return ordered.find((r) => r.activo !== false) || ordered[0];
}

/**
 * Un solo cliente local por tutor (o email) en la clínica.
 * Idempotente ante carreras (p. ej. reconciliar + sync de cabecera en paralelo).
 */
export async function asegurarClienteTutorEnClinica(tutor, clinicaId) {
  if (!tutor?.id || !clinicaId) {
    throw new Error("Faltan datos del tutor o de la clínica.");
  }

  const selectActivo = CLIENTE_ASEGURAR_SELECT;
  const selectLegacy = "id, clinica_id, nombre_completo, email, telefono, tutor_id, creado_en";

  async function buscarPorTutor() {
    let res = await supabase
      .from("clinica_clientes")
      .select(selectActivo)
      .eq("clinica_id", clinicaId)
      .eq("tutor_id", tutor.id)
      .order("creado_en", { ascending: true });
    if (res.error && /activo|schema cache|does not exist/i.test(res.error.message || "")) {
      res = await supabase
        .from("clinica_clientes")
        .select(selectLegacy)
        .eq("clinica_id", clinicaId)
        .eq("tutor_id", tutor.id)
        .order("creado_en", { ascending: true });
    }
    if (res.error) {
      throw missing(res.error, "clientes") || new Error(res.error.message);
    }
    return preferirClienteActivo(res.data || []);
  }

  async function buscarPorEmail() {
    const emailNorm = String(tutor.email || "")
      .trim()
      .toLowerCase();
    if (!emailNorm) return null;
    let res = await supabase
      .from("clinica_clientes")
      .select(selectActivo)
      .eq("clinica_id", clinicaId)
      .ilike("email", emailNorm)
      .order("creado_en", { ascending: true });
    if (res.error && /activo|schema cache|does not exist/i.test(res.error.message || "")) {
      res = await supabase
        .from("clinica_clientes")
        .select(selectLegacy)
        .eq("clinica_id", clinicaId)
        .ilike("email", emailNorm)
        .order("creado_en", { ascending: true });
    }
    if (res.error) {
      throw missing(res.error, "clientes") || new Error(res.error.message);
    }
    return preferirClienteActivo(res.data || []);
  }

  let found = await buscarPorTutor();
  if (!found) {
    found = await buscarPorEmail();
    if (found?.id && !found.tutor_id) {
      await supabase
        .from("clinica_clientes")
        .update({ tutor_id: tutor.id })
        .eq("id", found.id);
      found = { ...found, tutor_id: tutor.id };
    }
  }
  if (found) {
    if (found.activo === false) {
      const { data: reactivado, error: reactErr } = await supabase
        .from("clinica_clientes")
        .update({ activo: true })
        .eq("id", found.id)
        .select(selectActivo)
        .single();
      if (!reactErr && reactivado) return reactivado;
    }
    return found;
  }

  const insertRow = {
    clinica_id: clinicaId,
    tutor_id: tutor.id,
    nombre_completo: tutor.nombre_completo,
    email: tutor.email,
    telefono: tutor.telefono || "",
    telefono_secundario: tutor.telefono_secundario || null,
    direccion: tutor.direccion || null,
  };

  let { data, error } = await supabase
    .from("clinica_clientes")
    .insert(insertRow)
    .select(selectActivo)
    .single();
  if (error && /activo|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("clinica_clientes")
      .insert(insertRow)
      .select(selectLegacy)
      .single());
  }

  // Carrera: otro request insertó primero (unique o sin unique).
  if (error) {
    const raced = (await buscarPorTutor()) || (await buscarPorEmail());
    if (raced) return raced;
    throw missing(error, "clientes") || new Error(error.message);
  }
  return data;
}

async function buscarPacienteExistenteEnClinica({ clinicaId, clienteId, mascota }) {
  const chapitaId = String(mascota?.chapita_id || "").trim();
  const nroSistema = String(mascota?.nro_sistema || "").trim();
  const nombre = String(mascota?.nombre || "").trim();

  // Preferir .eq / .in (valores con guión tipo DIG-… rompen el filtro .or sin comillas).
  if (chapitaId) {
    const [byChapita, byCodigo] = await Promise.all([
      supabase
        .from("clinica_pacientes")
        .select("id, cliente_id, clinica_id, activo, creado_en")
        .eq("clinica_id", clinicaId)
        .eq("mascota_chapita_id", chapitaId)
        .order("creado_en", { ascending: true })
        .limit(5),
      supabase
        .from("clinica_pacientes")
        .select("id, cliente_id, clinica_id, activo, creado_en")
        .eq("clinica_id", clinicaId)
        .eq("chapita_codigo", chapitaId)
        .order("creado_en", { ascending: true })
        .limit(5),
    ]);
    if (byChapita.error) {
      throw missing(byChapita.error, "pacientes") || new Error(byChapita.error.message);
    }
    if (byCodigo.error) {
      throw missing(byCodigo.error, "pacientes") || new Error(byCodigo.error.message);
    }
    const merged = [...(byChapita.data || []), ...(byCodigo.data || [])];
    const seen = new Set();
    const unique = [];
    for (const row of merged) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      unique.push(row);
    }
    unique.sort((a, b) => String(a.creado_en || "").localeCompare(String(b.creado_en || "")));
    if (unique.length) return unique;
  }

  if (nroSistema) {
    const { data, error } = await supabase
      .from("clinica_pacientes")
      .select("id, cliente_id, clinica_id, activo, creado_en")
      .eq("clinica_id", clinicaId)
      .eq("nro_sistema", nroSistema)
      .order("creado_en", { ascending: true })
      .limit(5);
    if (error && !/nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
      throw missing(error, "pacientes") || new Error(error.message);
    }
    if (data?.length) return data;
  }

  if (nombre && clienteId) {
    const { data, error } = await supabase
      .from("clinica_pacientes")
      .select("id, cliente_id, clinica_id, activo, creado_en")
      .eq("clinica_id", clinicaId)
      .eq("cliente_id", clienteId)
      .eq("nombre", nombre)
      .order("creado_en", { ascending: true })
      .limit(5);
    if (error) {
      throw missing(error, "pacientes") || new Error(error.message);
    }
    if (data?.length) return data;
  }

  return [];
}

/**
 * Patch de clinica_pacientes a partir del shape usado en asegurarPacienteEnClinica
 * (nombre, especie, color, chip, peso, etc.).
 */
export function patchPacienteDesdeMascotaTutor(mascota) {
  if (!mascota) return {};
  const patch = {};
  if (mascota.nombre) patch.nombre = mascota.nombre;
  if (mascota.especie) patch.especie = mascota.especie;
  if (mascota.raza !== undefined) patch.raza = mascota.raza || null;
  if (mascota.color !== undefined) patch.color = mascota.color || null;
  if (mascota.sexo !== undefined) patch.sexo = mascota.sexo || null;
  if (mascota.fecha_nacimiento !== undefined) {
    patch.fecha_nacimiento = mascota.fecha_nacimiento || null;
  }
  if (mascota.foto_url !== undefined) patch.foto_url = mascota.foto_url || null;
  if (mascota.peso !== undefined) {
    patch.peso =
      mascota.peso === "" || mascota.peso == null ? null : Number(mascota.peso);
  }
  if (mascota.chip !== undefined) patch.chip = mascota.chip || null;
  if (mascota.enfermedad !== undefined) patch.enfermedad = mascota.enfermedad || null;
  if (mascota.alergias !== undefined) patch.alergias = mascota.alergias || null;
  if (mascota.temperamento !== undefined) {
    patch.temperamento = mascota.temperamento || null;
  }
  if (mascota.castrado === true || mascota.castrado === false || mascota.castrado === null) {
    patch.castrado = mascota.castrado;
  }
  if (mascota.fallecido !== undefined) {
    patch.fallecido = Boolean(mascota.fallecido);
    if (mascota.fallecido_desde !== undefined) {
      patch.fallecido_desde = mascota.fallecido_desde || null;
    } else if (!mascota.fallecido) {
      patch.fallecido_desde = null;
    }
  }
  if (mascota.chapita_id) {
    patch.chapita_codigo = mascota.chapita_id;
    patch.mascota_chapita_id = mascota.chapita_id;
  }
  if (mascota.nro_sistema) patch.nro_sistema = mascota.nro_sistema;

  if (mascota.medicacion !== undefined || mascota.datos_adicionales !== undefined) {
    const parts = [];
    const med = String(mascota.medicacion || "").trim();
    const extra = String(mascota.datos_adicionales || "").trim();
    if (med) parts.push(`Medicación: ${med}`);
    if (extra) parts.push(extra);
    patch.notas = parts.length ? parts.join("\n") : null;
  }

  return patch;
}

async function updatePacienteConCompat(
  idOrFilter,
  patch,
  { select = "id, cliente_id, clinica_id", single = false } = {},
) {
  const apply = async (body) => {
    let q = supabase.from("clinica_pacientes").update(body);
    if (idOrFilter.id) q = q.eq("id", idOrFilter.id);
    else if (idOrFilter.or) q = q.or(idOrFilter.or);
    q = q.select(select);
    if (single) q = q.single();
    return q;
  };

  let { data, error } = await apply(patch);
  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    const next = { ...patch };
    delete next.nro_sistema;
    ({ data, error } = await apply(next));
  }
  if (error && /\bcolor\b|schema cache|does not exist/i.test(error.message || "")) {
    const next = { ...patch };
    delete next.color;
    delete next.nro_sistema;
    ({ data, error } = await apply(next));
  }
  if (error && /fallecido|schema cache|does not exist/i.test(error.message || "")) {
    const next = { ...patch };
    delete next.fallecido;
    delete next.fallecido_desde;
    delete next.color;
    delete next.nro_sistema;
    ({ data, error } = await apply(next));
  }
  if (error && /enfermedad|temperamento|castrado|schema cache|does not exist/i.test(error.message || "")) {
    const next = { ...patch };
    delete next.enfermedad;
    delete next.temperamento;
    delete next.castrado;
    delete next.fallecido;
    delete next.fallecido_desde;
    delete next.color;
    delete next.nro_sistema;
    ({ data, error } = await apply(next));
  }
  return { data, error };
}

/**
 * Propaga datos básicos de `mascotas` a todas las fichas clínicas vinculadas
 * por chapita (mismo patrón que actualizarFotoMascota).
 */
export async function propagarDatosMascotaAClinicaPacientes(chapitaId) {
  if (!chapitaId) return;

  const selectFull =
    "id, nombre_mascota, especie, raza, color, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, nro_sistema, peso, enfermedad, alergias, medicacion, datos_adicionales, fallecido, fallecido_desde";
  let { data: row, error } = await supabase
    .from("mascotas")
    .select(selectFull)
    .eq("id", chapitaId)
    .maybeSingle();

  if (error && /\balergias\b|schema cache|does not exist/i.test(error.message || "")) {
    ({ data: row, error } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, color, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, nro_sistema, peso, enfermedad, medicacion, datos_adicionales, fallecido, fallecido_desde",
      )
      .eq("id", chapitaId)
      .maybeSingle());
  }
  if (error && /\bcolor\b|schema cache|does not exist/i.test(error.message || "")) {
    ({ data: row, error } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, nro_sistema, peso, enfermedad, medicacion, datos_adicionales, fallecido, fallecido_desde",
      )
      .eq("id", chapitaId)
      .maybeSingle());
  }
  if (error && /fallecido|schema cache|does not exist/i.test(error.message || "")) {
    ({ data: row, error } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, nro_sistema, peso, enfermedad, medicacion, datos_adicionales",
      )
      .eq("id", chapitaId)
      .maybeSingle());
  }
  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    ({ data: row, error } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, peso, enfermedad, medicacion, datos_adicionales",
      )
      .eq("id", chapitaId)
      .maybeSingle());
  }
  if (error) {
    if (/mascotas|schema cache|does not exist/i.test(error.message || "")) return;
    throw missing(error, "mascotas") || new Error(error.message);
  }
  if (!row) return;

  const patch = patchPacienteDesdeMascotaTutor({
    chapita_id: row.id,
    nombre: row.nombre_mascota,
    especie: row.especie,
    raza: row.raza,
    color: row.color ?? null,
    sexo: row.sexo,
    fecha_nacimiento: row.fecha_nacimiento,
    foto_url: row.foto_url,
    peso: row.peso,
    chip: row.nro_chip,
    nro_sistema: row.nro_sistema || null,
    enfermedad: row.enfermedad || null,
    alergias: row.alergias || null,
    temperamento: row.temperamento,
    castrado: row.castrado,
    medicacion: row.medicacion,
    datos_adicionales: row.datos_adicionales,
    fallecido: row.fallecido,
    fallecido_desde: row.fallecido_desde,
  });
  if (!Object.keys(patch).length) return;

  const { error: syncError } = await updatePacienteConCompat(
    { or: `mascota_chapita_id.eq.${chapitaId},chapita_codigo.eq.${chapitaId}` },
    patch,
    { select: "id" },
  );
  if (syncError && !/clinica_pacientes|schema cache|does not exist/i.test(syncError.message || "")) {
    console.error("No se pudo propagar datos de mascota a clinica_pacientes:", syncError);
  }
}

/** Deja una sola fila activa por vínculo; desactiva el resto. */
async function consolidarPacientesDuplicados(rows, { clienteId, mascota } = {}) {
  if (!rows?.length) return null;
  const ordered = [...rows].sort((a, b) =>
    String(a.creado_en || "").localeCompare(String(b.creado_en || "")),
  );
  const keep = ordered.find((r) => r.activo !== false) || ordered[0];
  const extras = ordered.filter((r) => r.id !== keep.id);
  for (const extra of extras) {
    if (extra.activo === false) continue;
    const { error } = await supabase
      .from("clinica_pacientes")
      .update({ activo: false })
      .eq("id", extra.id);
    if (error && !/schema cache|does not exist/i.test(error.message || "")) {
      console.error("No se pudo desactivar paciente duplicado:", extra.id, error);
    }
  }

  const patch = {
    activo: true,
    cliente_id: clienteId || keep.cliente_id,
    ...patchPacienteDesdeMascotaTutor(mascota),
  };

  let { data, error } = await updatePacienteConCompat({ id: keep.id }, patch, {
    single: true,
  });
  if (!error && data) return data;
  return { id: keep.id, cliente_id: keep.cliente_id, clinica_id: keep.clinica_id };
}

export async function asegurarPacienteEnClinica({
  clinicaId,
  clienteId,
  mascota,
}) {
  if (mascota?.paciente_clinico_id && mascota?.clinica_id === clinicaId) {
    const patch = {
      activo: true,
      cliente_id: clienteId,
      ...patchPacienteDesdeMascotaTutor(mascota),
    };
    await updatePacienteConCompat({ id: mascota.paciente_clinico_id }, patch, {
      single: true,
    });
    return { id: mascota.paciente_clinico_id, cliente_id: clienteId };
  }

  const existingRows = await buscarPacienteExistenteEnClinica({
    clinicaId,
    clienteId,
    mascota,
  });
  if (existingRows.length) {
    return consolidarPacientesDuplicados(existingRows, { clienteId, mascota });
  }

  const notasPatch = patchPacienteDesdeMascotaTutor({
    medicacion: mascota.medicacion,
    datos_adicionales: mascota.datos_adicionales,
  });
  const insertPayload = {
    clinica_id: clinicaId,
    cliente_id: clienteId,
    nombre: mascota.nombre,
    especie: mascota.especie || "Canino",
    raza: mascota.raza || null,
    color: mascota.color || null,
    sexo: mascota.sexo || null,
    fecha_nacimiento: mascota.fecha_nacimiento || null,
    peso:
      mascota.peso === "" || mascota.peso == null ? null : Number(mascota.peso),
    foto_url: mascota.foto_url || null,
    chapita_codigo: mascota.chapita_id || null,
    mascota_chapita_id: mascota.chapita_id || null,
    nro_sistema: mascota.nro_sistema || null,
    chip: mascota.chip || null,
    enfermedad: mascota.enfermedad || null,
    alergias: mascota.alergias || null,
    temperamento: mascota.temperamento || null,
    castrado:
      mascota.castrado === true || mascota.castrado === false
        ? mascota.castrado
        : null,
    activo: true,
  };
  if (notasPatch.notas != null) insertPayload.notas = notasPatch.notas;
  if (mascota.fallecido != null) {
    insertPayload.fallecido = Boolean(mascota.fallecido);
    insertPayload.fallecido_desde = mascota.fallecido_desde || null;
  }

  let { data, error } = await supabase
    .from("clinica_pacientes")
    .insert(insertPayload)
    .select("id, cliente_id, clinica_id")
    .single();

  if (error && /enfermedad|schema cache|does not exist/i.test(error.message || "")) {
    if (insertPayload.enfermedad) {
      insertPayload.notas = `Enfermedad: ${insertPayload.enfermedad}`;
    }
    delete insertPayload.enfermedad;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .insert(insertPayload)
      .select("id, cliente_id, clinica_id")
      .single());
  }

  if (error && /temperamento|castrado|schema cache|does not exist/i.test(error.message || "")) {
    delete insertPayload.temperamento;
    delete insertPayload.castrado;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .insert(insertPayload)
      .select("id, cliente_id, clinica_id")
      .single());
  }

  if (error) {
    throw missing(error, "pacientes") || new Error(error.message);
  }
  return data;
}

/** Tras aceptar compartir, da de alta la mascota como paciente de la clínica. */
export async function sincronizarMascotaCompartidaEnClinica({
  clinicaId,
  tutorId,
  mascotaId,
}) {
  if (!clinicaId || !tutorId || !mascotaId) return null;

  const tutor = await obtenerTutor(tutorId);
  if (!tutor) throw new Error("No se encontró el tutor.");

  let mascotaRow = null;
  let mascotaError = null;
  ({ data: mascotaRow, error: mascotaError } = await supabase
    .from("mascotas")
    .select(
      "id, nombre_mascota, especie, raza, color, sexo, castrado, temperamento, fecha_nacimiento, foto_url, tutor_id, nro_chip, enfermedad, nro_sistema, peso, medicacion, datos_adicionales, fallecido, fallecido_desde",
    )
    .eq("id", mascotaId)
    .eq("tutor_id", tutorId)
    .maybeSingle());
  if (mascotaError && /\bcolor\b|schema cache|does not exist/i.test(mascotaError.message || "")) {
    ({ data: mascotaRow, error: mascotaError } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, tutor_id, nro_chip, enfermedad, nro_sistema, peso, medicacion, datos_adicionales, fallecido, fallecido_desde",
      )
      .eq("id", mascotaId)
      .eq("tutor_id", tutorId)
      .maybeSingle());
  }
  if (mascotaError && /fallecido|schema cache|does not exist/i.test(mascotaError.message || "")) {
    ({ data: mascotaRow, error: mascotaError } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, tutor_id, nro_chip, enfermedad, nro_sistema, peso, medicacion, datos_adicionales",
      )
      .eq("id", mascotaId)
      .eq("tutor_id", tutorId)
      .maybeSingle());
  }
  if (mascotaError && /nro_sistema|schema cache|does not exist/i.test(mascotaError.message || "")) {
    ({ data: mascotaRow, error: mascotaError } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, tutor_id, nro_chip, enfermedad, peso, medicacion, datos_adicionales",
      )
      .eq("id", mascotaId)
      .eq("tutor_id", tutorId)
      .maybeSingle());
  }
  if (mascotaError) {
    throw missing(mascotaError, "mascotas") || new Error(mascotaError.message);
  }
  if (!mascotaRow) throw new Error("No se encontró la mascota a compartir.");

  const cliente = await asegurarClienteTutorEnClinica(tutor, clinicaId);
  // Alta del paciente en la clínica receptora. La HC de otras clínicas
  // (misma chapita) queda visible vía listarConsultas / listar*Completas.
  return asegurarPacienteEnClinica({
    clinicaId,
    clienteId: cliente.id,
    mascota: {
      chapita_id: mascotaRow.id,
      nombre: mascotaRow.nombre_mascota,
      especie: mascotaRow.especie,
      raza: mascotaRow.raza,
      color: mascotaRow.color || null,
      sexo: mascotaRow.sexo,
      fecha_nacimiento: mascotaRow.fecha_nacimiento,
      foto_url: mascotaRow.foto_url,
      peso: mascotaRow.peso,
      temperamento: mascotaRow.temperamento,
      castrado: mascotaRow.castrado,
      chip: mascotaRow.nro_chip,
      nro_sistema: mascotaRow.nro_sistema || null,
      enfermedad: mascotaRow.enfermedad || null,
      medicacion: mascotaRow.medicacion || null,
      datos_adicionales: mascotaRow.datos_adicionales || null,
      fallecido: mascotaRow.fallecido,
      fallecido_desde: mascotaRow.fallecido_desde || null,
      alergias: null,
    },
  });
}

/**
 * Si la mascota tiene clínica de cabecera Aguará, la da de alta como paciente
 * de esa clínica (gestión de clientes / mascotas). Best-effort.
 */
export async function sincronizarMascotaPorClinicaCabecera(mascotaId) {
  if (!mascotaId) return null;
  const { data, error } = await supabase
    .from("mascotas")
    .select("id, tutor_id, clinica_cabecera_id")
    .eq("id", mascotaId)
    .maybeSingle();
  if (error) {
    if (/clinica_cabecera|schema cache|does not exist/i.test(error.message || "")) return null;
    throw missing(error, "mascotas") || new Error(error.message);
  }
  if (!data?.tutor_id || !data?.clinica_cabecera_id) return null;
  return sincronizarMascotaCompartidaEnClinica({
    clinicaId: data.clinica_cabecera_id,
    tutorId: data.tutor_id,
    mascotaId: data.id,
  });
}

/**
 * Desactiva filas activas duplicadas en una clínica (misma chapita / nro sistema).
 */
export async function consolidarPacientesDuplicadosEnClinica(clinicaId) {
  if (!clinicaId) return;
  let { data, error } = await supabase
    .from("clinica_pacientes")
    .select("id, mascota_chapita_id, chapita_codigo, nro_sistema, activo, creado_en")
    .eq("clinica_id", clinicaId)
    .eq("activo", true)
    .order("creado_en", { ascending: true })
    .limit(2000);
  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .select("id, mascota_chapita_id, chapita_codigo, activo, creado_en")
      .eq("clinica_id", clinicaId)
      .eq("activo", true)
      .order("creado_en", { ascending: true })
      .limit(2000));
  }
  if (error) {
    if (/clinica_pacientes|schema cache|does not exist/i.test(error.message || "")) return;
    throw missing(error, "pacientes") || new Error(error.message);
  }

  const keyFns = [
    (p) => (p.mascota_chapita_id ? `chapita:${p.mascota_chapita_id}` : null),
    (p) => (p.chapita_codigo ? `codigo:${p.chapita_codigo}` : null),
    (p) => (p.nro_sistema ? `nro:${p.nro_sistema}` : null),
  ];
  const processed = new Set();
  for (const keyFn of keyFns) {
    const groups = new Map();
    for (const p of data || []) {
      const key = keyFn(p);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(p);
    }
    for (const rows of groups.values()) {
      if (rows.length < 2) continue;
      const idsKey = rows
        .map((r) => r.id)
        .sort()
        .join("|");
      if (processed.has(idsKey)) continue;
      processed.add(idsKey);
      await consolidarPacientesDuplicados(rows);
      // Marcar desactivados en memoria para no reagruparlos.
      const keepId = rows
        .slice()
        .sort((a, b) => String(a.creado_en || "").localeCompare(String(b.creado_en || "")))[0]
        ?.id;
      for (const r of rows) {
        if (r.id !== keepId) r.activo = false;
      }
    }
  }
}

/**
 * Fusiona clientes locales duplicados (mismo tutor_id o mismo email) en una clínica.
 * Reasigna pacientes al registro que se conserva y soft-borra (activo=false) los extras.
 */
export async function consolidarClientesDuplicadosEnClinica(clinicaId) {
  if (!clinicaId) return;

  let { data, error } = await supabase
    .from("clinica_clientes")
    .select("id, tutor_id, email, activo, creado_en")
    .eq("clinica_id", clinicaId)
    .order("creado_en", { ascending: true })
    .limit(3000);
  if (error && /activo|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("clinica_clientes")
      .select("id, tutor_id, email, creado_en")
      .eq("clinica_id", clinicaId)
      .order("creado_en", { ascending: true })
      .limit(3000));
  }
  if (error) {
    if (/clinica_clientes|schema cache|does not exist/i.test(error.message || "")) return;
    throw missing(error, "clientes") || new Error(error.message);
  }

  const rows = (data || []).filter((r) => r.activo !== false);
  if (rows.length < 2) return;

  // Union-Find por tutor_id y/o email normalizado.
  const parent = new Map();
  const ensure = (id) => {
    if (!parent.has(id)) parent.set(id, id);
    return id;
  };
  const find = (id) => {
    ensure(id);
    while (parent.get(id) !== id) {
      parent.set(id, parent.get(parent.get(id)));
      id = parent.get(id);
    }
    return id;
  };
  const unite = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  const byTutor = new Map();
  const byEmail = new Map();
  for (const row of rows) {
    ensure(row.id);
    if (row.tutor_id) {
      const prev = byTutor.get(row.tutor_id);
      if (prev) unite(prev, row.id);
      else byTutor.set(row.tutor_id, row.id);
    }
    const email = String(row.email || "")
      .trim()
      .toLowerCase();
    if (email) {
      const prev = byEmail.get(email);
      if (prev) unite(prev, row.id);
      else byEmail.set(email, row.id);
    }
  }

  const clusters = new Map();
  for (const row of rows) {
    const root = find(row.id);
    if (!clusters.has(root)) clusters.set(root, []);
    clusters.get(root).push(row);
  }

  for (const unique of clusters.values()) {
    if (unique.length < 2) continue;

    const counts = await Promise.all(
      unique.map(async (c) => {
        let res = await supabase
          .from("clinica_pacientes")
          .select("id", { count: "exact", head: true })
          .eq("cliente_id", c.id)
          .eq("activo", true);
        if (res.error && /activo|schema cache|does not exist/i.test(res.error.message || "")) {
          res = await supabase
            .from("clinica_pacientes")
            .select("id", { count: "exact", head: true })
            .eq("cliente_id", c.id);
        }
        return { id: c.id, count: res.count || 0, creado_en: c.creado_en };
      }),
    );
    counts.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return String(a.creado_en || "").localeCompare(String(b.creado_en || ""));
    });
    const keepId = counts[0].id;
    for (const drop of counts.slice(1)) {
      await supabase
        .from("clinica_pacientes")
        .update({ cliente_id: keepId })
        .eq("cliente_id", drop.id);
      const { error: softErr } = await supabase
        .from("clinica_clientes")
        .update({ activo: false })
        .eq("id", drop.id);
      if (softErr && !/activo|schema cache|does not exist/i.test(softErr.message || "")) {
        console.error("No se pudo ocultar cliente duplicado:", drop.id, softErr);
      }
    }
  }
}

/**
 * Alta pendiente: mascotas con clinica_cabecera_id = esta clínica que aún no
 * están en clinica_pacientes. Corrige altas hechas solo desde el portal tutor.
 */
export async function reconciliarMascotasCabeceraEnClinica(clinicaId) {
  if (!clinicaId) return;

  try {
    await consolidarClientesDuplicadosEnClinica(clinicaId);
  } catch (err) {
    console.error("No se pudieron consolidar clientes duplicados:", err);
  }

  try {
    await consolidarPacientesDuplicadosEnClinica(clinicaId);
  } catch (err) {
    console.error("No se pudieron consolidar pacientes duplicados:", err);
  }

  let mascotasRes = await supabase
    .from("mascotas")
    .select("id, tutor_id")
    .eq("clinica_cabecera_id", clinicaId)
    .not("tutor_id", "is", null)
    .limit(300);
  if (mascotasRes.error) {
    if (/clinica_cabecera|schema cache|does not exist/i.test(mascotasRes.error.message || "")) {
      return;
    }
    throw missing(mascotasRes.error, "mascotas") || new Error(mascotasRes.error.message);
  }
  const rows = mascotasRes.data || [];
  if (!rows.length) return;

  const ids = rows.map((m) => m.id);
  const [{ data: porChapita }, { data: porCodigo }] = await Promise.all([
    supabase
      .from("clinica_pacientes")
      .select("mascota_chapita_id, chapita_codigo, activo")
      .eq("clinica_id", clinicaId)
      .in("mascota_chapita_id", ids),
    supabase
      .from("clinica_pacientes")
      .select("mascota_chapita_id, chapita_codigo, activo")
      .eq("clinica_id", clinicaId)
      .in("chapita_codigo", ids),
  ]);

  const yaOk = new Set();
  for (const p of [...(porChapita || []), ...(porCodigo || [])]) {
    if (p.activo === false) continue;
    if (p.mascota_chapita_id) yaOk.add(String(p.mascota_chapita_id));
    if (p.chapita_codigo) yaOk.add(String(p.chapita_codigo));
  }

  for (const m of rows) {
    if (yaOk.has(String(m.id))) continue;
    try {
      await sincronizarMascotaCompartidaEnClinica({
        clinicaId,
        tutorId: m.tutor_id,
        mascotaId: m.id,
      });
    } catch (err) {
      console.error("No se pudo reconciliar mascota de cabecera:", m.id, err);
    }
  }
}

export async function notificarClinicaTurnoPendiente({
  clinicaId,
  citaId,
  tutorNombre,
  mascotaNombre,
  inicioISO,
}) {
  const cuando = inicioISO ? formatDateTime(inicioISO) : "sin horario";
  const titulo = "Nuevo turno pendiente";
  const mensaje = `${tutorNombre} pidió turno para ${mascotaNombre || "una mascota"} · ${cuando}`;
  const { error } = await supabase.from("clinica_notificaciones").insert({
    clinica_id: clinicaId,
    tipo: "cita_pendiente",
    titulo,
    mensaje,
    cita_id: citaId,
    leida: false,
  });
  // Si falta la tabla 16, no bloqueamos el turno.
  if (error && !/clinica_notificaciones|schema cache|does not exist/i.test(error.message)) {
    console.error(error);
  } else if (!error) {
    dispatchPushNotification({
      audience: "clinica",
      audienceId: clinicaId,
      title: titulo,
      body: mensaje,
      url: "/clinica?tab=agenda",
      tag: `cita-pendiente-${citaId}`,
    });
  }
}

export async function solicitarTurnoTutor({
  tutor,
  clinicaId,
  veterinarioId,
  mascota,
  fecha,
  hora,
  motivo,
  notas,
  citaId,
  segunDisponibilidad = false,
  servicioId = null,
  ordenMedicaFile = null,
}) {
  if (!clinicaId) throw new Error("Elegí una clínica.");
  if (!mascota) throw new Error("Elegí una mascota.");
  if (!fecha || !hora) throw new Error("Elegí fecha y horario disponible.");

  const autoAsignar =
    segunDisponibilidad || veterinarioId === VET_SEGUN_DISPONIBILIDAD || !veterinarioId;
  let vetId = autoAsignar ? null : veterinarioId;

  if (autoAsignar) {
    // 1 candidato → se asigna; varios → null (la clínica elige al confirmar)
    vetId = await elegirVeterinarioSegunDisponibilidad({
      clinicaId,
      fecha,
      hora,
      servicioId: servicioId || null,
      citaIdExcluir: citaId || null,
    });
  } else {
    if (!vetId) throw new Error("Elegí un veterinario.");
    await validarDisponibilidadVeterinario({
      clinicaId,
      veterinarioId: vetId,
      inicio: `${fecha}T${hora}:00`,
      citaIdExcluir: citaId || null,
      requerirVeterinario: true,
    });
    await validarVeterinarioOfreceServicio(vetId, servicioId);
  }

  const inicioLocal = new Date(`${fecha}T${hora}:00`);
  if (Number.isNaN(inicioLocal.getTime())) throw new Error("Fecha/hora inválida.");
  const finLocal = new Date(inicioLocal.getTime() + 30 * 60 * 1000);
  const inicioISO = inicioLocal.toISOString();
  const finISO = finLocal.toISOString();

  const cliente = await asegurarClienteTutorEnClinica(tutor, clinicaId);
  const paciente = await asegurarPacienteEnClinica({
    clinicaId,
    clienteId: cliente.id,
    mascota,
  });

  let cita;
  if (citaId) {
    cita = await reprogramarCitaTutor(citaId, {
      inicio: inicioISO,
      fin: finISO,
      motivo,
      notas,
      veterinario_id: vetId,
      servicio_id: servicioId || null,
    });
  } else {
    cita = await solicitarCitaTutor({
      clinica_id: clinicaId,
      paciente_id: paciente.id,
      cliente_id: cliente.id,
      veterinario_id: vetId,
      servicio_id: servicioId || null,
      inicio: inicioISO,
      fin: finISO,
      motivo,
      notas,
      estado: "pendiente",
    });
  }

  if (ordenMedicaFile) {
    await adjuntarArchivoACita(clinicaId, {
      paciente_id: paciente.id,
      cita_id: cita.id,
      tipo: "orden_medica",
      file: ordenMedicaFile,
    });
  }

  await notificarClinicaTurnoPendiente({
    clinicaId,
    citaId: cita.id,
    tutorNombre: tutor.nombre_completo,
    mascotaNombre: mascota.nombre,
    inicioISO,
  });

  return cita;
}

/* ---------- Mascotas (chapitas + vínculo clínico) ---------- */
/**
 * @param {string} tutorId
 * @param {string} [email]
 * @param {{ includeClinicos?: boolean }} [opts]
 *   includeClinicos=false → solo fichas Aguará (selects / dashboards livianos).
 */
export async function listarMascotasTutorCompletas(
  tutorId,
  email,
  { includeClinicos = true } = {},
) {
  let chapitasQuery = await supabase
    .from("mascotas")
    .select(
      "id, nro_sistema, nombre_mascota, especie, raza, foto_url, fecha_nacimiento, sexo, creado_en, tutor_id, clinica_cabecera_id, perdida, perdida_desde, fallecido, fallecido_desde",
    )
    .eq("tutor_id", tutorId)
    .order("creado_en", { ascending: false });

  if (chapitasQuery.error && /nro_sistema|schema cache|does not exist/i.test(chapitasQuery.error.message || "")) {
    chapitasQuery = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, foto_url, fecha_nacimiento, sexo, creado_en, tutor_id, clinica_cabecera_id, perdida, perdida_desde, fallecido, fallecido_desde",
      )
      .eq("tutor_id", tutorId)
      .order("creado_en", { ascending: false });
  }

  if (chapitasQuery.error && /fallecido|schema cache|does not exist/i.test(chapitasQuery.error.message || "")) {
    chapitasQuery = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, foto_url, fecha_nacimiento, sexo, creado_en, tutor_id, clinica_cabecera_id, perdida, perdida_desde",
      )
      .eq("tutor_id", tutorId)
      .order("creado_en", { ascending: false });
  }

  if (chapitasQuery.error && /perdida|schema cache|does not exist/i.test(chapitasQuery.error.message || "")) {
    chapitasQuery = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, foto_url, fecha_nacimiento, sexo, creado_en, tutor_id, clinica_cabecera_id",
      )
      .eq("tutor_id", tutorId)
      .order("creado_en", { ascending: false });
  }

  if (
    chapitasQuery.error &&
    /clinica_cabecera|schema cache|does not exist/i.test(chapitasQuery.error.message || "")
  ) {
    chapitasQuery = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, foto_url, fecha_nacimiento, sexo, creado_en, tutor_id",
      )
      .eq("tutor_id", tutorId)
      .order("creado_en", { ascending: false });
  }

  if (chapitasQuery.error) {
    throw missing(chapitasQuery.error, "mascotas") || new Error(chapitasQuery.error.message);
  }

  const chapitasOwn = (chapitasQuery.data ?? []).map((m) => ({
    ...m,
    nro_sistema: m.nro_sistema ?? null,
    clinica_cabecera_id: m.clinica_cabecera_id ?? null,
    perdida: Boolean(m.perdida),
    perdida_desde: m.perdida_desde ?? null,
    fallecido: Boolean(m.fallecido),
    fallecido_desde: m.fallecido_desde ?? null,
    acceso_compartido: false,
  }));

  // Mascotas de otro tutor con acceso aceptado (Red Aguará).
  let chapitasShared = [];
  {
    const { data: accesos, error: accesoError } = await supabase
      .from("mascota_tutores_acceso")
      .select(
        "mascota_id, mascotas(id, nro_sistema, nombre_mascota, especie, raza, foto_url, fecha_nacimiento, sexo, creado_en, tutor_id, clinica_cabecera_id, perdida, perdida_desde, fallecido, fallecido_desde)",
      )
      .eq("tutor_id", tutorId);
    if (
      !accesoError &&
      Array.isArray(accesos) &&
      accesos.length
    ) {
      const ownIds = new Set(chapitasOwn.map((m) => m.id));
      chapitasShared = accesos
        .map((row) => row.mascotas)
        .filter((m) => m?.id && !ownIds.has(m.id))
        .map((m) => ({
          ...m,
          nro_sistema: m.nro_sistema ?? null,
          clinica_cabecera_id: m.clinica_cabecera_id ?? null,
          perdida: Boolean(m.perdida),
          perdida_desde: m.perdida_desde ?? null,
          fallecido: Boolean(m.fallecido),
          fallecido_desde: m.fallecido_desde ?? null,
          acceso_compartido: true,
        }));
    }
  }

  const chapitas = [...chapitasOwn, ...chapitasShared];

  if (!includeClinicos) {
    const mergedBasico = chapitas.map((m) => {
      const esDigital = /^DIG-[a-f0-9]{12}$/i.test(String(m.id || ""));
      return {
        key: `chapita-${m.id}`,
        origen: m.acceso_compartido ? "compartido" : esDigital ? "digital" : "chapita",
        chapita_id: m.id,
        sin_chapita: esDigital && !m.acceso_compartido,
        nro_sistema: m.nro_sistema || null,
        paciente_clinico_id: null,
        clinica_id: null,
        cliente_id: null,
        clinica_cabecera_id: m.clinica_cabecera_id || null,
        nombre: m.nombre_mascota,
        especie: m.especie || "Mascota",
        raza: m.raza || null,
        foto_url: m.foto_url || null,
        fecha_nacimiento: m.fecha_nacimiento || null,
        edad: calcEdad(m.fecha_nacimiento),
        sexo: m.sexo || null,
        perdida: Boolean(m.perdida),
        perdida_desde: m.perdida_desde || null,
        fallecido: Boolean(m.fallecido),
        fallecido_desde: m.fallecido_desde || null,
        acceso_compartido: Boolean(m.acceso_compartido),
      };
    });
    return { mascotas: mergedBasico, clientes: [] };
  }

  const clientes = await listarClientesDelTutor(tutorId, email);
  const clienteIds = clientes.map((c) => c.id);
  let clinicos = [];
  if (clienteIds.length) {
    clinicos =
      (await run(
        supabase
          .from("clinica_pacientes")
          .select(
            "id, cliente_id, nombre, especie, raza, sexo, fecha_nacimiento, foto_url, chapita_codigo, mascota_chapita_id, nro_sistema, clinica_id, activo",
          )
          .in("cliente_id", clienteIds)
          .eq("activo", true)
          .order("nombre"),
        "pacientes",
      )) ?? [];
  }

  const byChapita = new Map(
    clinicos
      .filter((p) => p.mascota_chapita_id || p.chapita_codigo)
      .map((p) => [p.mascota_chapita_id || p.chapita_codigo, p]),
  );

  const merged = chapitas.map((m) => {
    const clinico = byChapita.get(m.id);
    const esDigital = /^DIG-[a-f0-9]{12}$/i.test(String(m.id || ""));
    return {
      key: `chapita-${m.id}`,
      origen: m.acceso_compartido ? "compartido" : esDigital ? "digital" : "chapita",
      chapita_id: m.id,
      sin_chapita: esDigital && !m.acceso_compartido,
      nro_sistema: m.nro_sistema || clinico?.nro_sistema || null,
      paciente_clinico_id: clinico?.id || null,
      clinica_id: clinico?.clinica_id || null,
      cliente_id: clinico?.cliente_id || null,
      clinica_cabecera_id: m.clinica_cabecera_id || null,
      nombre: m.nombre_mascota,
      especie: m.especie || clinico?.especie || "Mascota",
      raza: m.raza || clinico?.raza || null,
      foto_url: m.foto_url || clinico?.foto_url || null,
      fecha_nacimiento: m.fecha_nacimiento || clinico?.fecha_nacimiento || null,
      edad: calcEdad(m.fecha_nacimiento || clinico?.fecha_nacimiento),
      sexo: m.sexo || clinico?.sexo || null,
      perdida: Boolean(m.perdida),
      perdida_desde: m.perdida_desde || null,
      fallecido: Boolean(m.fallecido),
      fallecido_desde: m.fallecido_desde || null,
      acceso_compartido: Boolean(m.acceso_compartido),
    };
  });

  const linkedChapitas = new Set(merged.map((m) => m.chapita_id).filter(Boolean));
  // Solo enlazamos perfil si la chapita existe en `mascotas`.
  // Tras borrar una tirada pueden quedar pacientes clínicos con código huérfano.
  const orphanCodes = [
    ...new Set(
      clinicos
        .map((p) => p.mascota_chapita_id || p.chapita_codigo)
        .filter((code) => code && !linkedChapitas.has(code)),
    ),
  ];
  let chapitasVivas = new Set();
  if (orphanCodes.length) {
    const vivas =
      (await run(
        supabase.from("mascotas").select("id").in("id", orphanCodes),
        "mascotas",
      )) ?? [];
    chapitasVivas = new Set(vivas.map((m) => m.id));
  }

  for (const p of clinicos) {
    const code = p.mascota_chapita_id || p.chapita_codigo;
    if (code && linkedChapitas.has(code)) continue;
    // Código sin fila en mascotas = huérfano (p. ej. tirada borrada): no mostrar enlace roto.
    if (code && !chapitasVivas.has(code)) continue;
    merged.push({
      key: `clinico-${p.id}`,
      origen: "clinico",
      chapita_id: code && chapitasVivas.has(code) ? code : null,
      nro_sistema: p.nro_sistema || null,
      paciente_clinico_id: p.id,
      clinica_id: p.clinica_id,
      cliente_id: p.cliente_id,
      nombre: p.nombre,
      especie: p.especie || "Mascota",
      raza: p.raza || null,
      foto_url: p.foto_url || null,
      fecha_nacimiento: p.fecha_nacimiento || null,
      edad: calcEdad(p.fecha_nacimiento),
      sexo: p.sexo || null,
    });
  }

  return { mascotas: merged, clientes };
}

export async function listarClientesDelTutor(tutorId, email) {
  const emailNorm = String(email || "")
    .trim()
    .toLowerCase();
  const clienteSelect = "id, clinica_id, nombre_completo, email, telefono, tutor_id";
  const [byTutor, byEmail] = await Promise.all([
    run(
      supabase.from("clinica_clientes").select(clienteSelect).eq("tutor_id", tutorId),
      "clientes",
    ).then((rows) => rows ?? []),
    emailNorm
      ? run(
          supabase.from("clinica_clientes").select(clienteSelect).ilike("email", emailNorm),
          "clientes",
        ).then((rows) => rows ?? [])
      : Promise.resolve([]),
  ]);

  if (emailNorm) {
    // Soft-link for future queries
    await Promise.all(
      byEmail
        .filter((c) => !c.tutor_id)
        .map((c) =>
          supabase.from("clinica_clientes").update({ tutor_id: tutorId }).eq("id", c.id),
        ),
    );
  }

  const map = new Map();
  for (const c of [...byTutor, ...byEmail]) {
    map.set(c.id, { ...c, tutor_id: c.tutor_id || tutorId });
  }
  return [...map.values()];
}

/* ---------- Citas ---------- */
const CITA_SELECT =
  "id, clinica_id, paciente_id, cliente_id, veterinario_id, servicio_id, inicio, fin, estado, motivo, notas, creado_en, clinica_pacientes(id, nombre, especie, raza, foto_url, mascota_chapita_id, chapita_codigo), clinicas(id, nombre, ciudad, direccion, telefono, maps_url, logo_url), clinica_veterinarios(id, nombre), clinica_servicios(id, nombre, codigo)";
const CITA_SELECT_BASICO =
  "id, clinica_id, paciente_id, cliente_id, veterinario_id, servicio_id, inicio, fin, estado, motivo, notas, creado_en, clinica_pacientes(id, nombre, especie, raza, foto_url), clinicas(id, nombre, ciudad, direccion, telefono, maps_url, logo_url), clinica_veterinarios(id, nombre), clinica_servicios(id, nombre, codigo)";

function citaSelectSinChapita(error) {
  return /mascota_chapita_id|chapita_codigo|schema cache|does not exist/i.test(
    error?.message || "",
  );
}

async function runCitaSelect(buildQuery) {
  try {
    return await run(buildQuery(CITA_SELECT), "citas");
  } catch (err) {
    if (!citaSelectSinChapita(err)) throw err;
    return run(buildQuery(CITA_SELECT_BASICO), "citas");
  }
}

export async function listarCitasTutor(tutorId, email) {
  const clientes = await listarClientesDelTutor(tutorId, email);
  const clienteIds = clientes.map((c) => c.id);
  if (!clienteIds.length) return { proximas: [], pasadas: [], clientes };

  const rows =
    (await runCitaSelect((select) =>
      supabase
        .from("clinica_citas")
        .select(select)
        .in("cliente_id", clienteIds)
        .order("inicio", { ascending: true }),
    )) ?? [];

  const ahora = new Date();
  const proximas = [];
  const pasadas = [];
  for (const cita of rows) {
    if (esCitaProximaTutor(cita, { ahora })) {
      proximas.push(cita);
    } else {
      pasadas.push(cita);
    }
  }
  pasadas.sort((a, b) => new Date(b.inicio || 0) - new Date(a.inicio || 0));
  return { proximas, pasadas, clientes };
}

export async function solicitarCitaTutor(payload) {
  return runCitaSelect((select) =>
    supabase
      .from("clinica_citas")
      .insert({
        clinica_id: payload.clinica_id,
        paciente_id: payload.paciente_id || null,
        cliente_id: payload.cliente_id || null,
        veterinario_id: payload.veterinario_id || null,
        servicio_id: payload.servicio_id || null,
        inicio: payload.inicio || null,
        fin: payload.fin || null,
        estado: payload.estado || "pendiente",
        motivo: payload.motivo?.trim() || "Solicitud del tutor",
        notas: payload.notas?.trim() || null,
      })
      .select(select)
      .single(),
  );
}

export async function reprogramarCitaTutor(
  id,
  { inicio, fin, motivo, notas, veterinario_id, servicio_id },
) {
  const patch = {
    inicio,
    fin: fin || null,
    motivo: motivo?.trim() || null,
    notas: notas?.trim() || null,
    veterinario_id: veterinario_id || null,
    estado: "pendiente",
    actualizado_en: new Date().toISOString(),
  };
  if (servicio_id !== undefined) patch.servicio_id = servicio_id || null;
  return runCitaSelect((select) =>
    supabase
      .from("clinica_citas")
      .update(patch)
      .eq("id", id)
      .select(select)
      .single(),
  );
}

export async function cancelarCitaTutor(tutorId, email, citaId) {
  if (!citaId) throw new Error("Turno inválido.");
  const clientes = await listarClientesDelTutor(tutorId, email);
  const clienteIds = clientes.map((c) => c.id);
  if (!clienteIds.length) throw new Error("No se encontró el turno.");

  let { data, error } = await supabase
    .from("clinica_citas")
    .update({
      estado: "cancelada",
      actualizado_en: new Date().toISOString(),
    })
    .eq("id", citaId)
    .in("cliente_id", clienteIds)
    .in("estado", ["pendiente", "confirmada", "lista_espera", "en_espera"])
    .select(CITA_SELECT)
    .maybeSingle();
  if (error && citaSelectSinChapita(error)) {
    ({ data, error } = await supabase
      .from("clinica_citas")
      .update({
        estado: "cancelada",
        actualizado_en: new Date().toISOString(),
      })
      .eq("id", citaId)
      .in("cliente_id", clienteIds)
      .in("estado", ["pendiente", "confirmada", "lista_espera", "en_espera"])
      .select(CITA_SELECT_BASICO)
      .maybeSingle());
  }
  if (error) throw missing(error, "turnos") || new Error(error.message);
  if (!data) throw new Error("No se pudo cancelar el turno (quizá ya fue cerrado).");

  if (data.clinica_id) {
    const titulo = "Turno cancelado por el tutor";
    const mensaje = `Se canceló el turno de ${data.clinica_pacientes?.nombre || "una mascota"} · ${
      data.inicio ? formatDateTime(data.inicio) : "sin horario"
    }`;
    const { error: notifError } = await supabase.from("clinica_notificaciones").insert({
      clinica_id: data.clinica_id,
      tipo: "cita_cancelada_tutor",
      titulo,
      mensaje,
      cita_id: data.id,
      leida: false,
    });
    if (
      notifError &&
      !/clinica_notificaciones|schema cache|does not exist/i.test(notifError.message || "")
    ) {
      console.error(notifError);
    } else if (!notifError) {
      dispatchPushNotification({
        audience: "clinica",
        audienceId: data.clinica_id,
        title: titulo,
        body: mensaje,
        url: "/clinica?tab=agenda",
        tag: `cita-cancelada-${data.id}`,
      });
    }
  }

  return data;
}

/* ---------- Vacunas cargadas por el tutor ---------- */
const TUTOR_VACUNA_SELECT =
  "id, tutor_id, mascota_id, paciente_id, nombre, fecha, proxima_fecha, lote, notas, imagen_url, imagen_modificado_en, imagen_modificado_por, creado_en";
const TUTOR_VACUNA_SELECT_IMAGEN =
  "id, tutor_id, mascota_id, paciente_id, nombre, fecha, proxima_fecha, lote, notas, imagen_url, creado_en";
const TUTOR_VACUNA_SELECT_LEGACY =
  "id, tutor_id, mascota_id, paciente_id, nombre, fecha, proxima_fecha, lote, notas, creado_en";

function esErrorColumnaVacunaImagenMeta(message) {
  return /imagen_modificado_en|imagen_modificado_por/i.test(message || "");
}

export async function listarVacunasTutor(tutorId, { mascotaId, pacienteId } = {}) {
  let query = supabase
    .from("tutor_vacunas")
    .select(TUTOR_VACUNA_SELECT)
    .eq("tutor_id", tutorId)
    .order("fecha", { ascending: false });
  if (mascotaId) query = query.eq("mascota_id", mascotaId);
  if (pacienteId) query = query.eq("paciente_id", pacienteId);
  let { data, error } = await query;
  if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
    let mid = supabase
      .from("tutor_vacunas")
      .select(TUTOR_VACUNA_SELECT_IMAGEN)
      .eq("tutor_id", tutorId)
      .order("fecha", { ascending: false });
    if (mascotaId) mid = mid.eq("mascota_id", mascotaId);
    if (pacienteId) mid = mid.eq("paciente_id", pacienteId);
    ({ data, error } = await mid);
  }
  if (error && /imagen_url|schema cache|does not exist/i.test(error.message || "")) {
    let legacy = supabase
      .from("tutor_vacunas")
      .select(TUTOR_VACUNA_SELECT_LEGACY)
      .eq("tutor_id", tutorId)
      .order("fecha", { ascending: false });
    if (mascotaId) legacy = legacy.eq("mascota_id", mascotaId);
    if (pacienteId) legacy = legacy.eq("paciente_id", pacienteId);
    ({ data, error } = await legacy);
  }
  if (error) {
    if (/tutor_vacunas|schema cache|does not exist/i.test(error.message)) return [];
    throw missing(error, "vacunas tutor") || new Error(error.message);
  }
  return (data ?? []).map((v) => ({ ...v, origen: "tutor" }));
}

export async function crearVacunaTutor(tutorId, payload) {
  if (!payload?.nombre?.trim()) throw new Error("Indicá el nombre de la vacuna.");
  if (!payload?.fecha) throw new Error("Indicá la fecha de aplicación.");
  if (!payload?.mascota_id && !payload?.paciente_id) {
    throw new Error("Elegí una mascota.");
  }

  const row = {
    tutor_id: tutorId,
    mascota_id: payload.mascota_id || null,
    paciente_id: payload.paciente_id || null,
    nombre: payload.nombre.trim(),
    fecha: payload.fecha,
    proxima_fecha: payload.proxima_fecha || proximaFechaDesdeAplicacion(payload.fecha),
    lote: payload.lote?.trim() || null,
    notas: payload.notas?.trim() || null,
    imagen_url: payload.imagen_url || null,
  };
  if (payload.imagen_url) {
    row.imagen_modificado_en = new Date().toISOString();
    row.imagen_modificado_por =
      String(payload.imagen_modificado_por || "").trim() || null;
  }

  let { data, error } = await supabase
    .from("tutor_vacunas")
    .insert(row)
    .select(TUTOR_VACUNA_SELECT)
    .single();

  if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
    const {
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...withoutMeta
    } = row;
    ({ data, error } = await supabase
      .from("tutor_vacunas")
      .insert(withoutMeta)
      .select(TUTOR_VACUNA_SELECT_IMAGEN)
      .single());
  }

  if (error && /imagen_url|schema cache|does not exist/i.test(error.message || "")) {
    const {
      imagen_url: _drop,
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...legacy
    } = row;
    ({ data, error } = await supabase
      .from("tutor_vacunas")
      .insert(legacy)
      .select(TUTOR_VACUNA_SELECT_LEGACY)
      .single());
  }

  if (error) {
    if (/tutor_vacunas|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de vacunas del tutor. Ejecutá supabase/chapitas/20_tutor_vacunas.sql.",
      );
    }
    throw missing(error, "vacunas tutor") || new Error(error.message);
  }
  return { ...data, origen: "tutor" };
}

export async function actualizarVacunaTutor(tutorId, vacunaId, payload) {
  if (!vacunaId) throw new Error("Falta la vacuna.");
  const update = {};
  if (payload.nombre !== undefined) update.nombre = String(payload.nombre || "").trim();
  if (payload.fecha !== undefined) update.fecha = payload.fecha || null;
  if (payload.proxima_fecha !== undefined) update.proxima_fecha = payload.proxima_fecha || null;
  if (payload.lote !== undefined) update.lote = payload.lote?.trim() || null;
  if (payload.notas !== undefined) update.notas = payload.notas?.trim() || null;
  if (Object.prototype.hasOwnProperty.call(payload, "imagen_url")) {
    update.imagen_url = payload.imagen_url || null;
    update.imagen_modificado_en = new Date().toISOString();
    update.imagen_modificado_por =
      String(payload.imagen_modificado_por || "").trim() || null;
  }

  let { data, error } = await supabase
    .from("tutor_vacunas")
    .update(update)
    .eq("id", vacunaId)
    .eq("tutor_id", tutorId)
    .select(TUTOR_VACUNA_SELECT)
    .single();

  if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
    const {
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...withoutMeta
    } = update;
    ({ data, error } = await supabase
      .from("tutor_vacunas")
      .update(withoutMeta)
      .eq("id", vacunaId)
      .eq("tutor_id", tutorId)
      .select(TUTOR_VACUNA_SELECT_IMAGEN)
      .single());
  }

  if (error && /imagen_url|schema cache|does not exist/i.test(error.message || "")) {
    const {
      imagen_url: _drop,
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...legacy
    } = update;
    ({ data, error } = await supabase
      .from("tutor_vacunas")
      .update(legacy)
      .eq("id", vacunaId)
      .eq("tutor_id", tutorId)
      .select(TUTOR_VACUNA_SELECT_LEGACY)
      .single());
  }

  if (error) {
    if (/tutor_vacunas|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de vacunas del tutor. Ejecutá supabase/chapitas/20_tutor_vacunas.sql.",
      );
    }
    throw missing(error, "vacunas tutor") || new Error(error.message);
  }
  return { ...data, origen: "tutor" };
}

export async function eliminarVacunaTutor(tutorId, vacunaId) {
  const { error } = await supabase
    .from("tutor_vacunas")
    .delete()
    .eq("id", vacunaId)
    .eq("tutor_id", tutorId);
  if (error) {
    if (/tutor_vacunas|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de vacunas del tutor. Ejecutá supabase/chapitas/20_tutor_vacunas.sql.",
      );
    }
    throw missing(error, "vacunas tutor") || new Error(error.message);
  }
}

/* ---------- Desparasitaciones cargadas por el tutor ---------- */
const TUTOR_DESPARAS_SELECT =
  "id, tutor_id, mascota_id, paciente_id, producto, tipo, fecha, proxima_fecha, notas, creado_en";
const TUTOR_DESPARAS_SELECT_SIN_TIPO =
  "id, tutor_id, mascota_id, paciente_id, producto, fecha, proxima_fecha, notas, creado_en";

/** Cache de sesión: en prod sin migración 68, evita 404 repetidos. */
let tutorDesparasTablaAusente = false;
/** Cache de sesión: tabla 68 sin columna tipo (falta 70). */
let tutorDesparasSinColumnaTipo = false;

function msgErrorDesparas(error) {
  return `${error?.message || ""} ${error?.code || ""} ${error?.details || ""}`;
}

function esTablaDesparasAusente(error) {
  const msg = msgErrorDesparas(error);
  return (
    error?.code === "PGRST205" ||
    /Could not find the table|relation ["']?public\.?tutor_desparasitaciones["']? does not exist/i.test(
      msg,
    )
  );
}

function esColumnaTipoDesparasAusente(error) {
  const msg = msgErrorDesparas(error);
  return (
    /\btipo\b/i.test(msg) &&
    (/schema cache|does not exist|Could not find|column/i.test(msg) ||
      /tutor_desparasitaciones/i.test(msg))
  );
}

function errorEsquemaDesparasTutor(error) {
  if (esColumnaTipoDesparasAusente(error)) {
    return new Error(
      "Falta la columna tipo en desparasitaciones. Ejecutá supabase/chapitas/70_desparasitacion_tipo.sql.",
    );
  }
  if (esTablaDesparasAusente(error)) {
    return new Error(
      "Falta esquema de desparasitaciones del tutor. Ejecutá supabase/chapitas/68_tutor_desparasitaciones.sql (y luego 70_desparasitacion_tipo.sql).",
    );
  }
  return null;
}

export async function listarDesparasitacionesTutor(tutorId, { mascotaId, pacienteId } = {}) {
  if (tutorDesparasTablaAusente) return [];
  const selectCols = tutorDesparasSinColumnaTipo
    ? TUTOR_DESPARAS_SELECT_SIN_TIPO
    : TUTOR_DESPARAS_SELECT;
  let query = supabase
    .from("tutor_desparasitaciones")
    .select(selectCols)
    .eq("tutor_id", tutorId)
    .order("fecha", { ascending: false });
  if (mascotaId) query = query.eq("mascota_id", mascotaId);
  if (pacienteId) query = query.eq("paciente_id", pacienteId);
  let { data, error } = await query;
  if (error && !tutorDesparasSinColumnaTipo && esColumnaTipoDesparasAusente(error)) {
    tutorDesparasSinColumnaTipo = true;
    let retry = supabase
      .from("tutor_desparasitaciones")
      .select(TUTOR_DESPARAS_SELECT_SIN_TIPO)
      .eq("tutor_id", tutorId)
      .order("fecha", { ascending: false });
    if (mascotaId) retry = retry.eq("mascota_id", mascotaId);
    if (pacienteId) retry = retry.eq("paciente_id", pacienteId);
    ({ data, error } = await retry);
  }
  if (error) {
    if (esTablaDesparasAusente(error)) {
      tutorDesparasTablaAusente = true;
      return [];
    }
    throw missing(error, "desparasitaciones tutor") || new Error(error.message);
  }
  return (data ?? []).map((d) => ({ ...d, origen: "tutor" }));
}

export async function crearDesparasitacionTutor(tutorId, payload) {
  if (!payload?.producto?.trim()) throw new Error("Indicá el producto o tipo de desparasitación.");
  if (!payload?.fecha) throw new Error("Indicá la fecha de aplicación.");
  if (!payload?.mascota_id && !payload?.paciente_id) {
    throw new Error("Elegí una mascota.");
  }

  const row = {
    tutor_id: tutorId,
    mascota_id: payload.mascota_id || null,
    paciente_id: payload.paciente_id || null,
    producto: payload.producto.trim(),
    tipo: payload.tipo || null,
    fecha: payload.fecha,
    proxima_fecha: payload.proxima_fecha || proximaFechaDesparasitacion(payload.fecha),
    notas: payload.notas?.trim() || null,
  };

  const selectCols = tutorDesparasSinColumnaTipo
    ? TUTOR_DESPARAS_SELECT_SIN_TIPO
    : TUTOR_DESPARAS_SELECT;
  const insertRow = tutorDesparasSinColumnaTipo
    ? (({ tipo: _t, ...rest }) => rest)(row)
    : row;

  let { data, error } = await supabase
    .from("tutor_desparasitaciones")
    .insert(insertRow)
    .select(selectCols)
    .single();

  if (error && !tutorDesparasSinColumnaTipo && esColumnaTipoDesparasAusente(error)) {
    tutorDesparasSinColumnaTipo = true;
    const { tipo: _drop, ...sinTipo } = row;
    ({ data, error } = await supabase
      .from("tutor_desparasitaciones")
      .insert(sinTipo)
      .select(TUTOR_DESPARAS_SELECT_SIN_TIPO)
      .single());
  }

  if (error) {
    throw (
      errorEsquemaDesparasTutor(error) ||
      missing(error, "desparasitaciones tutor") ||
      new Error(error.message)
    );
  }
  return { ...data, origen: "tutor" };
}

export async function actualizarDesparasitacionTutor(tutorId, desparasitacionId, payload) {
  if (!desparasitacionId) throw new Error("Falta la desparasitación.");
  const update = {};
  if (payload.producto !== undefined) update.producto = String(payload.producto || "").trim();
  if (payload.tipo !== undefined) update.tipo = payload.tipo || null;
  if (payload.fecha !== undefined) update.fecha = payload.fecha || null;
  if (payload.proxima_fecha !== undefined) update.proxima_fecha = payload.proxima_fecha || null;
  if (payload.notas !== undefined) update.notas = payload.notas?.trim() || null;

  const selectCols = tutorDesparasSinColumnaTipo
    ? TUTOR_DESPARAS_SELECT_SIN_TIPO
    : TUTOR_DESPARAS_SELECT;
  const updateRow = tutorDesparasSinColumnaTipo
    ? (({ tipo: _t, ...rest }) => rest)(update)
    : update;

  let { data, error } = await supabase
    .from("tutor_desparasitaciones")
    .update(updateRow)
    .eq("id", desparasitacionId)
    .eq("tutor_id", tutorId)
    .select(selectCols)
    .single();

  if (error && !tutorDesparasSinColumnaTipo && esColumnaTipoDesparasAusente(error)) {
    tutorDesparasSinColumnaTipo = true;
    const { tipo: _drop, ...sinTipo } = update;
    ({ data, error } = await supabase
      .from("tutor_desparasitaciones")
      .update(sinTipo)
      .eq("id", desparasitacionId)
      .eq("tutor_id", tutorId)
      .select(TUTOR_DESPARAS_SELECT_SIN_TIPO)
      .single());
  }

  if (error) {
    throw (
      errorEsquemaDesparasTutor(error) ||
      missing(error, "desparasitaciones tutor") ||
      new Error(error.message)
    );
  }
  return { ...data, origen: "tutor" };
}

/* ---------- Tratamientos cargados por el tutor ---------- */
export async function crearTratamientoTutor(tutorId, payload) {
  if (!payload?.titulo?.trim()) throw new Error("Indicá el nombre del tratamiento.");
  if (!payload?.mascota_id && !payload?.paciente_id) {
    throw new Error("Elegí una mascota.");
  }

  const dePorVida = Boolean(payload.de_por_vida);
  const horarios = (Array.isArray(payload.horarios) ? payload.horarios : [])
    .map((h) => String(h || "").trim().slice(0, 5))
    .filter((h) => /^\d{2}:\d{2}$/.test(h));
  const { data, error } = await supabase
    .from("tutor_tratamientos")
    .insert({
      tutor_id: tutorId,
      mascota_id: payload.mascota_id || null,
      paciente_id: payload.paciente_id || null,
      titulo: payload.titulo.trim(),
      detalle: payload.detalle?.trim() || null,
      fecha_inicio: payload.fecha_inicio || new Date().toISOString().slice(0, 10),
      fecha_fin: dePorVida ? null : payload.fecha_fin || null,
      de_por_vida: dePorVida,
      horarios,
      activo: true,
    })
    .select(
      "id, tutor_id, mascota_id, paciente_id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo, creado_en",
    )
    .single();

  if (error) {
    if (/tutor_tratamientos|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de tratamientos del tutor. Ejecutá supabase/chapitas/34_tutor_tratamientos.sql (y 46_medicacion_horarios.sql).",
      );
    }
    throw missing(error, "tratamientos tutor") || new Error(error.message);
  }
  return { ...data, origen: "tutor" };
}

export async function actualizarTratamientoTutor(tutorId, tratamientoId, payload) {
  if (!tutorId || !tratamientoId) throw new Error("Falta el tratamiento.");
  if (!payload?.titulo?.trim()) throw new Error("Indicá el nombre del tratamiento.");

  const dePorVida = Boolean(payload.de_por_vida);
  const horarios = (Array.isArray(payload.horarios) ? payload.horarios : [])
    .map((h) => String(h || "").trim().slice(0, 5))
    .filter((h) => /^\d{2}:\d{2}$/.test(h));
  const { data, error } = await supabase
    .from("tutor_tratamientos")
    .update({
      titulo: payload.titulo.trim(),
      detalle: payload.detalle?.trim() || null,
      fecha_inicio: payload.fecha_inicio || new Date().toISOString().slice(0, 10),
      fecha_fin: dePorVida ? null : payload.fecha_fin || null,
      de_por_vida: dePorVida,
      horarios,
    })
    .eq("id", tratamientoId)
    .eq("tutor_id", tutorId)
    .select(
      "id, tutor_id, mascota_id, paciente_id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo, creado_en",
    )
    .single();

  if (error) {
    if (/tutor_tratamientos|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de tratamientos del tutor. Ejecutá supabase/chapitas/34_tutor_tratamientos.sql (y 46_medicacion_horarios.sql).",
      );
    }
    throw missing(error, "tratamientos tutor") || new Error(error.message);
  }
  return { ...data, origen: "tutor" };
}

export async function eliminarTratamientoTutor(tutorId, tratamientoId) {
  const { error } = await supabase
    .from("tutor_tratamientos")
    .delete()
    .eq("id", tratamientoId)
    .eq("tutor_id", tutorId);
  if (error) {
    if (/tutor_tratamientos|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de tratamientos del tutor. Ejecutá supabase/chapitas/34_tutor_tratamientos.sql.",
      );
    }
    throw missing(error, "tratamientos tutor") || new Error(error.message);
  }
}

/** Tratamientos activos del tutor (fecha_fin ≥ hoy o de por vida). */
export async function listarTratamientosActivosTutor(tutorId) {
  await desactivarRecordatoriosVencidos(supabase, { tutorId }).catch(() => {});
  const hoy = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("tutor_tratamientos")
    .select(
      "id, tutor_id, mascota_id, paciente_id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo, creado_en",
    )
    .eq("tutor_id", tutorId)
    .eq("activo", true)
    .order("fecha_inicio", { ascending: false });
  if (error) {
    if (/tutor_tratamientos|schema cache|does not exist/i.test(error.message)) return [];
    throw missing(error, "tratamientos tutor") || new Error(error.message);
  }
  return (data ?? [])
    .filter((t) => t.de_por_vida || !t.fecha_fin || t.fecha_fin >= hoy)
    .map((t) => ({ ...t, origen: "tutor" }));
}

/* ---------- Recordatorios cargados por el tutor ---------- */
export async function listarRecordatoriosTutor(tutorId) {
  await desactivarRecordatoriosVencidos(supabase, { tutorId }).catch(() => {});
  const { data, error } = await supabase
    .from("tutor_recordatorios")
    .select(
      "id, tutor_id, mascota_id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, creado_en",
    )
    .eq("tutor_id", tutorId)
    .eq("activo", true)
    .order("fecha_proxima", { ascending: true });
  if (error) {
    if (/tutor_recordatorios|schema cache|does not exist/i.test(error.message)) return [];
    throw missing(error, "recordatorios tutor") || new Error(error.message);
  }
  return (data ?? []).map((r) => ({ ...r, origen: "tutor" }));
}

export async function crearRecordatorioTutor(tutorId, payload) {
  if (!payload?.titulo?.trim()) throw new Error("Indicá un título para el recordatorio.");
  if (!payload?.mascota_id && !payload?.paciente_id) {
    throw new Error("Elegí una mascota.");
  }

  const dePorVida = Boolean(payload.de_por_vida);
  const horarios = (Array.isArray(payload.horarios) ? payload.horarios : [])
    .map((h) => String(h || "").trim().slice(0, 5))
    .filter((h) => /^\d{2}:\d{2}$/.test(h));

  const { data, error } = await supabase
    .from("tutor_recordatorios")
    .insert({
      tutor_id: tutorId,
      mascota_id: payload.mascota_id || null,
      paciente_id: payload.paciente_id || null,
      tipo: payload.tipo || "medicacion",
      titulo: payload.titulo.trim(),
      detalle: payload.detalle?.trim() || null,
      fecha_proxima: dePorVida ? null : payload.fecha_proxima || null,
      de_por_vida: dePorVida,
      horarios,
      activo: true,
    })
    .select(
      "id, tutor_id, mascota_id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, creado_en",
    )
    .single();

  if (error) {
    if (/tutor_recordatorios|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de recordatorios del tutor. Ejecutá supabase/chapitas/35_tutor_recordatorios.sql (y 46_medicacion_horarios.sql).",
      );
    }
    throw missing(error, "recordatorios tutor") || new Error(error.message);
  }
  return { ...data, origen: "tutor" };
}

export async function actualizarRecordatorioTutor(tutorId, recordatorioId, payload) {
  if (!recordatorioId) throw new Error("Falta el recordatorio.");

  const update = {};
  if (payload.tipo !== undefined) update.tipo = payload.tipo || "otro";
  if (payload.titulo !== undefined) {
    const titulo = String(payload.titulo || "").trim();
    if (!titulo) throw new Error("Indicá un título para el recordatorio.");
    update.titulo = titulo;
  }
  if (payload.detalle !== undefined) update.detalle = payload.detalle?.trim() || null;
  if (Object.prototype.hasOwnProperty.call(payload, "mascota_id")) {
    update.mascota_id = payload.mascota_id || null;
  }
  if (Object.prototype.hasOwnProperty.call(payload, "paciente_id")) {
    update.paciente_id = payload.paciente_id || null;
  }

  const tocaFecha =
    payload.de_por_vida !== undefined || payload.fecha_proxima !== undefined;
  if (tocaFecha) {
    const dePorVida = Boolean(payload.de_por_vida);
    if (payload.de_por_vida !== undefined) update.de_por_vida = dePorVida;
    update.fecha_proxima = dePorVida ? null : payload.fecha_proxima || null;
  }

  if (payload.horarios !== undefined) {
    update.horarios = (Array.isArray(payload.horarios) ? payload.horarios : [])
      .map((h) => String(h || "").trim().slice(0, 5))
      .filter((h) => /^\d{2}:\d{2}$/.test(h));
  }
  if (payload.activo !== undefined) update.activo = Boolean(payload.activo);

  if (Object.keys(update).length === 0) {
    throw new Error("No hay cambios para guardar.");
  }

  const { data, error } = await supabase
    .from("tutor_recordatorios")
    .update(update)
    .eq("id", recordatorioId)
    .eq("tutor_id", tutorId)
    .select(
      "id, tutor_id, mascota_id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, creado_en",
    )
    .single();

  if (error) {
    if (/tutor_recordatorios|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de recordatorios del tutor. Ejecutá supabase/chapitas/35_tutor_recordatorios.sql (y 46_medicacion_horarios.sql).",
      );
    }
    throw missing(error, "recordatorios tutor") || new Error(error.message);
  }
  return { ...data, origen: "tutor" };
}

export async function eliminarRecordatorioTutor(tutorId, recordatorioId) {
  const { error } = await supabase
    .from("tutor_recordatorios")
    .delete()
    .eq("id", recordatorioId)
    .eq("tutor_id", tutorId);
  if (error) {
    if (/tutor_recordatorios|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de recordatorios del tutor. Ejecutá supabase/chapitas/35_tutor_recordatorios.sql.",
      );
    }
    throw missing(error, "recordatorios tutor") || new Error(error.message);
  }
}

/* ---------- Historial clínico ---------- */
export async function historialClinicoTutor(tutorId, email) {
  const { mascotas, clientes } = await listarMascotasTutorCompletas(tutorId, email);
  const chapitaIds = [...new Set(mascotas.map((m) => m.chapita_id).filter(Boolean))];
  const seedPacienteIds = [
    ...new Set(mascotas.map((m) => m.paciente_clinico_id).filter(Boolean)),
  ];

  // Todas las fichas clínicas de las chapitas del tutor (todas las clínicas).
  let pacienteIds = seedPacienteIds;
  /** @type {Map<string, { key: string, nombre: string }>} */
  const metaPorPaciente = new Map();
  const nombrePorChapita = new Map(
    mascotas.filter((m) => m.chapita_id).map((m) => [m.chapita_id, m.nombre]),
  );

  for (const m of mascotas) {
    if (m.paciente_clinico_id) {
      metaPorPaciente.set(m.paciente_clinico_id, {
        key: m.chapita_id || m.paciente_clinico_id,
        nombre: m.nombre,
      });
    }
  }

  if (chapitaIds.length) {
    const orFilter = chapitaIds
      .map((c) => `mascota_chapita_id.eq.${c},chapita_codigo.eq.${c}`)
      .join(",");
    const { data: related, error: relatedError } = await supabase
      .from("clinica_pacientes")
      .select("id, nombre, mascota_chapita_id, chapita_codigo")
      .or(orFilter);
    if (relatedError) {
      throw missing(relatedError, "pacientes") || new Error(relatedError.message);
    }
    for (const p of related || []) {
      const chapita = p.mascota_chapita_id || p.chapita_codigo || null;
      metaPorPaciente.set(p.id, {
        key: chapita || p.id,
        nombre: nombrePorChapita.get(chapita) || p.nombre || "Mascota",
      });
    }
    pacienteIds = [
      ...new Set([
        ...seedPacienteIds,
        ...(related || []).map((p) => p.id),
      ]),
    ];
  }

  function tagMascota(row, { mascotaId = null } = {}) {
    const fromPaciente = row?.paciente_id ? metaPorPaciente.get(row.paciente_id) : null;
    const key =
      mascotaId ||
      fromPaciente?.key ||
      row?.clinica_pacientes?.nombre ||
      "mascota";
    const nombre =
      (mascotaId && nombrePorChapita.get(mascotaId)) ||
      fromPaciente?.nombre ||
      row?.clinica_pacientes?.nombre ||
      "Mascota";
    return {
      ...row,
      mascota_key: key,
      mascota_nombre: nombre,
      clinica_pacientes: {
        ...(row?.clinica_pacientes || {}),
        nombre,
      },
    };
  }

  const empty = {
    mascotas,
    clientes,
    consultas: [],
    vacunas: [],
    desparasitaciones: [],
    archivos: [],
    recordatorios: [],
  };

  const tutorVacunasPromise = listarVacunasTutor(tutorId);
  const tutorRecordatoriosPromise = listarRecordatoriosTutor(tutorId);

  function mapTutorRecordatorio(r) {
    return tagMascota(
      {
        ...r,
        clinica_pacientes: {
          nombre: nombrePorChapita.get(r.mascota_id) || "Mascota",
        },
      },
      { mascotaId: r.mascota_id },
    );
  }

  if (!pacienteIds.length) {
    const [tutorVacunas, tutorRecordatorios] = await Promise.all([
      tutorVacunasPromise,
      tutorRecordatoriosPromise,
    ]);
    return {
      ...empty,
      vacunas: tutorVacunas.map((v) =>
        tagMascota(
          {
            ...v,
            clinica_pacientes: { nombre: nombrePorChapita.get(v.mascota_id) || "Mascota" },
          },
          { mascotaId: v.mascota_id },
        ),
      ),
      recordatorios: (tutorRecordatorios || []).map(mapTutorRecordatorio),
    };
  }

  const [
    consultas,
    vacunas,
    desparasitaciones,
    archivos,
    recordatorios,
    tutorVacunas,
    tutorRecordatorios,
  ] = await Promise.all([
    run(
      supabase
        .from("clinica_consultas")
        .select(
          "id, paciente_id, clinica_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, cerrada, firmado_por, clinica_pacientes(id, nombre, especie, raza, foto_url), clinica_veterinarios(id, nombre), clinicas(id, nombre)",
        )
        .in("paciente_id", pacienteIds)
        .order("fecha", { ascending: false }),
      "consultas",
    ),
    run(
      supabase
        .from("clinica_vacunas")
        .select("id, paciente_id, nombre, fecha, proxima_fecha, notas, clinica_pacientes(nombre)")
        .in("paciente_id", pacienteIds)
        .order("fecha", { ascending: false }),
      "vacunas",
    ),
    run(
      supabase
        .from("clinica_desparasitaciones")
        .select("id, paciente_id, producto, tipo, fecha, proxima_fecha, notas, clinica_pacientes(nombre)")
        .in("paciente_id", pacienteIds)
        .order("fecha", { ascending: false }),
      "desparasitaciones",
    ),
    run(
      supabase
        .from("clinica_archivos")
        .select(
          "id, paciente_id, consulta_id, nombre, tipo, url, creado_en, clinica_pacientes(nombre)",
        )
        .in("paciente_id", pacienteIds)
        .order("creado_en", { ascending: false }),
      "archivos",
    ),
    run(
      supabase
        .from("clinica_recordatorios")
        .select(
          "id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, clinica_pacientes(nombre)",
        )
        .in("paciente_id", pacienteIds)
        .eq("activo", true)
        .order("fecha_proxima", { ascending: true }),
      "recordatorios",
    ),
    tutorVacunasPromise,
    tutorRecordatoriosPromise,
  ]);

  const vacunasTutorFiltradas = (tutorVacunas || [])
    .filter(
      (v) =>
        (v.mascota_id && chapitaIds.includes(v.mascota_id)) ||
        (v.paciente_id && pacienteIds.includes(v.paciente_id)),
    )
    .map((v) => tagMascota(v, { mascotaId: v.mascota_id }));

  const vacunasMerged = [
    ...(vacunas ?? []).map((v) => tagMascota(v)),
    ...vacunasTutorFiltradas,
  ].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

  const recordatoriosTutorFiltrados = (tutorRecordatorios || [])
    .filter(
      (r) =>
        (r.mascota_id && (chapitaIds.includes(r.mascota_id) || nombrePorChapita.has(r.mascota_id))) ||
        (r.paciente_id && pacienteIds.includes(r.paciente_id)) ||
        r.mascota_id,
    )
    .map(mapTutorRecordatorio);

  const recordatoriosMerged = [
    ...(recordatorios ?? []).map((r) => tagMascota({ ...r, origen: "clinica" })),
    ...recordatoriosTutorFiltrados,
  ].sort((a, b) => {
    const da = a.fecha_proxima ? new Date(a.fecha_proxima) : new Date(8640000000000000);
    const db = b.fecha_proxima ? new Date(b.fecha_proxima) : new Date(8640000000000000);
    return da - db;
  });

  return {
    mascotas,
    clientes,
    consultas: (consultas ?? []).map((c) => tagMascota(c)),
    vacunas: vacunasMerged,
    desparasitaciones: (desparasitaciones ?? []).map((d) => tagMascota(d)),
    archivos: (archivos ?? []).map((a) => tagMascota(a)),
    recordatorios: recordatoriosMerged,
  };
}

export function buildHistorialText({ tutor, consultas, vacunas, desparasitaciones, archivos }) {
  const lines = [];
  lines.push("HISTORIAL CLÍNICO — Aguará App");
  lines.push(`Tutor: ${tutor?.nombre_completo || "—"} (${tutor?.email || "—"})`);
  lines.push(`Generado: ${formatDateTime(new Date())}`);
  lines.push("");
  lines.push("=== CONSULTAS ===");
  if (!consultas?.length) lines.push("Sin consultas.");
  for (const c of consultas || []) {
    lines.push(`- ${formatDateTime(c.fecha)} · ${c.clinica_pacientes?.nombre || "Mascota"}`);
    lines.push(`  Motivo: ${c.motivo || "—"}`);
    lines.push(`  Diagnóstico: ${c.diagnostico || "—"}`);
    lines.push(`  Tratamiento: ${c.tratamiento || "—"}`);
    lines.push(`  Medicación: ${c.medicacion || "—"}`);
    lines.push("");
  }
  lines.push("=== VACUNAS ===");
  if (!vacunas?.length) lines.push("Sin vacunas.");
  for (const v of vacunas || []) {
    lines.push(
      `- ${v.clinica_pacientes?.nombre || "Mascota"} · ${v.nombre} · ${formatDate(v.fecha)}${v.proxima_fecha ? ` · próxima ${formatDate(v.proxima_fecha)}` : ""}`,
    );
  }
  lines.push("");
  lines.push("=== DESPARASITACIONES ===");
  if (!desparasitaciones?.length) lines.push("Sin registros.");
  for (const d of desparasitaciones || []) {
    lines.push(
      `- ${d.clinica_pacientes?.nombre || "Mascota"} · ${d.producto} · ${formatDate(d.fecha)}${d.proxima_fecha ? ` · próxima ${formatDate(d.proxima_fecha)}` : ""}`,
    );
  }
  lines.push("");
  lines.push("=== ARCHIVOS ===");
  if (!archivos?.length) lines.push("Sin archivos.");
  for (const a of archivos || []) {
    lines.push(`- ${a.nombre} (${a.tipo}) · ${a.url}`);
  }
  return lines.join("\n");
}

export function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Cambios de perfil propuestos por clínicas ---------- */
const SOLICITUD_SELECT =
  "id, clinica_id, cliente_id, tutor_id, datos_anteriores, datos_propuestos, estado, creado_en, resuelto_en, clinicas(id, nombre, ciudad, logo_url)";

const TIPOS_NOTIF_CITA_TUTOR = ["cita_confirmada", "cita_cancelada", "cita_reprogramada"];
const archivoNotifCitasEnCurso = new Map();

/** Evita disparar el mismo archivo en paralelo (banner + campanita). */
function programarArchivoNotificacionesTutorCitasVencidas(tutorId) {
  if (!tutorId) return;
  if (archivoNotifCitasEnCurso.has(tutorId)) return;
  const pending = archivarNotificacionesTutorCitasVencidas(tutorId)
    .catch((err) => {
      console.error(err);
    })
    .finally(() => {
      archivoNotifCitasEnCurso.delete(tutorId);
    });
  archivoNotifCitasEnCurso.set(tutorId, pending);
}

/** Elimina avisos de turnos cuyo día calendario ya terminó. */
export async function archivarNotificacionesTutorCitasVencidas(tutorId) {
  if (!tutorId) return;
  let query = supabase
    .from("tutor_notificaciones")
    .select("id, tipo, cita_id, creado_en")
    .eq("tutor_id", tutorId)
    .in("tipo", TIPOS_NOTIF_CITA_TUTOR)
    .limit(100);
  let { data: notifs, error } = await query;
  if (error && /cita_id|schema cache|does not exist/i.test(error.message || "")) {
    // Sin columna cita_id: borrar confirmaciones/reprogramaciones de hace > 2 días.
    const cutoff = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const legacy = await supabase
      .from("tutor_notificaciones")
      .select("id, tipo, creado_en")
      .eq("tutor_id", tutorId)
      .in("tipo", ["cita_confirmada", "cita_reprogramada"])
      .lt("creado_en", cutoff)
      .limit(100);
    if (legacy.error) return;
    const ids = (legacy.data || []).map((n) => n.id);
    if (!ids.length) return;
    await supabase.from("tutor_notificaciones").delete().in("id", ids);
    return;
  }
  if (error) {
    if (/tutor_notificaciones|schema cache|does not exist/i.test(error.message || "")) return;
    console.error(error);
    return;
  }

  const withCita = (notifs || []).filter((n) => n.cita_id);
  const withoutCita = (notifs || []).filter((n) => !n.cita_id);
  const vencidas = [];

  if (withCita.length) {
    const citaIds = [...new Set(withCita.map((n) => n.cita_id))];
    const { data: citas } = await supabase
      .from("clinica_citas")
      .select("id, inicio, fin, estado")
      .in("id", citaIds);
    const byId = new Map((citas || []).map((c) => [c.id, c]));
    for (const n of withCita) {
      if (esNotificacionCitaVencida(byId.get(n.cita_id) || null)) vencidas.push(n.id);
    }
  }

  // Legacy sin cita_id: confirmaciones viejas (>2 días) se eliminan.
  const cutoffMs = Date.now() - 2 * 24 * 60 * 60 * 1000;
  for (const n of withoutCita) {
    if (n.tipo === "cita_cancelada") continue;
    if (n.creado_en && new Date(n.creado_en).getTime() < cutoffMs) vencidas.push(n.id);
  }

  if (!vencidas.length) return;
  const { error: delError } = await supabase
    .from("tutor_notificaciones")
    .delete()
    .in("id", vencidas);
  if (delError && !/tutor_notificaciones|schema cache|does not exist/i.test(delError.message || "")) {
    console.error(delError);
  }
}

export async function listarNotificacionesTutor(tutorId, { soloNoLeidas = false } = {}) {
  // El archivo corre en segundo plano: el aviso de cancelación tiene que listarse ya.
  programarArchivoNotificacionesTutorCitasVencidas(tutorId);
  let query = supabase
    .from("tutor_notificaciones")
    .select(
      "id, tipo, titulo, mensaje, solicitud_id, cita_id, escaneo_id, mascota_id, maps_url, leida, creado_en",
    )
    .eq("tutor_id", tutorId)
    .order("creado_en", { ascending: false })
    .limit(30);
  if (soloNoLeidas) query = query.eq("leida", false);
  let { data, error } = await query;
  if (
    error &&
    /escaneo_id|mascota_id|maps_url|cita_id|schema cache|does not exist/i.test(
      error.message || "",
    )
  ) {
    query = supabase
      .from("tutor_notificaciones")
      .select("id, tipo, titulo, mensaje, solicitud_id, leida, creado_en")
      .eq("tutor_id", tutorId)
      .order("creado_en", { ascending: false })
      .limit(30);
    if (soloNoLeidas) query = query.eq("leida", false);
    ({ data, error } = await query);
  }
  if (error) {
    if (/tutor_notificaciones|schema cache|does not exist/i.test(error.message)) return [];
    throw missing(error, "notificaciones tutor") || new Error(error.message);
  }
  return data ?? [];
}

export async function marcarNotificacionTutorLeida(id) {
  if (!id) return;
  const { error } = await supabase
    .from("tutor_notificaciones")
    .update({ leida: true })
    .eq("id", id);
  if (error && !/tutor_notificaciones|schema cache|does not exist/i.test(error.message || "")) {
    throw missing(error, "notificaciones tutor") || new Error(error.message);
  }
}

export async function marcarNotificacionesTutorLeidas(
  tutorId,
  { soloTiposCita = false, soloTiposEscaneo = false, soloOtras = false } = {},
) {
  const tiposCita = ["cita_confirmada", "cita_cancelada", "cita_reprogramada"];
  const tiposEscaneo = ["qr_escaneo"];

  if (soloOtras) {
    const { data, error: listError } = await supabase
      .from("tutor_notificaciones")
      .select("id, tipo")
      .eq("tutor_id", tutorId)
      .eq("leida", false);
    if (listError) {
      if (/tutor_notificaciones|schema cache|does not exist/i.test(listError.message || "")) {
        return;
      }
      throw missing(listError, "notificaciones tutor") || new Error(listError.message);
    }
    const exclude = new Set([...tiposCita, ...tiposEscaneo]);
    const ids = (data || []).filter((n) => !exclude.has(n.tipo)).map((n) => n.id);
    if (!ids.length) return;
    const { error } = await supabase
      .from("tutor_notificaciones")
      .update({ leida: true })
      .in("id", ids);
    if (error && !/tutor_notificaciones|schema cache|does not exist/i.test(error.message || "")) {
      throw missing(error, "notificaciones tutor") || new Error(error.message);
    }
    return;
  }

  let query = supabase
    .from("tutor_notificaciones")
    .update({ leida: true })
    .eq("tutor_id", tutorId)
    .eq("leida", false);
  if (soloTiposCita) {
    query = query.in("tipo", tiposCita);
  } else if (soloTiposEscaneo) {
    query = query.in("tipo", tiposEscaneo);
  }
  const { error } = await query;
  if (error && !/tutor_notificaciones|schema cache|does not exist/i.test(error.message || "")) {
    throw missing(error, "notificaciones tutor") || new Error(error.message);
  }
}

export async function listarEscaneosMascota(mascotaId, { limit = 20 } = {}) {
  if (!mascotaId) return [];
  const { data, error } = await supabase
    .from("chapita_escaneos")
    .select(
      "id, mascota_id, tutor_id, ciudad, region, pais, latitud, longitud, ubicacion_label, maps_url, fuente_geo, creado_en",
    )
    .eq("mascota_id", mascotaId)
    .order("creado_en", { ascending: false })
    .limit(limit);
  if (error) {
    if (/chapita_escaneos|schema cache|does not exist/i.test(error.message || "")) return [];
    throw missing(error, "escaneos") || new Error(error.message);
  }
  return data ?? [];
}

export async function getEscaneoById(escaneoId) {
  if (!escaneoId) return null;
  const { data, error } = await supabase
    .from("chapita_escaneos")
    .select(
      "id, mascota_id, tutor_id, ciudad, region, pais, latitud, longitud, ubicacion_label, maps_url, fuente_geo, creado_en",
    )
    .eq("id", escaneoId)
    .maybeSingle();
  if (error) {
    if (/chapita_escaneos|schema cache|does not exist/i.test(error.message || "")) return null;
    throw missing(error, "escaneos") || new Error(error.message);
  }
  return data;
}

export async function listarEscaneosTutor(tutorId, { limit = 20 } = {}) {
  if (!tutorId) return [];
  const { data, error } = await supabase
    .from("chapita_escaneos")
    .select(
      "id, mascota_id, tutor_id, ciudad, region, pais, latitud, longitud, ubicacion_label, maps_url, fuente_geo, creado_en",
    )
    .eq("tutor_id", tutorId)
    .order("creado_en", { ascending: false })
    .limit(limit);
  if (error) {
    if (/chapita_escaneos|schema cache|does not exist/i.test(error.message || "")) return [];
    throw missing(error, "escaneos") || new Error(error.message);
  }
  return data ?? [];
}

export async function listarSolicitudesPerfilTutor(tutorId, { soloPendientes = true } = {}) {
  let query = supabase
    .from("tutor_perfil_solicitudes")
    .select(SOLICITUD_SELECT)
    .eq("tutor_id", tutorId)
    .order("creado_en", { ascending: false });
  if (soloPendientes) query = query.eq("estado", "pendiente");
  const { data, error } = await query;
  if (error) {
    if (/tutor_perfil_solicitudes|schema cache|does not exist/i.test(error.message)) return [];
    throw missing(error, "solicitudes perfil") || new Error(error.message);
  }
  return data ?? [];
}

async function marcarNotificacionesSolicitudLeidas(solicitudId) {
  if (!solicitudId) return;
  await supabase
    .from("tutor_notificaciones")
    .update({ leida: true })
    .eq("solicitud_id", solicitudId);
}

export async function aceptarCambioPerfilTutor(tutorId, solicitudId) {
  const { data: solicitud, error } = await supabase
    .from("tutor_perfil_solicitudes")
    .select(SOLICITUD_SELECT)
    .eq("id", solicitudId)
    .eq("tutor_id", tutorId)
    .eq("estado", "pendiente")
    .single();
  if (error || !solicitud) {
    if (/tutor_perfil_solicitudes|schema cache|does not exist/i.test(error?.message || "")) {
      throw new Error(
        "Falta esquema de cambios de perfil. Ejecutá supabase/chapitas/18_tutor_cambio_perfil.sql.",
      );
    }
    throw new Error("La solicitud ya no está pendiente.");
  }

  const propuesto = solicitud.datos_propuestos || {};
  const tutorUpdated = await run(
    supabase
      .from("tutores")
      .update({
        nombre_completo: String(propuesto.nombre_completo || "").trim(),
        telefono: String(propuesto.telefono || "").trim(),
        telefono_secundario: propuesto.telefono_secundario
          ? String(propuesto.telefono_secundario).trim()
          : null,
        direccion: propuesto.direccion ? String(propuesto.direccion).trim() : null,
      })
      .eq("id", tutorId)
      .select(
        "id, nombre_completo, email, telefono, telefono_secundario, direccion, clinica_preferida_id",
      )
      .single(),
    "tutores",
  );

  // Sincronizar cliente(s) vinculados al tutor (al menos el de la solicitud)
  const syncPayload = {
    nombre_completo: tutorUpdated.nombre_completo,
    telefono: tutorUpdated.telefono,
    telefono_secundario: tutorUpdated.telefono_secundario,
    direccion: tutorUpdated.direccion,
  };
  if (solicitud.cliente_id) {
    await supabase.from("clinica_clientes").update(syncPayload).eq("id", solicitud.cliente_id);
  }
  await supabase.from("clinica_clientes").update(syncPayload).eq("tutor_id", tutorId);
  await propagarContactoTutorAMascotas(tutorId, tutorUpdated);

  await supabase
    .from("tutor_perfil_solicitudes")
    .update({ estado: "aceptada", resuelto_en: new Date().toISOString() })
    .eq("id", solicitudId);

  await marcarNotificacionesSolicitudLeidas(solicitudId);
  return tutorUpdated;
}

/* ---------- Compartir perfil con clínicas ---------- */
export async function listarSolicitudesCompartirTutor(tutorId, { soloPendientes = true } = {}) {
  let query = supabase
    .from("tutor_compartir_clinica")
    .select(
      "id, clinica_id, tutor_id, estado, mensaje, creado_en, resuelto_en, mascota_id, clinicas(id, nombre, ciudad, logo_url)",
    )
    .eq("tutor_id", tutorId)
    .order("creado_en", { ascending: false });
  if (soloPendientes) query = query.eq("estado", "pendiente");
  const { data, error } = await query;
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) return [];
    // Compat sin columna mascota_id
    if (/mascota_id|schema cache|does not exist/i.test(error.message)) {
      let q2 = supabase
        .from("tutor_compartir_clinica")
        .select(
          "id, clinica_id, tutor_id, estado, mensaje, creado_en, resuelto_en, clinicas(id, nombre, ciudad, logo_url)",
        )
        .eq("tutor_id", tutorId)
        .order("creado_en", { ascending: false });
      if (soloPendientes) q2 = q2.eq("estado", "pendiente");
      const legacy = await q2;
      if (legacy.error) {
        if (/tutor_compartir_clinica|schema cache|does not exist/i.test(legacy.error.message)) {
          return [];
        }
        throw missing(legacy.error, "compartir perfil") || new Error(legacy.error.message);
      }
      return (legacy.data ?? []).map((r) => ({ ...r, mascota_id: null }));
    }
    throw missing(error, "compartir perfil") || new Error(error.message);
  }
  return data ?? [];
}

/** ¿El tutor ya autorizó HC a esta clínica? */
export async function tutorTienePermisoHcConClinica(tutorId, clinicaId) {
  if (!tutorId || !clinicaId) return false;
  const { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .select("id")
    .eq("clinica_id", clinicaId)
    .eq("tutor_id", tutorId)
    .eq("estado", "aceptada")
    .maybeSingle();
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
      return false;
    }
    throw missing(error, "compartir perfil") || new Error(error.message);
  }
  return Boolean(data);
}

/**
 * Otorga (o reactiva) el permiso de HC a una clínica, iniciado por el tutor
 * (p. ej. al sacar un turno). No requiere solicitud previa.
 */
export async function otorgarCompartirHcTutor({
  tutorId,
  clinicaId,
  mascotaId,
  mensaje = "Autorizado al sacar turno",
}) {
  if (!tutorId || !clinicaId) {
    throw new Error("Faltan datos de clínica o tutor para compartir el historial.");
  }
  if (!mascotaId) {
    throw new Error(
      "Para compartir el historial necesitás una mascota con identificador QR vinculado.",
    );
  }

  const { data: existing, error: findError } = await supabase
    .from("tutor_compartir_clinica")
    .select("id, estado, mascota_id")
    .eq("clinica_id", clinicaId)
    .eq("tutor_id", tutorId)
    .maybeSingle();

  if (findError) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(findError.message)) {
      throw new Error(
        "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
      );
    }
    throw missing(findError, "compartir perfil") || new Error(findError.message);
  }

  const payloadFull = {
    estado: "aceptada",
    resuelto_en: new Date().toISOString(),
    mascota_id: mascotaId,
    mensaje: mensaje || null,
  };

  let row = null;

  if (existing?.id) {
    let { data, error } = await supabase
      .from("tutor_compartir_clinica")
      .update(payloadFull)
      .eq("id", existing.id)
      .eq("tutor_id", tutorId)
      .select("id, clinica_id, estado, mascota_id")
      .single();

    if (error && /mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      ({ data, error } = await supabase
        .from("tutor_compartir_clinica")
        .update({
          estado: "aceptada",
          resuelto_en: payloadFull.resuelto_en,
          mensaje: payloadFull.mensaje,
        })
        .eq("id", existing.id)
        .eq("tutor_id", tutorId)
        .select("id, clinica_id, estado")
        .single());
    }
    if (error) throw missing(error, "compartir perfil") || new Error(error.message);
    row = data;
  } else {
    let { data, error } = await supabase
      .from("tutor_compartir_clinica")
      .insert({
        clinica_id: clinicaId,
        tutor_id: tutorId,
        ...payloadFull,
      })
      .select("id, clinica_id, estado, mascota_id")
      .single();

    if (error && /mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      ({ data, error } = await supabase
        .from("tutor_compartir_clinica")
        .insert({
          clinica_id: clinicaId,
          tutor_id: tutorId,
          estado: "aceptada",
          resuelto_en: payloadFull.resuelto_en,
          mensaje: payloadFull.mensaje,
        })
        .select("id, clinica_id, estado")
        .single());
    }
    if (error) {
      if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message || "")) {
        throw new Error(
          "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
        );
      }
      throw missing(error, "compartir perfil") || new Error(error.message);
    }
    row = data;
  }

  try {
    await sincronizarMascotaCompartidaEnClinica({
      clinicaId,
      tutorId,
      mascotaId,
    });
  } catch (syncError) {
    console.error("No se pudo sincronizar la mascota al otorgar HC:", syncError);
  }

  return row;
}

/** Permisos activos (y recientes) para ver/gestionar HC compartida con clínicas. */
export async function listarPermisosHcTutor(tutorId) {
  const rows = await listarSolicitudesCompartirTutor(tutorId, { soloPendientes: false });
  const activos = rows.filter((r) => r.estado === "aceptada");
  const mascotaIds = [...new Set(activos.map((r) => r.mascota_id).filter(Boolean))];
  let nombres = new Map();
  if (mascotaIds.length) {
    const { data: mascotas } = await supabase
      .from("mascotas")
      .select("id, nombre_mascota")
      .in("id", mascotaIds);
    nombres = new Map((mascotas || []).map((m) => [m.id, m.nombre_mascota]));
  }
  return activos.map((r) => ({
    ...r,
    mascota_nombre: r.mascota_id ? nombres.get(r.mascota_id) || null : null,
  }));
}

/**
 * Clínicas de cabecera elegidas por el tutor para cada mascota.
 * No es el mismo permiso que compartir HC, pero aparece en Permisos para transparencia.
 */
export async function listarClinicasCabeceraTutor(tutorId) {
  if (!tutorId) return [];
  let { data, error } = await supabase
    .from("mascotas")
    .select(
      "id, nombre_mascota, nro_sistema, clinica_cabecera_id, clinicas:clinica_cabecera_id(id, nombre, ciudad)",
    )
    .eq("tutor_id", tutorId)
    .not("clinica_cabecera_id", "is", null)
    .order("nombre_mascota");
  if (error && /clinica_cabecera|schema cache|does not exist/i.test(error.message || "")) {
    return [];
  }
  if (error && /clinicas|embed|relationship/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("mascotas")
      .select("id, nombre_mascota, nro_sistema, clinica_cabecera_id")
      .eq("tutor_id", tutorId)
      .not("clinica_cabecera_id", "is", null)
      .order("nombre_mascota"));
    if (error) {
      if (/clinica_cabecera|schema cache|does not exist/i.test(error.message || "")) return [];
      throw missing(error, "mascotas") || new Error(error.message);
    }
    const clinicaIds = [
      ...new Set((data || []).map((m) => m.clinica_cabecera_id).filter(Boolean)),
    ];
    let clinicasById = new Map();
    if (clinicaIds.length) {
      const { data: clinicas } = await supabase
        .from("clinicas")
        .select("id, nombre, ciudad")
        .in("id", clinicaIds);
      clinicasById = new Map((clinicas || []).map((c) => [c.id, c]));
    }
    return (data || []).map((m) => ({
      id: `cabecera:${m.id}`,
      tipo: "cabecera",
      mascota_id: m.id,
      mascota_nombre: m.nombre_mascota,
      nro_sistema: m.nro_sistema || null,
      clinica_id: m.clinica_cabecera_id,
      clinicas: clinicasById.get(m.clinica_cabecera_id) || null,
    }));
  }
  if (error) throw missing(error, "mascotas") || new Error(error.message);

  return (data || []).map((m) => ({
    id: `cabecera:${m.id}`,
    tipo: "cabecera",
    mascota_id: m.id,
    mascota_nombre: m.nombre_mascota,
    nro_sistema: m.nro_sistema || null,
    clinica_id: m.clinica_cabecera_id,
    clinicas: m.clinicas || null,
  }));
}

/**
 * Quita la clínica de cabecera de una mascota del tutor.
 * Si no hay permiso HC activo con esa clínica, también la oculta de su gestión.
 */
export async function quitarClinicaCabeceraTutor(tutorId, mascotaId) {
  if (!tutorId || !mascotaId) throw new Error("Faltan datos para quitar la cabecera.");

  const { data: mascota, error: readError } = await supabase
    .from("mascotas")
    .select("id, tutor_id, clinica_cabecera_id")
    .eq("id", mascotaId)
    .eq("tutor_id", tutorId)
    .maybeSingle();
  if (readError) {
    if (/clinica_cabecera|schema cache|does not exist/i.test(readError.message || "")) {
      throw new Error("No está disponible la clínica de cabecera en este entorno.");
    }
    throw missing(readError, "mascotas") || new Error(readError.message);
  }
  if (!mascota) throw new Error("No encontramos esa mascota.");
  const clinicaId = mascota.clinica_cabecera_id;
  if (!clinicaId) throw new Error("Esa mascota no tiene clínica de cabecera.");

  const { error } = await supabase
    .from("mascotas")
    .update({
      clinica_cabecera_id: null,
      clinica_ref_nombre: null,
      clinica_ref_direccion: null,
      clinica_ref_telefono: null,
    })
    .eq("id", mascotaId)
    .eq("tutor_id", tutorId);
  if (error) {
    if (/clinica_ref_|clinica_cabecera/i.test(error.message || "")) {
      const { error: fallbackError } = await supabase
        .from("mascotas")
        .update({ clinica_cabecera_id: null })
        .eq("id", mascotaId)
        .eq("tutor_id", tutorId);
      if (fallbackError) {
        throw missing(fallbackError, "mascotas") || new Error(fallbackError.message);
      }
    } else {
      throw missing(error, "mascotas") || new Error(error.message);
    }
  }

  // Si no hay compartir HC aceptado para esa mascota+clínica, ocultar de gestión.
  try {
    const { data: share } = await supabase
      .from("tutor_compartir_clinica")
      .select("id, estado")
      .eq("tutor_id", tutorId)
      .eq("clinica_id", clinicaId)
      .eq("mascota_id", mascotaId)
      .eq("estado", "aceptada")
      .maybeSingle();
    if (!share) {
      await desactivarPacienteCompartidoEnClinica(clinicaId, mascotaId);
    }
  } catch (hideError) {
    console.error("No se pudo ocultar la mascota en la clínica tras quitar cabecera:", hideError);
  }

  return { ok: true, mascota_id: mascotaId, clinica_id: clinicaId };
}

/**
 * Quita el permiso de compartir HC con una clínica.
 * El tutor conserva las historias. La clínica mantiene la ficha y solo ve
 * las HC generadas en su clínica; el paciente queda como “sin permiso”.
 */
export async function revocarCompartirHcTutor(tutorId, shareId) {
  let { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .update({ estado: "revocada", resuelto_en: new Date().toISOString() })
    .eq("id", shareId)
    .eq("tutor_id", tutorId)
    .eq("estado", "aceptada")
    .select("id, clinica_id, estado, mascota_id")
    .maybeSingle();
  if (error && /mascota_id|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("tutor_compartir_clinica")
      .update({ estado: "revocada", resuelto_en: new Date().toISOString() })
      .eq("id", shareId)
      .eq("tutor_id", tutorId)
      .eq("estado", "aceptada")
      .select("id, clinica_id, estado")
      .maybeSingle());
  }
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
      );
    }
    if (/revocada|check constraint/i.test(error.message || "")) {
      throw new Error(
        "No se pudo revocar. Verificá que el esquema permita el estado “revocada” (21_tutor_compartir_clinica.sql).",
      );
    }
    throw missing(error, "compartir perfil") || new Error(error.message);
  }
  if (!data) throw new Error("Ese permiso ya no está activo.");

  return data;
}

export async function aceptarCompartirPerfilTutor(tutorId, solicitudId, mascotaId) {
  if (!mascotaId) {
    throw new Error("Elegí qué mascota autorizás a compartir con la clínica.");
  }

  const { data: pendiente, error: pendienteError } = await supabase
    .from("tutor_compartir_clinica")
    .select("id, mascota_id, estado")
    .eq("id", solicitudId)
    .eq("tutor_id", tutorId)
    .eq("estado", "pendiente")
    .maybeSingle();

  if (
    pendienteError &&
    !/mascota_id|schema cache|does not exist|tutor_compartir_clinica/i.test(
      pendienteError.message || "",
    )
  ) {
    throw missing(pendienteError, "compartir perfil") || new Error(pendienteError.message);
  }
  if (!pendiente && !pendienteError) {
    throw new Error("La solicitud ya no está pendiente.");
  }
  if (
    pendiente?.mascota_id &&
    String(pendiente.mascota_id) !== String(mascotaId)
  ) {
    throw new Error(
      "La clínica pidió acceso a una mascota concreta. Solo podés autorizar esa mascota.",
    );
  }

  const payload = {
    estado: "aceptada",
    resuelto_en: new Date().toISOString(),
    mascota_id: mascotaId,
  };

  let { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .update(payload)
    .eq("id", solicitudId)
    .eq("tutor_id", tutorId)
    .eq("estado", "pendiente")
    .select("id, clinica_id, estado, mascota_id")
    .maybeSingle();

  // Compat: si aún no corrieron 26_compartir_mascota.sql
  if (error && /mascota_id|schema cache|does not exist/i.test(error.message)) {
    ({ data, error } = await supabase
      .from("tutor_compartir_clinica")
      .update({ estado: "aceptada", resuelto_en: new Date().toISOString() })
      .eq("id", solicitudId)
      .eq("tutor_id", tutorId)
      .eq("estado", "pendiente")
      .select("id, clinica_id, estado")
      .maybeSingle());
  }

  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
      );
    }
    throw missing(error, "compartir perfil") || new Error(error.message);
  }
  if (!data) throw new Error("La solicitud ya no está pendiente.");

  try {
    await sincronizarMascotaCompartidaEnClinica({
      clinicaId: data.clinica_id,
      tutorId,
      mascotaId,
    });
  } catch (syncError) {
    console.error("No se pudo dar de alta la mascota compartida como paciente:", syncError);
  }

  return data;
}

export async function rechazarCompartirPerfilTutor(tutorId, solicitudId) {
  const { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .update({ estado: "rechazada", resuelto_en: new Date().toISOString() })
    .eq("id", solicitudId)
    .eq("tutor_id", tutorId)
    .eq("estado", "pendiente")
    .select("id")
    .maybeSingle();
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
      );
    }
    throw missing(error, "compartir perfil") || new Error(error.message);
  }
  if (!data) throw new Error("La solicitud ya no está pendiente.");
  return data;
}

export async function rechazarCambioPerfilTutor(tutorId, solicitudId) {
  const { data, error } = await supabase
    .from("tutor_perfil_solicitudes")
    .update({ estado: "rechazada", resuelto_en: new Date().toISOString() })
    .eq("id", solicitudId)
    .eq("tutor_id", tutorId)
    .eq("estado", "pendiente")
    .select("id")
    .maybeSingle();
  if (error) {
    if (/tutor_perfil_solicitudes|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta esquema de cambios de perfil. Ejecutá supabase/chapitas/18_tutor_cambio_perfil.sql.",
      );
    }
    throw missing(error, "solicitudes perfil") || new Error(error.message);
  }
  if (!data) throw new Error("La solicitud ya no está pendiente.");
  await marcarNotificacionesSolicitudLeidas(solicitudId);
  return data;
}

export function buildConsultaText(consulta) {
  return [
    "CONSULTA CLÍNICA — Aguará App",
    `Fecha: ${formatDateTime(consulta.fecha)}`,
    `Mascota: ${consulta.clinica_pacientes?.nombre || "—"}`,
    `Motivo: ${consulta.motivo || "—"}`,
    `Diagnóstico: ${consulta.diagnostico || "—"}`,
    `Tratamiento: ${consulta.tratamiento || "—"}`,
    `Medicación: ${consulta.medicacion || "—"}`,
    `Observaciones: ${consulta.observaciones || "—"}`,
    `Firmado por: ${consulta.firmado_por || "—"}`,
  ].join("\n");
}

/* ---------- Acceso a mascota entre tutores (Red Aguará) ---------- */

export async function solicitarAccesoMascotaTutor({
  solicitanteTutorId,
  solicitanteNombre,
  mascotaId,
  mensaje,
}) {
  if (!solicitanteTutorId || !mascotaId) {
    throw new Error("Faltan datos para pedir acceso.");
  }

  const { data: mascota, error: mascotaError } = await supabase
    .from("mascotas")
    .select("id, nombre_mascota, tutor_id")
    .eq("id", mascotaId)
    .maybeSingle();
  if (mascotaError) {
    throw missing(mascotaError, "mascotas") || new Error(mascotaError.message);
  }
  if (!mascota) throw new Error("No encontramos esa mascota en Aguará.");
  if (!mascota.tutor_id) {
    throw new Error("Esa mascota todavía no tiene un tutor titular en Aguará.");
  }
  if (String(mascota.tutor_id) === String(solicitanteTutorId)) {
    throw new Error("Esa mascota ya está en tu cuenta.");
  }

  const { data: yaAcceso } = await supabase
    .from("mascota_tutores_acceso")
    .select("mascota_id")
    .eq("mascota_id", mascotaId)
    .eq("tutor_id", solicitanteTutorId)
    .maybeSingle();
  if (yaAcceso) {
    throw new Error("Ya tenés acceso a esa mascota.");
  }

  const { data: pendiente } = await supabase
    .from("tutor_mascota_acceso")
    .select("id, estado")
    .eq("mascota_id", mascotaId)
    .eq("solicitante_tutor_id", solicitanteTutorId)
    .eq("estado", "pendiente")
    .maybeSingle();
  if (pendiente) {
    throw new Error("Ya hay una solicitud pendiente para esta mascota.");
  }

  const { data, error } = await supabase
    .from("tutor_mascota_acceso")
    .insert({
      mascota_id: mascotaId,
      titular_tutor_id: mascota.tutor_id,
      solicitante_tutor_id: solicitanteTutorId,
      estado: "pendiente",
      mensaje: String(mensaje || "").trim() || null,
    })
    .select("id, mascota_id, titular_tutor_id, solicitante_tutor_id, estado, creado_en")
    .single();

  if (error) {
    if (/tutor_mascota_acceso|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "Falta el esquema de acceso entre tutores. Ejecutá supabase/chapitas/78_tutor_mascota_acceso.sql.",
      );
    }
    throw missing(error, "acceso mascota") || new Error(error.message);
  }

  const quien = String(solicitanteNombre || "Un tutor").trim() || "Un tutor";
  const pet = String(mascota.nombre_mascota || "una mascota").trim();
  const titulo = "Pedido de acceso a mascota";
  const cuerpo = `${quien} pide acceso a ${pet} en Red Aguará. Si aceptás, podrá verla en su cuenta.`;
  const { error: notifError } = await supabase.from("tutor_notificaciones").insert({
    tutor_id: mascota.tutor_id,
    tipo: "mascota_acceso",
    titulo,
    mensaje: cuerpo,
    solicitud_id: null,
    leida: false,
  });
  if (
    notifError &&
    !/tutor_notificaciones|schema cache|does not exist/i.test(notifError.message || "")
  ) {
    console.error(notifError);
  } else if (!notifError) {
    dispatchPushNotification({
      audience: "tutor",
      audienceId: mascota.tutor_id,
      title: titulo,
      body: cuerpo,
      url: "/tutor",
    });
  }

  return data;
}

export async function listarSolicitudesAccesoMascotaTutor(
  tutorId,
  { soloPendientes = true } = {},
) {
  if (!tutorId) return [];
  let query = supabase
    .from("tutor_mascota_acceso")
    .select(
      "id, mascota_id, titular_tutor_id, solicitante_tutor_id, estado, mensaje, creado_en, mascotas(id, nombre_mascota, especie, foto_url, nro_sistema), tutores:solicitante_tutor_id(id, nombre_completo, email, telefono)",
    )
    .eq("titular_tutor_id", tutorId)
    .order("creado_en", { ascending: false });
  if (soloPendientes) query = query.eq("estado", "pendiente");
  const { data, error } = await query;
  if (error) {
    if (/tutor_mascota_acceso|schema cache|does not exist/i.test(error.message || "")) {
      return [];
    }
    throw missing(error, "acceso mascota") || new Error(error.message);
  }
  return data ?? [];
}

export async function aceptarAccesoMascotaTutor(tutorId, solicitudId) {
  const { data: sol, error: solError } = await supabase
    .from("tutor_mascota_acceso")
    .select("id, mascota_id, titular_tutor_id, solicitante_tutor_id, estado")
    .eq("id", solicitudId)
    .eq("titular_tutor_id", tutorId)
    .eq("estado", "pendiente")
    .maybeSingle();
  if (solError) {
    if (/tutor_mascota_acceso|schema cache|does not exist/i.test(solError.message || "")) {
      throw new Error(
        "Falta el esquema de acceso entre tutores. Ejecutá supabase/chapitas/78_tutor_mascota_acceso.sql.",
      );
    }
    throw missing(solError, "acceso mascota") || new Error(solError.message);
  }
  if (!sol) throw new Error("La solicitud ya no está pendiente.");

  const { error: accError } = await supabase.from("mascota_tutores_acceso").upsert(
    {
      mascota_id: sol.mascota_id,
      tutor_id: sol.solicitante_tutor_id,
    },
    { onConflict: "mascota_id,tutor_id" },
  );
  if (accError) {
    if (/mascota_tutores_acceso|schema cache|does not exist/i.test(accError.message || "")) {
      throw new Error(
        "Falta el esquema de acceso entre tutores. Ejecutá supabase/chapitas/78_tutor_mascota_acceso.sql.",
      );
    }
    throw missing(accError, "acceso mascota") || new Error(accError.message);
  }

  const { data, error } = await supabase
    .from("tutor_mascota_acceso")
    .update({ estado: "aceptada", resuelto_en: new Date().toISOString() })
    .eq("id", solicitudId)
    .eq("titular_tutor_id", tutorId)
    .eq("estado", "pendiente")
    .select("id, mascota_id, solicitante_tutor_id")
    .maybeSingle();
  if (error) throw missing(error, "acceso mascota") || new Error(error.message);
  if (!data) throw new Error("La solicitud ya no está pendiente.");

  const { data: mascota } = await supabase
    .from("mascotas")
    .select("nombre_mascota")
    .eq("id", sol.mascota_id)
    .maybeSingle();
  const pet = String(mascota?.nombre_mascota || "la mascota").trim();
  const titulo = "Acceso a mascota aceptado";
  const cuerpo = `Te autorizaron a ver ${pet} en Red Aguará.`;
  await supabase.from("tutor_notificaciones").insert({
    tutor_id: sol.solicitante_tutor_id,
    tipo: "mascota_acceso",
    titulo,
    mensaje: cuerpo,
    leida: false,
  });
  dispatchPushNotification({
    audience: "tutor",
    audienceId: sol.solicitante_tutor_id,
    title: titulo,
    body: cuerpo,
    url: "/tutor",
  });

  return data;
}

export async function rechazarAccesoMascotaTutor(tutorId, solicitudId) {
  const { data, error } = await supabase
    .from("tutor_mascota_acceso")
    .update({ estado: "rechazada", resuelto_en: new Date().toISOString() })
    .eq("id", solicitudId)
    .eq("titular_tutor_id", tutorId)
    .eq("estado", "pendiente")
    .select("id, solicitante_tutor_id, mascota_id")
    .maybeSingle();
  if (error) {
    if (/tutor_mascota_acceso|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "Falta el esquema de acceso entre tutores. Ejecutá supabase/chapitas/78_tutor_mascota_acceso.sql.",
      );
    }
    throw missing(error, "acceso mascota") || new Error(error.message);
  }
  if (!data) throw new Error("La solicitud ya no está pendiente.");
  return data;
}

const PAGO_TUTOR_SELECT =
  "id, clinica_id, cliente_id, monto, concepto, metodo, fecha, creado_en, estado, token_publico, clinicas(id, nombre)";
const PAGO_TUTOR_SELECT_LEGACY =
  "id, clinica_id, cliente_id, monto, concepto, metodo, fecha, creado_en, clinicas(id, nombre)";

/**
 * Pagos de las fichas de cliente vinculadas al tutor (todas las clínicas).
 * @param {string} tutorId
 * @param {string} [email]
 */
export async function listarPagosTutor(tutorId, email) {
  if (!tutorId) return [];
  const clientes = await listarClientesDelTutor(tutorId, email);
  const clienteIds = [...new Set((clientes || []).map((c) => c.id).filter(Boolean))];
  if (!clienteIds.length) return [];

  async function fetchAll(select) {
    return supabase
      .from("clinica_pagos")
      .select(select)
      .in("cliente_id", clienteIds)
      .order("fecha", { ascending: false })
      .order("creado_en", { ascending: false });
  }

  let { data, error } = await fetchAll(PAGO_TUTOR_SELECT);
  if (error && /estado|token_publico|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await fetchAll(PAGO_TUTOR_SELECT_LEGACY));
  }
  if (error) {
    if (/estado|token_publico/i.test(error.message || "")) {
      throw new Error(
        "Para ver el estado de los pagos, ejecutá supabase/chapitas/103_clinica_pagos_estado.sql en Supabase.",
      );
    }
    throw missing(error, "pagos") || new Error(error.message || "No se pudieron cargar los pagos.");
  }
  return data || [];
}
